import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsInt, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { ScreeningService } from "./screening.service";

class CriterionDto { @IsString() @MinLength(2) @MaxLength(120) name!:string; @IsOptional() @IsString() @MaxLength(1000) description?:string; @IsNumber() @Min(0.01) weight!:number; }
class ScoreDto { @IsString() criterionId!:string; @IsNumber() @Min(0) @Max(100) score!:number; @IsOptional() @IsString() @MaxLength(2000) notes?:string; }
class ExamDto { @IsString() cycleId!:string; @IsString() @MinLength(3) title!:string; @IsOptional() @IsString() instructions?:string; @IsInt() @Min(1) durationMinutes!:number; @IsInt() @Min(1) totalPoints!:number; @IsInt() @Min(0) passingPoints!:number; @IsOptional() @IsDateString() opensAt?:string; @IsOptional() @IsDateString() closesAt?:string; @IsOptional() @IsBoolean() holdResults?:boolean; }
class QuestionDto { @IsString() @MinLength(5) prompt!:string; @IsArray() @ArrayMinSize(2) @ArrayMaxSize(8) @IsString({each:true}) options!:string[]; @IsInt() @Min(0) correctOptionIndex!:number; @IsInt() @Min(1) points!:number; @IsInt() @Min(0) position!:number; }
class InterviewDto { @IsString() applicationId!:string; @IsString() interviewerId!:string; @IsDateString() scheduledAt!:string; @IsOptional() @IsInt() @Min(5) durationMinutes?:number; }
class EvaluationDto { @IsInt() @Min(0) @Max(100) score!:number; @IsString() @MinLength(2) recommendation!:string; @IsOptional() @IsString() strengths?:string; @IsOptional() @IsString() concerns?:string; @IsOptional() @IsString() comments?:string; }
class DecisionDto { @IsString() applicationId!:string; @IsString() outcome!:string; @IsString() @MinLength(5) rationale!:string; }
class SubmitDto { @IsObject() answers!:Record<string,number>; }

@Controller("screening")
export class ScreeningController {
 constructor(private readonly service:ScreeningService){}
 @Get("candidate/exams") @UseGuards(JwtAuthGuard) candidateExams(@CurrentUser() user:AuthenticatedUser){return this.service.candidateExams(user.id);}
 @Get("candidate/results") @UseGuards(JwtAuthGuard) candidateResults(@CurrentUser() user:AuthenticatedUser){return this.service.candidateResults(user.id);}
 @Post("exams/:id/release") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("exams.manage") release(@Param("id") id:string,@CurrentUser() user:AuthenticatedUser){return this.service.release(id,user.id);}
 @Get("cycles/:id/criteria") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("applications.read") criteria(@Param("id") id:string){return this.service.criteria(id);}
 @Post("cycles/:id/criteria") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("screening.manage") addCriterion(@Param("id") id:string,@Body() dto:CriterionDto){return this.service.addCriterion(id,dto);}
 @Post("applications/:id/scores") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("screening.manage") score(@Param("id") id:string,@CurrentUser() user:AuthenticatedUser,@Body() dto:ScoreDto){return this.service.score(id,user.id,dto);}
 @Post("exams") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("exams.manage") createExam(@Body() dto:ExamDto){return this.service.createExam(dto);}
 @Post("exams/:id/questions") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("exams.manage") addQuestion(@Param("id") id:string,@Body() dto:QuestionDto){return this.service.addQuestion(id,dto);}
 @Get("cycles/:id/exams") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("exams.manage") exams(@Param("id") id:string){return this.service.exams(id);}
 @Post("exams/:id/publish") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("exams.manage") publish(@Param("id") id:string){return this.service.publish(id);}
 @Post("exams/:id/applications/:applicationId/start") @UseGuards(JwtAuthGuard) start(@Param("id") id:string,@Param("applicationId") appId:string,@CurrentUser() user:AuthenticatedUser){return this.service.start(id,appId,user.id);}
 @Post("attempts/:id/answers") @UseGuards(JwtAuthGuard) saveAnswers(@Param("id") id:string,@CurrentUser() user:AuthenticatedUser,@Body() dto:SubmitDto){return this.service.saveAnswers(id,user.id,dto.answers);}
 @Post("attempts/:id/submit") @UseGuards(JwtAuthGuard) submit(@Param("id") id:string,@CurrentUser() user:AuthenticatedUser,@Body() dto:SubmitDto){return this.service.submit(id,user.id,dto.answers);}
 @Get("applications/:id/summary") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("applications.read") applicationSummary(@Param("id") id:string){return this.service.applicationSummary(id);}
 @Get("interviewers") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("selection.manage") interviewers(){return this.service.interviewers();}
 @Get("interviews") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("selection.manage") interviews(){return this.service.interviews();}
 @Post("interviews") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("selection.manage") schedule(@CurrentUser() user:AuthenticatedUser,@Body() dto:InterviewDto){return this.service.schedule(user.id,dto);}
 @Post("interviews/:id/evaluation") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("selection.manage") evaluate(@Param("id") id:string,@CurrentUser() user:AuthenticatedUser,@Body() dto:EvaluationDto){return this.service.evaluate(id,user.id,dto);}
 @Post("decisions") @UseGuards(JwtAuthGuard,PermissionGuard) @RequirePermissions("selection.manage") decision(@CurrentUser() user:AuthenticatedUser,@Body() dto:DecisionDto){return this.service.decision(user.id,dto);}
}
