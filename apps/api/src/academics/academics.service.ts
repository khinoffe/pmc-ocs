import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AcademicsService {
  constructor(private readonly prisma: PrismaService) {}

  programs() {
    return this.prisma.trainingProgram.findMany({
      where: { isActive: true },
      include: { _count: { select: { phases: true } } },
      orderBy: { name: "asc" },
    });
  }

  async createProgram(dto: { code: string; name: string; description?: string }, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.trainingProgram.findUnique({ where: { code } })) {
      throw new ConflictException("Program code already exists.");
    }
    const program = await this.prisma.trainingProgram.create({
      data: { code, name: dto.name.trim(), description: dto.description?.trim() || null },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_PROGRAM_CREATED", targetType: "TrainingProgram", targetId: program.id },
    });
    return program;
  }

  async phases(programId: string) {
    const program = await this.prisma.trainingProgram.findUnique({ where: { id: programId } });
    if (!program) throw new NotFoundException("Academic program not found.");
    return this.prisma.trainingPhase.findMany({
      where: { programId, isActive: true },
      include: { _count: { select: { subjects: true } } },
      orderBy: { sequence: "asc" },
    });
  }

  async createPhase(programId: string, dto: { code: string; name: string; sequence: number; description?: string }, actorId: string) {
    const program = await this.prisma.trainingProgram.findUnique({ where: { id: programId } });
    if (!program || !program.isActive) throw new NotFoundException("Active academic program not found.");
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.trainingPhase.findFirst({
      where: { programId, OR: [{ code }, { sequence: dto.sequence }] },
    });
    if (existing) throw new ConflictException("Phase code or sequence already exists in this program.");
    const phase = await this.prisma.trainingPhase.create({
      data: { programId, code, name: dto.name.trim(), sequence: dto.sequence, description: dto.description?.trim() || null },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_PHASE_CREATED", targetType: "TrainingPhase", targetId: phase.id },
    });
    return phase;
  }

  async subjects(phaseId: string) {
    const phase = await this.prisma.trainingPhase.findUnique({ where: { id: phaseId } });
    if (!phase) throw new NotFoundException("Training phase not found.");
    return this.prisma.academicSubject.findMany({
      where: { phaseId, isActive: true },
      include: { instructor: { select: { id: true, displayName: true, robloxUsername: true } } },
      orderBy: { code: "asc" },
    });
  }

  async createSubject(phaseId: string, dto: { code: string; title: string; units: number; description?: string }, actorId: string) {
    const phase = await this.prisma.trainingPhase.findUnique({ where: { id: phaseId } });
    if (!phase || !phase.isActive) throw new NotFoundException("Active training phase not found.");
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.academicSubject.findUnique({ where: { code } })) {
      throw new ConflictException("Subject code already exists.");
    }
    const subject = await this.prisma.academicSubject.create({
      data: { phaseId, code, title: dto.title.trim(), units: dto.units, description: dto.description?.trim() || null },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_SUBJECT_CREATED", targetType: "AcademicSubject", targetId: subject.id },
    });
    return subject;
  }

  async assignInstructor(subjectId: string, instructorId: string, actorId: string) {
    const [subject, instructor] = await Promise.all([
      this.prisma.academicSubject.findUnique({ where: { id: subjectId } }),
      this.prisma.user.findUnique({
        where: { id: instructorId },
        include: { roles: { include: { role: { select: { key: true } } } } },
      }),
    ]);
    if (!subject || !subject.isActive) throw new NotFoundException("Active subject not found.");
    const eligible = instructor?.status === "ACTIVE" && instructor.roles.some(({ role }) =>
      ["INSTRUCTOR", "ACADEMIC_OFFICER", "TRAINING_OFFICER", "OCS_SUPERINTENDENT", "SUPER_ADMIN"].includes(role.key),
    );
    if (!instructor || !eligible) throw new ConflictException("Instructor must be an active account with an academic or training role.");
    const updated = await this.prisma.academicSubject.update({
      where: { id: subjectId },
      data: { instructorId },
      include: { instructor: { select: { id: true, displayName: true, robloxUsername: true } } },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_INSTRUCTOR_ASSIGNED", targetType: "AcademicSubject", targetId: subjectId, metadata: { instructorId } },
    });
    return updated;
  }

  async transcript(candidateId: string) {
    const candidate = await this.prisma.user.findUnique({
      where: { id: candidateId },
      select: {
        id: true, robloxUsername: true, displayName: true,
        roles: { select: { role: { select: { key: true } } } },
        cadetRecord: {
          select: {
            cadetNumber: true, admittedAt: true, status: true,
            application: { select: { course: true, program: true } },
          },
        },
      },
    });
    if (!candidate || !candidate.roles.some(({ role }) => role.key === "OFFICER_CANDIDATE")) {
      throw new NotFoundException("Officer candidate record not found.");
    }
    const grades = await this.prisma.academicGrade.findMany({
      where: { candidateId },
      include: {
        assessment: {
          select: {
            id: true, title: true, maxScore: true,
            subject: {
              select: {
                id: true, code: true, title: true, units: true,
                phase: { select: { code: true, name: true, sequence: true, program: { select: { code: true, name: true } } } },
              },
            },
          },
        },
      },
      orderBy: { updatedAt: "asc" },
    });
    const bySubject = new Map<string, {
      subjectId: string; code: string; title: string; units: number;
      phaseCode: string; phaseName: string; phaseSequence: number;
      programCode: string; programName: string;
      earned: number; possible: number; assessmentCount: number;
      assessments: { title: string; score: number; maxScore: number; percentage: number; updatedAt: Date }[];
    }>();
    for (const grade of grades) {
      const subject = grade.assessment.subject;
      const phase = subject.phase;
      const row = bySubject.get(subject.id) ?? {
        subjectId: subject.id, code: subject.code, title: subject.title, units: subject.units,
        phaseCode: phase.code, phaseName: phase.name, phaseSequence: phase.sequence,
        programCode: phase.program.code, programName: phase.program.name,
        earned: 0, possible: 0, assessmentCount: 0, assessments: [],
      };
      row.earned += grade.score;
      row.possible += grade.assessment.maxScore;
      row.assessmentCount += 1;
      row.assessments.push({
        title: grade.assessment.title, score: grade.score, maxScore: grade.assessment.maxScore,
        percentage: Number(((grade.score / grade.assessment.maxScore) * 100).toFixed(2)),
        updatedAt: grade.updatedAt,
      });
      bySubject.set(subject.id, row);
    }
    const subjects = [...bySubject.values()]
      .sort((a, b) => a.phaseSequence - b.phaseSequence || a.code.localeCompare(b.code))
      .map(({ phaseSequence, ...row }) => ({
        ...row,
        percentage: row.possible ? Number(((row.earned / row.possible) * 100).toFixed(2)) : null,
      }));
    const earnedUnits = subjects.filter(s => s.percentage !== null).reduce((sum, s) => sum + s.units, 0);
    const totalUnits = subjects.reduce((sum, s) => sum + s.units, 0);
    const earnedPoints = subjects.reduce((sum, s) => sum + s.earned, 0);
    const possiblePoints = subjects.reduce((sum, s) => sum + s.possible, 0);
    return {
      generatedAt: new Date().toISOString(),
      candidate: {
        robloxUsername: candidate.robloxUsername,
        displayName: candidate.displayName,
        cadetNumber: candidate.cadetRecord?.cadetNumber ?? null,
        cadetStatus: candidate.cadetRecord?.status ?? null,
        admittedAt: candidate.cadetRecord?.admittedAt ?? null,
        courseCode: candidate.cadetRecord?.application.course ?? null,
        programCode: candidate.cadetRecord?.application.program ?? null,
      },
      summary: {
        subjectsWithGrades: subjects.filter(s => s.assessmentCount > 0).length,
        subjectsOnRecord: subjects.length, totalUnits, earnedUnits,
        overallPercentage: possiblePoints ? Number(((earnedPoints / possiblePoints) * 100).toFixed(2)) : null,
        status: possiblePoints ? "IN_PROGRESS" : "NO_GRADES_RECORDED",
      },
      subjects,
      notice: "This is an academic record generated from assessments and grades currently recorded in PMC OCS. It is not an official graduation or completion certification.",
    };
  }

  async issueTranscript(candidateId: string, issuerId: string) {
    const snapshot = await this.transcript(candidateId);
    if (snapshot.summary.status === "NO_GRADES_RECORDED") {
      throw new ConflictException("A transcript cannot be issued before academic grades are recorded.");
    }
    const transcriptNo = `PMC-OCS-TR-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const record = await this.prisma.$transaction(async (tx) => {
      const issued = await tx.transcriptRecord.create({
        data: { candidateId, issuedById: issuerId, transcriptNo, snapshot: snapshot as any },
      });
      await tx.auditEvent.create({
        data: {
          actorId: issuerId, action: "ACADEMIC_TRANSCRIPT_ISSUED",
          targetType: "TranscriptRecord", targetId: issued.id,
          metadata: { transcriptNo, candidateId, subjectCount: snapshot.summary.subjectsOnRecord },
        },
      });
      return issued;
    });
    return { ...record, snapshot };
  }

  async issuedTranscripts(candidateId: string) {
    const candidate = await this.prisma.user.findUnique({
      where: { id: candidateId },
      select: { roles: { select: { role: { select: { key: true } } } } },
    });
    if (!candidate || !candidate.roles.some(({ role }) => role.key === "OFFICER_CANDIDATE")) {
      throw new NotFoundException("Officer candidate record not found.");
    }
    return this.prisma.transcriptRecord.findMany({
      where: { candidateId },
      orderBy: { issuedAt: "desc" },
      select: { id: true, transcriptNo: true, status: true, issuedAt: true, revokedAt: true, snapshot: true },
    });
  }

  async candidateTranscriptRecords(candidateId: string) {
    const candidate = await this.prisma.user.findUnique({
      where: { id: candidateId },
      select: { roles: { select: { role: { select: { key: true } } } } },
    });
    if (!candidate || !candidate.roles.some(({ role }) => role.key === "OFFICER_CANDIDATE")) {
      throw new NotFoundException("Officer candidate record not found.");
    }
    return this.prisma.transcriptRecord.findMany({
      where: { candidateId },
      orderBy: { issuedAt: "desc" },
      select: { id: true, transcriptNo: true, status: true, issuedAt: true, revokedAt: true, snapshot: true },
    });
  }

  async revokeTranscript(recordId: string, actorId: string, reason: string) {
    const existing = await this.prisma.transcriptRecord.findUnique({ where: { id: recordId } });
    if (!existing) throw new NotFoundException("Transcript record not found.");
    if (existing.status !== "ISSUED") throw new ConflictException("Only an issued transcript can be revoked.");
    return this.prisma.$transaction(async tx => {
      const record = await tx.transcriptRecord.update({
        where: { id: recordId },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
      await tx.auditEvent.create({
        data: {
          actorId, action: "ACADEMIC_TRANSCRIPT_REVOKED", targetType: "TranscriptRecord", targetId: recordId,
          metadata: { transcriptNo: existing.transcriptNo, candidateId: existing.candidateId, reason: reason.trim() },
        },
      });
      return record;
    });
  }

}
