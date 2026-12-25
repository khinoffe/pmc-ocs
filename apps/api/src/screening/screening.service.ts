import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { NotificationType, Prisma } from "../generated/prisma";
import { InstitutionalAccessService } from "../auth/institutional-access.service";
import { canApproveAdmissionCommand, computeWeightedScreeningScore } from "../applications/admissions-engine";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { canTransitionApplicationStatus } from "../applications/application-workflow";
@Injectable()
export class ScreeningService {
 constructor(private readonly prisma:PrismaService, @Optional() private readonly notifications?:NotificationsService, @Optional() private readonly access?:InstitutionalAccessService){}
 async candidateExams(candidateId:string){await this.finalizeExpired({candidateId});return this.prisma.application.findMany({where:{applicantId:candidateId,status:"FOR_EXAMINATION",recruitmentCycleId:{not:null}},select:{id:true,trackingCode:true,status:true,examAttempts:{select:{examId:true,status:true,expiresAt:true}},recruitmentCycle:{select:{entranceExams:{where:{status:"PUBLISHED"},select:{id:true,title:true,instructions:true,durationMinutes:true,totalPoints:true,passingPoints:true,opensAt:true,closesAt:true}}}}}}).then(rows=>rows.flatMap(app=>(app.recruitmentCycle?.entranceExams??[]).flatMap(exam=>{const attempt=app.examAttempts.find(a=>a.examId===exam.id);if(attempt&&!(attempt.status==="IN_PROGRESS"&&attempt.expiresAt>new Date()))return [];return [{...exam,applicationId:app.id,trackingCode:app.trackingCode,applicationStatus:app.status,inProgress:Boolean(attempt)}];})));}
 criteria(cycleId:string){return this.prisma.screeningCriterion.findMany({where:{cycleId,isActive:true},orderBy:{createdAt:"asc"}});}
 async addCriterion(cycleId:string,dto:{name:string;description?:string;weight:number}){if(dto.weight<=0)throw new BadRequestException("Weight must be greater than zero.");const cycle=await this.prisma.recruitmentCycle.findUnique({where:{id:cycleId}});if(!cycle)throw new NotFoundException("Recruitment cycle not found.");const item=await this.prisma.screeningCriterion.create({data:{cycleId,name:dto.name.trim(),description:dto.description?.trim()||null,weight:dto.weight}});await this.prisma.auditEvent.create({data:{action:"SCREENING_CRITERION_CREATED",targetType:"RecruitmentCycle",targetId:cycleId,metadata:{criterionId:item.id,name:item.name,weight:item.weight}}});return item;}
 async score(applicationId:string,reviewerId:string,dto:{criterionId:string;score:number;notes?:string}){const app=await this.prisma.application.findUnique({where:{id:applicationId},select:{id:true,recruitmentCycleId:true}});const criterion=await this.prisma.screeningCriterion.findUnique({where:{id:dto.criterionId}});if(!app||!criterion||criterion.cycleId!==app.recruitmentCycleId)throw new NotFoundException("Application or screening criterion not found.");const result=await this.prisma.screeningScore.upsert({where:{applicationId_criterionId_reviewerId:{applicationId,criterionId:dto.criterionId,reviewerId}},update:{score:dto.score,notes:dto.notes?.trim()||null},create:{applicationId,criterionId:dto.criterionId,reviewerId,score:dto.score,notes:dto.notes?.trim()||null}});await this.prisma.auditEvent.create({data:{actorId:reviewerId,action:"APPLICATION_SCREENING_SCORED",targetType:"Application",targetId:applicationId,metadata:{criterionId:dto.criterionId,score:dto.score}}});return result;}
 async createExam(dto:{cycleId:string;title:string;instructions?:string;durationMinutes:number;totalPoints:number;passingPoints:number;opensAt?:string|undefined;closesAt?:string|undefined;holdResults?:boolean|undefined}){if(dto.passingPoints>dto.totalPoints)throw new BadRequestException("Passing points cannot exceed total points.");if(dto.opensAt&&dto.closesAt&&new Date(dto.opensAt)>=new Date(dto.closesAt))throw new BadRequestException("Exam opening must be before closing.");const cycle=await this.prisma.recruitmentCycle.findUnique({where:{id:dto.cycleId}});if(!cycle)throw new NotFoundException("Recruitment cycle not found.");const item=await this.prisma.entranceExam.create({data:{cycleId:dto.cycleId,title:dto.title.trim(),instructions:dto.instructions?.trim()||null,durationMinutes:dto.durationMinutes,totalPoints:dto.totalPoints,passingPoints:dto.passingPoints,opensAt:dto.opensAt?new Date(dto.opensAt):null,closesAt:dto.closesAt?new Date(dto.closesAt):null,holdResults:dto.holdResults??false}});await this.prisma.auditEvent.create({data:{action:"ENTRANCE_EXAM_CREATED",targetType:"EntranceExam",targetId:item.id}});return item;}
 async exams(cycleId:string){await this.finalizeExpired({exam:{cycleId}});return this.prisma.entranceExam.findMany({where:{cycleId},include:{_count:{select:{attempts:true,questions:true}}},orderBy:{createdAt:"desc"}});}
 async addQuestion(examId:string,dto:{prompt:string;options:string[];correctOptionIndex:number;points:number;position:number}){const exam=await this.prisma.entranceExam.findUnique({where:{id:examId}});if(!exam||exam.status!=="DRAFT")throw new ConflictException("Questions can only be added to a draft exam.");if(dto.options.length<2||dto.correctOptionIndex>=dto.options.length||dto.points<1)throw new BadRequestException("Question options or correct answer are invalid.");const item=await this.prisma.examQuestion.create({data:{examId,prompt:dto.prompt.trim(),options:dto.options,correctOptionIndex:dto.correctOptionIndex,points:dto.points,position:dto.position}});await this.prisma.auditEvent.create({data:{action:"ENTRANCE_EXAM_QUESTION_ADDED",targetType:"EntranceExam",targetId:examId,metadata:{questionId:item.id}}});return item;}
 async publish(id:string){const exam=await this.prisma.entranceExam.findUnique({where:{id},include:{questions:true}});if(!exam)throw new NotFoundException("Exam not found.");if(exam.status!=="DRAFT")throw new ConflictException("Only draft exams can be published.");if(exam.questions.length===0)throw new ConflictException("Add questions before publishing.");const calculated=exam.questions.reduce((sum,q)=>sum+q.points,0);if(calculated!==exam.totalPoints)throw new BadRequestException("The sum of question points must equal the configured exam total.");if(exam.passingPoints>calculated)throw new BadRequestException("Passing points cannot exceed the question total.");const published=await this.prisma.entranceExam.update({where:{id},data:{status:"PUBLISHED"}});await this.prisma.auditEvent.create({data:{action:"ENTRANCE_EXAM_PUBLISHED",targetType:"EntranceExam",targetId:id,metadata:{questionCount:exam.questions.length,totalPoints:calculated}}});return published;}
 // Starting again while the attempt is still running returns the same attempt, so a reload does not lose the exam.
 // The original deadline is kept.
 async start(examId:string,applicationId:string,candidateId:string){
  const now=new Date();
  const exam=await this.prisma.entranceExam.findUnique({where:{id:examId},include:{questions:true}});
  const app=await this.prisma.application.findUnique({where:{id:applicationId}});
  if(!exam||exam.status!=="PUBLISHED"||!app||app.applicantId!==candidateId||app.status!=="FOR_EXAMINATION"||app.recruitmentCycleId!==exam.cycleId)throw new NotFoundException("Published exam or eligible application not found.");
  let attempt=await this.prisma.examAttempt.findUnique({where:{examId_applicationId:{examId,applicationId}}});
  if(attempt){
   if(attempt.status!=="IN_PROGRESS"||attempt.expiresAt<=now)throw new ConflictException("An examination attempt has already been used for this application.");
  }else{
   if(exam.opensAt&&exam.opensAt>now||exam.closesAt&&exam.closesAt<now)throw new ConflictException("Exam is outside its availability window.");
   if(exam.questions.length===0)throw new ConflictException("Exam has no questions.");
   attempt=await this.prisma.examAttempt.create({data:{examId,applicationId,candidateId:app.applicantId,expiresAt:new Date(now.getTime()+exam.durationMinutes*60000)}});
  }
  return {id:attempt.id,startedAt:attempt.startedAt,expiresAt:attempt.expiresAt,serverTime:now,answers:(attempt.answers??{}) as Record<string,number>,questions:exam.questions.sort((a,b)=>a.position-b.position).map(q=>({id:q.id,prompt:q.prompt,options:q.options,points:q.points,position:q.position}))};
 }
 async saveAnswers(id:string,candidateId:string,answers:Record<string,number>){
  const attempt=await this.prisma.examAttempt.findUnique({where:{id},include:{exam:{include:{questions:true}}}});
  if(!attempt||attempt.candidateId!==candidateId)throw new NotFoundException("Attempt not found.");
  this.checkAnswers(attempt.exam.questions,answers);
  const saved=await this.prisma.examAttempt.updateMany({where:{id,status:"IN_PROGRESS",expiresAt:{gt:new Date()}},data:{answers}});
  if(saved.count!==1)throw new ConflictException("The examination attempt is no longer active or has expired.");
  return {saved:Object.keys(answers).length};
 }
 private checkAnswers(questions:{id:string;options:unknown}[],answers:Record<string,number>){
  for(const [questionId,answer] of Object.entries(answers??{})){
   const question=questions.find(q=>q.id===questionId);
   if(!question)throw new BadRequestException("Answers contain a question that does not belong to this examination.");
   if(!Number.isInteger(answer)||answer<0||(question.options as string[]).length<=answer)throw new BadRequestException("Invalid answer selection.");
  }
 }
 async submit(id:string,candidateId:string,answers:Record<string,number>){
  const attempt=await this.prisma.examAttempt.findUnique({where:{id},include:{exam:{include:{questions:true}}}});
  if(!attempt||attempt.candidateId!==candidateId)throw new NotFoundException("Attempt not found.");
  if(attempt.status==="SUBMITTED")throw new ConflictException("Attempt is no longer active.");
  const expired=attempt.status==="EXPIRED"||attempt.expiresAt<=new Date();
  if(!expired){this.checkAnswers(attempt.exam.questions,answers);await this.finalize(id,"SUBMITTED",answers);}
  // Answers sent after the deadline are ignored; the ones saved in time are graded.
  else if(attempt.status==="IN_PROGRESS")await this.finalize(id,"EXPIRED");
  const saved=await this.prisma.examAttempt.findUniqueOrThrow({where:{id},include:{application:{select:{status:true}},exam:{select:{holdResults:true,passingPoints:true}}}});
  const held=saved.exam.holdResults&&saved.application.status==="EXAMINATION_COMPLETED";
  return {id,status:saved.status,submittedAt:saved.submittedAt,held,...(held?{}:{score:saved.score,passed:(saved.score??0)>=saved.exam.passingPoints})};
 }
 async candidateResults(candidateId:string){
  await this.finalizeExpired({candidateId});
  const rows=await this.prisma.examAttempt.findMany({where:{candidateId,status:{not:"IN_PROGRESS"}},include:{application:{select:{trackingCode:true,status:true}},exam:{select:{title:true,totalPoints:true,passingPoints:true,holdResults:true}}},orderBy:{submittedAt:"desc"}});
  return rows.map(row=>{const held=row.exam.holdResults&&row.application.status==="EXAMINATION_COMPLETED";return {id:row.id,title:row.exam.title,trackingCode:row.application.trackingCode,submittedAt:row.submittedAt,totalPoints:row.exam.totalPoints,held,score:held?null:row.score,passed:held?null:(row.score??0)>=row.exam.passingPoints};});
 }
 async release(examId:string,actorId:string){
  const exam=await this.prisma.entranceExam.findUnique({where:{id:examId}});
  if(!exam)throw new NotFoundException("Exam not found.");
  await this.finalizeExpired({examId});
  const attempts=await this.prisma.examAttempt.findMany({where:{examId,status:{not:"IN_PROGRESS"},application:{status:"EXAMINATION_COMPLETED"}}});
  let released=0;
  for(const attempt of attempts){
   const score=attempt.score??0,passed=score>=exam.passingPoints;
   const changed=await this.prisma.$transaction(async tx=>{
    const result=await tx.application.updateMany({where:{id:attempt.applicationId,status:"EXAMINATION_COMPLETED"},data:{status:passed?"PASSED":"FAILED"}});
    if(result.count!==1)return false;
    await tx.applicationReview.create({data:{applicationId:attempt.applicationId,reviewerId:actorId,action:"EXAM_RESULT_RELEASED",notes:`Score: ${score}/${exam.totalPoints}; passing score: ${exam.passingPoints}.`}});
    await tx.auditEvent.create({data:{actorId,action:"ENTRANCE_EXAM_RESULT_RELEASED",targetType:"Application",targetId:attempt.applicationId,metadata:{attemptId:attempt.id,score,passed}}});
    return true;
   });
   if(!changed)continue;
   released++;
   await this.notifications?.notify({userId:attempt.candidateId,type:NotificationType.EXAM_RESULT,title:"Entrance exam result released",message:"Your entrance examination result is now available.",href:"/candidate/exams",metadata:{passed,score}});
  }
  return {released};
 }
 // An attempt left past its deadline is graded from its saved answers the next time it is looked up.
 private async finalizeExpired(where:Prisma.ExamAttemptWhereInput){
  const due=await this.prisma.examAttempt.findMany({where:{...where,status:"IN_PROGRESS",expiresAt:{lte:new Date()}},select:{id:true}});
  for(const attempt of due)await this.finalize(attempt.id,"EXPIRED");
 }
 // Scores an attempt once. Without new answers, the saved ones are graded.
 private async finalize(id:string,status:"SUBMITTED"|"EXPIRED",answers?:Record<string,number>){
  const outcome=await this.prisma.$transaction(async tx=>{
   const now=new Date();
   const claimed=await tx.examAttempt.updateMany({where:{id,status:"IN_PROGRESS",...(status==="SUBMITTED"?{expiresAt:{gt:now}}:{})},data:{status,submittedAt:now,...(answers?{answers}:{})}});
   if(claimed.count!==1)return null;
   const attempt=await tx.examAttempt.findUniqueOrThrow({where:{id},include:{exam:{include:{questions:true}}}});
   const given=(attempt.answers??{}) as Record<string,number>;
   const score=attempt.exam.questions.reduce((sum,q)=>sum+(given[q.id]===q.correctOptionIndex?q.points:0),0);
   const passed=score>=attempt.exam.passingPoints,hold=attempt.exam.holdResults;
   await tx.examAttempt.update({where:{id},data:{score}});
   // An application that staff have already moved on is left as it is.
   const moved=await tx.application.updateMany({where:{id:attempt.applicationId,status:"FOR_EXAMINATION"},data:{status:hold?"EXAMINATION_COMPLETED":passed?"PASSED":"FAILED"}});
   if(moved.count===1)await tx.applicationReview.create({data:{applicationId:attempt.applicationId,reviewerId:attempt.candidateId,action:hold?"ENTRANCE_EXAM_RECEIVED":passed?"ENTRANCE_EXAM_PASSED":"ENTRANCE_EXAM_FAILED",notes:`Score: ${score}/${attempt.exam.totalPoints}; passing score: ${attempt.exam.passingPoints}.`}});
   await tx.auditEvent.create({data:{actorId:attempt.candidateId,action:status==="EXPIRED"?"ENTRANCE_EXAM_TIMED_OUT":"ENTRANCE_EXAM_SUBMITTED",targetType:"Application",targetId:attempt.applicationId,metadata:{attemptId:id,score,passed}}});
   return {candidateId:attempt.candidateId,score,passed,hold};
  });
  if(!outcome)return;
  await this.notifications?.notify({userId:outcome.candidateId,type:NotificationType.EXAM_RESULT,title:outcome.hold?"Entrance exam received":"Entrance exam result",message:outcome.hold?"Your entrance examination was received. The result will be available when staff release it.":"Your entrance examination has been processed. Sign in to review your result and next steps.",href:"/candidate/exams",...(outcome.hold?{}:{metadata:{passed:outcome.passed,score:outcome.score}})});
 }
 async applicationSummary(applicationId:string){
  const app=await this.prisma.application.findUnique({
   where:{id:applicationId},
   select:{
    id:true,trackingCode:true,status:true,recruitmentCycleId:true,
    applicant:{select:{id:true,displayName:true,robloxUsername:true}},
    screeningScores:{select:{id:true,criterionId:true,reviewerId:true,score:true,notes:true,updatedAt:true,criterion:{select:{id:true,name:true,weight:true}},reviewer:{select:{id:true,displayName:true}}}},
    examAttempts:{orderBy:{startedAt:"desc"},select:{id:true,status:true,score:true,submittedAt:true,exam:{select:{id:true,title:true,totalPoints:true,passingPoints:true,holdResults:true}}}},
    interviews:{orderBy:{scheduledAt:"desc"},select:{id:true,scheduledAt:true,status:true,interviewer:{select:{id:true,displayName:true}},evaluation:{select:{score:true,recommendation:true,strengths:true,concerns:true,comments:true,submittedAt:true}}}},
   },
  });
  if(!app)throw new NotFoundException("Application not found.");
  const criteria=app.recruitmentCycleId?await this.prisma.screeningCriterion.findMany({where:{cycleId:app.recruitmentCycleId,isActive:true},select:{id:true,name:true,weight:true}}):[];
  const weightedSummary=computeWeightedScreeningScore(criteria,app.screeningScores);
  return {...app,criteria,weightedSummary};
 }
 async interviewers(){
  const users=await this.prisma.user.findMany({
   where:{status:"ACTIVE",roles:{some:{role:{permissions:{some:{permission:{key:"selection.manage"}}}}}}},
   select:{id:true,displayName:true,personnelRecord:{select:{position:{select:{officialTitle:true,title:true}}}}},
   orderBy:{displayName:"asc"},
   take:100,
  });
  return users.map(u=>({id:u.id,displayName:u.displayName,positionTitle:u.personnelRecord?.position?.officialTitle??u.personnelRecord?.position?.title??null}));
 }
 async interviews(){return this.prisma.interview.findMany({include:{application:{select:{id:true,trackingCode:true,status:true,applicant:{select:{displayName:true,robloxUsername:true}}}},interviewer:{select:{id:true,displayName:true}} ,evaluation:true},orderBy:{scheduledAt:"desc"}});}
 async schedule(actorId:string,dto:{applicationId:string;interviewerId:string;scheduledAt:string;durationMinutes?:number}){const when=new Date(dto.scheduledAt);if(Number.isNaN(when.getTime())||when<=new Date())throw new BadRequestException("Interview must be scheduled for a future date and time.");const app=await this.prisma.application.findUnique({where:{id:dto.applicationId}});if(!app)throw new NotFoundException("Application not found.");if(app.status!=="FOR_INTERVIEW")throw new ConflictException("Only applicants cleared for interview may be scheduled.");const interviewer=await this.prisma.user.findUnique({where:{id:dto.interviewerId},include:{roles:{include:{role:{include:{permissions:{include:{permission:true}}}}}}}});const canInterview=interviewer?.roles.some(ur=>ur.role.permissions.some(rp=>rp.permission.key==="selection.manage"));if(!interviewer||interviewer.status!=="ACTIVE"||!canInterview)throw new BadRequestException("Interviewer must be an active staff member with selection permissions.");const item=await this.prisma.interview.create({data:{applicationId:dto.applicationId,candidateId:app.applicantId,interviewerId:dto.interviewerId,scheduledAt:when,durationMinutes:dto.durationMinutes??30}});await this.prisma.auditEvent.create({data:{actorId,action:"INTERVIEW_SCHEDULED",targetType:"Application",targetId:dto.applicationId}});await this.notifications?.notify({userId:app.applicantId,type:NotificationType.SCREENING_UPDATE,title:"Interview scheduled",message:"An interview has been scheduled for your application. Sign in to review the details.",href:"/applicant"});return item;}
 async evaluate(id:string,actorId:string,dto:{score:number;recommendation:string;strengths?:string;concerns?:string;comments?:string}){const interview=await this.prisma.interview.findUnique({where:{id}});if(!interview)throw new NotFoundException("Interview not found.");if(interview.interviewerId!==actorId)throw new ConflictException("Only the assigned interviewer may submit this evaluation.");if(interview.status!=="SCHEDULED")throw new ConflictException("Only scheduled interviews can be evaluated.");const result=await this.prisma.$transaction(async tx=>{const evaluation=await tx.interviewEvaluation.upsert({where:{interviewId:id},update:dto,create:{interviewId:id,...dto}});await tx.interview.update({where:{id},data:{status:"COMPLETED"}});const remaining=await tx.interview.count({where:{applicationId:interview.applicationId,status:"SCHEDULED",id:{not:id}}});if(remaining===0){const app=await tx.application.findUnique({where:{id:interview.applicationId},select:{status:true}});if(app?.status==="FOR_INTERVIEW")await tx.application.update({where:{id:interview.applicationId},data:{status:"FOR_SELECTION_BOARD"}});}await tx.auditEvent.create({data:{actorId,action:"INTERVIEW_EVALUATED",targetType:"Application",targetId:interview.applicationId,metadata:{interviewId:id,score:dto.score,recommendation:dto.recommendation}}});return evaluation;});return result;}
 async decision(actorId:string,dto:{applicationId:string;outcome:string;rationale:string}) {
  if(!["ACCEPTED","REJECTED","WAITLISTED"].includes(dto.outcome))throw new BadRequestException("Invalid selection outcome.");
  if(dto.outcome==="ACCEPTED"&&this.access){
   const resolved=await this.access.resolveUserContext(actorId);
   if(!canApproveAdmissionCommand(resolved.subject)){
    throw new ForbiddenException("Final ACCEPTED admission decisions require School Commandant (or active Deputy OIC) Command Approval. Submit an OPAA Endorsement to School Command instead.");
   }
  }
  const app=await this.prisma.application.findUnique({where:{id:dto.applicationId}});
  if(!app)throw new NotFoundException("Application not found.");
  const nextStatus=dto.outcome==="ACCEPTED"?"ACCEPTED":dto.outcome==="REJECTED"?"REJECTED":"WAITLISTED";
  if(!canTransitionApplicationStatus(app.status,nextStatus))throw new ConflictException("Application must reach the selection-board stage before a decision.");
  const item=await this.prisma.$transaction(async tx=>{
    const result=await tx.selectionDecision.upsert({
      where:{applicationId:dto.applicationId},
      update:{decidedById:actorId,outcome:dto.outcome as "ACCEPTED"|"REJECTED"|"WAITLISTED",rationale:dto.rationale.trim()},
      create:{applicationId:dto.applicationId,decidedById:actorId,outcome:dto.outcome as "ACCEPTED"|"REJECTED"|"WAITLISTED",rationale:dto.rationale.trim()},
    });
    await tx.application.update({where:{id:dto.applicationId},data:{status:nextStatus}});
    await tx.applicationReview.create({data:{applicationId:dto.applicationId,reviewerId:actorId,action:"SELECTION_DECISION:"+dto.outcome,notes:dto.rationale.trim()}});
    await tx.auditEvent.create({data:{actorId,action:"SELECTION_DECISION_RECORDED",targetType:"Application",targetId:dto.applicationId,metadata:{outcome:dto.outcome}}});
    return result;
  });
  await this.notifications?.notify({
    userId:app.applicantId,
    type:NotificationType.APPLICATION_UPDATE,
    title:"Selection decision recorded",
    message:"A selection decision has been recorded for your application. Sign in to review the official update.",
    href:"/applicant",
    metadata:{status:nextStatus},
  });
  return item;
 }
}
