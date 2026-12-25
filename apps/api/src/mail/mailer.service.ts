import { Injectable, Logger, Optional, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { EmailContent, renderEmail } from "./email-template";
import { MailDeliveryCoordinator, type DeliveryExecutionResult } from "./email-delivery";

type MailMessage = {
  email: string;
  subject: string;
  content: EmailContent;
  dedupKey?: string;
};

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly coordinator = new MailDeliveryCoordinator();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  // History keeps who, what and the outcome. Message bodies hold one-time links, so they are never stored.
  private async record(id: string | undefined, data: { recipient: string; subject: string; status: string; error?: string }): Promise<string | undefined> {
    try {
      if (!this.prisma) return undefined;
      if (id) { await this.prisma.emailLog.update({ where: { id }, data }); return id; }
      return (await this.prisma.emailLog.create({ data })).id;
    } catch {
      this.logger.warn("Email history could not be saved.");
      return id;
    }
  }

  isConfigured(): boolean {
    return Boolean(
      process.env.GMAIL_CLIENT_ID &&
      process.env.GMAIL_CLIENT_SECRET &&
      process.env.GMAIL_REFRESH_TOKEN &&
      process.env.GMAIL_SENDER_EMAIL,
    );
  }

  assertAvailable(): void {
    if (process.env.NODE_ENV === "production" && !this.isConfigured()) {
      throw new ServiceUnavailableException(
        "Gmail API email delivery is not configured. Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, and GMAIL_SENDER_EMAIL.",
      );
    }
  }

  private webOrigin(): string {
    return (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
  }

  private safeHeader(value: string): string {
    return value.replace(/[\r\n]+/g, " ").trim();
  }

  // Headers must be ASCII, so other text is sent as an RFC 2047 encoded word.
  private encodeSubject(value: string): string {
    const clean = this.safeHeader(value);
    return /^[\x20-\x7e]*$/.test(clean) ? clean : "=?UTF-8?B?" + Buffer.from(clean, "utf8").toString("base64") + "?=";
  }

  // Google's error body names the cause (API disabled, missing scope). It holds no credentials.
  private async failureReason(response: Response): Promise<string> {
    const body = await response.json().catch(() => null) as { error?: { message?: string; errors?: { reason?: string }[] } } | null;
    const reason = body?.error?.errors?.[0]?.reason?.replace(/[^\w.-]/g, "").slice(0, 60) ?? "";
    this.logger.error("Gmail send failed: " + response.status + " " + reason + " " + (body?.error?.message ?? "").slice(0, 300));
    return reason;
  }

  private async accessToken(): Promise<string> {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GMAIL_CLIENT_ID ?? "",
        client_secret: process.env.GMAIL_CLIENT_SECRET ?? "",
        refresh_token: process.env.GMAIL_REFRESH_TOKEN ?? "",
        grant_type: "refresh_token",
      }),
    });
    if (!response.ok) {
      throw new ServiceUnavailableException("Gmail OAuth token refresh failed (" + response.status + "). Check the Gmail API OAuth credentials and refresh token.");
    }
    const tokens = await response.json() as { access_token?: string };
    if (!tokens.access_token) throw new ServiceUnavailableException("Google OAuth did not return an access token.");
    return tokens.access_token;
  }

  private async sendWithOutcome(input: MailMessage): Promise<DeliveryExecutionResult> {
    this.assertAvailable();
    const configured = this.isConfigured();
    const entry = { recipient: input.email, subject: input.subject };

    if (!configured) {
      await this.record(undefined, { ...entry, status: "DEVELOPMENT_PREVIEW" });
      return { status: "DEVELOPMENT_PREVIEW", attempts: 0 };
    }

    const logId = await this.record(undefined, { ...entry, status: "SENDING" });
    const outcome = await this.coordinator.execute({
      ...(input.dedupKey !== undefined ? { dedupKey: input.dedupKey } : {}),
      isConfigured: configured,
      deliver: () => this.deliver(input),
    });

    if (outcome.status === "ACCEPTED_BY_GMAIL") {
      // Gmail accepting a message does not prove it reached the recipient inbox.
      await this.record(logId, { ...entry, status: "ACCEPTED_BY_GMAIL" });
      return outcome;
    }

    if (outcome.status === "DUPLICATE_SUPPRESSED") {
      await this.record(logId, { ...entry, status: "DUPLICATE_SUPPRESSED", ...(outcome.error !== undefined ? { error: outcome.error } : {}) });
      return outcome;
    }

    await this.record(logId, {
      ...entry,
      status: "FAILED",
      error: (outcome.error ?? "Gmail delivery failed.").slice(0, 500),
    });
    return outcome;
  }

  private async send(input: MailMessage): Promise<boolean> {
    const outcome = await this.sendWithOutcome(input);
    if (outcome.status === "FAILED") {
      throw new ServiceUnavailableException(outcome.error ?? "Gmail API message delivery failed.");
    }
    return outcome.status === "ACCEPTED_BY_GMAIL";
  }

  private async deliver(input: MailMessage): Promise<void> {
    const sender = this.safeHeader(process.env.GMAIL_SENDER_EMAIL ?? "");
    const subject = this.encodeSubject(input.subject);
    const boundary = "pmc-ocs-" + Date.now().toString(36);
    const rendered = renderEmail(input.content, this.webOrigin());
    const text = rendered.text.replace(/\r?\n/g, "\r\n");
    const html = rendered.html.replace(/\r?\n/g, "\r\n");
    const mime = [
      "From: " + sender,
      "To: " + this.safeHeader(input.email),
      "Subject: " + subject,
      "MIME-Version: 1.0",
      "Content-Type: multipart/alternative; boundary=\"" + boundary + "\"",
      "",
      "--" + boundary,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      text,
      "--" + boundary,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      html,
      "--" + boundary + "--",
      "",
    ].join("\r\n");
    const raw = Buffer.from(mime, "utf8").toString("base64url");
    const token = await this.accessToken();
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ raw }),
    });
    if (!response.ok) {
      const reason = await this.failureReason(response);
      throw new ServiceUnavailableException("Gmail API message delivery failed (" + response.status + (reason ? " " + reason : "") + "). Please contact the portal administrator.");
    }
  }

  async sendStaffAppointmentInvitation(input: {
    email: string;
    recipientFullName: string;
    officialPositionTitle: string;
    officeName: string;
    appointmentClassification: string;
    invitationUrl: string;
    expiresAt: Date;
    expiryHours: number;
    appointmentId: string;
  }): Promise<DeliveryExecutionResult> {
    const formattedExpiry = input.expiresAt.toUTCString();
    return this.sendWithOutcome({
      email: input.email,
      subject: `Official Staff Appointment Invitation — ${input.officialPositionTitle} | PMC OCS`,
      dedupKey: `staff-appt-invite:${input.appointmentId}:${input.expiresAt.toISOString()}`,
      content: {
        title: "Official Staff Appointment Invitation",
        paragraphs: [
          `Dear ${input.recipientFullName},`,
          `Following formal approval by the School Commandant of the Philippine Marine Corps Officer Candidate School (PMC | OCS), you have been officially appointed to the position of ${input.officialPositionTitle} under the ${input.officeName} (${input.appointmentClassification.replaceAll("_", " ")}).`,
          `Staff appointments are direct institutional appointments and do not require cadet admissions or entrance examinations. To accept this appointment, confirm your approved Gmail address, complete your profile (or securely verify and link your existing OCS account), and activate your institutional access.`,
          `Onboarding instructions: (1) Open the secure onboarding link below, (2) verify your identity and review your official position and office assignment, (3) confirm your Gmail address and create a strong password or verify your existing account password, and (4) complete your profile to activate your appointment.`,
        ],
        action: { label: "Accept Official Appointment", url: input.invitationUrl },
        note: `This single-use secure onboarding link expires in ${input.expiryHours} hours (${formattedExpiry}). Do not forward this email. If you did not expect this institutional appointment, you may safely ignore this notice.`,
      },
    });
  }

  async sendStaffInvitation(input: { email: string; roleName: string; invitationUrl: string; expiresAt: Date }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Your PMC OCS staff invitation",
      dedupKey: `staff-invite:${input.email.toLowerCase()}:${input.roleName}:${input.expiresAt.toISOString()}`,
      content: {
        title: "Your staff invitation",
        paragraphs: ["You have been invited to the PMC OCS management portal as " + input.roleName + "."],
        action: { label: "Accept invitation", url: input.invitationUrl },
        note: "This one-time invitation expires on " + input.expiresAt.toUTCString() + ". If you were not expecting it, you can ignore this email.",
      },
    });
  }

  async sendEmailVerification(input: { email: string; verificationUrl: string }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Verify your PMC OCS applicant account",
      content: {
        title: "Verify your email",
        paragraphs: ["Confirm this email address to activate your applicant portal account."],
        action: { label: "Verify email address", url: input.verificationUrl },
        note: "This link expires in 24 hours. If you did not register, you can ignore this email.",
      },
    });
  }

  async sendPasswordReset(input: { email: string; resetUrl: string }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Reset your PMC OCS portal password",
      content: {
        title: "Reset your password",
        paragraphs: ["We received a request to reset your portal password."],
        action: { label: "Reset password", url: input.resetUrl },
        note: "This one-time link expires in one hour. If you did not request it, ignore this email.",
      },
    });
  }

  async sendAdmissionDecisionNotice(input: {
    email: string;
    applicantName: string;
    trackingCode: string;
    outcome: "ACCEPTED" | "REJECTED" | "WAITLISTED";
    rationale: string;
    program: string;
    course: string;
    decidedByName: string;
    decidedByPosition: string;
  }): Promise<DeliveryExecutionResult> {
    const portalUrl = this.webOrigin() + "/applicant";
    const headline =
      input.outcome === "ACCEPTED"
        ? "Official Admission Approval — Officer Candidate School"
        : input.outcome === "WAITLISTED"
          ? "Official Admission Update — Waitlisted | PMC OCS"
          : "Official Admission Decision Notice | PMC OCS";

    const opening =
      input.outcome === "ACCEPTED"
        ? `Congratulations! Following OPAA evaluation and formal approval by ${input.decidedByName} (${input.decidedByPosition}), your application (${input.trackingCode}) for ${input.course} — ${input.program} has been officially APPROVED for admission into the Philippine Marine Corps Officer Candidate School (PMC | OCS).`
        : input.outcome === "WAITLISTED"
          ? `Following review by ${input.decidedByName} (${input.decidedByPosition}), your Officer Candidate School application (${input.trackingCode}) for ${input.course} — ${input.program} has been placed on the official WAITLIST.`
          : `Following review by ${input.decidedByName} (${input.decidedByPosition}), your Officer Candidate School application (${input.trackingCode}) for ${input.course} — ${input.program} was not approved for admission in the current intake cycle.`;

    const nextSteps =
      input.outcome === "ACCEPTED"
        ? "Next step: OPAA will complete your official Cadet Registration, assign your Cadet Number and Training Batch, and activate your Cadet Command Deck. Sign in to the portal to monitor your enrollment status."
        : input.outcome === "WAITLISTED"
          ? "Should an intake slot open for the current cycle, OPAA and School Command will notify you through your portal account and Gmail."
          : "Thank you for your interest in serving with the Philippine Marine Corps Officer Candidate School. You may review your application record in the portal or apply again in a future recruitment cycle.";

    return this.sendWithOutcome({
      email: input.email,
      subject: `${headline} (${input.trackingCode})`,
      dedupKey: `admission-decision:${input.trackingCode}:${input.outcome}`,
      content: {
        title: headline,
        paragraphs: [
          `Dear ${input.applicantName},`,
          opening,
          `Command Remarks: ${input.rationale}`,
          nextSteps,
        ],
        action: { label: "Open PMC OCS Portal", url: portalUrl },
        note: "This is an official institutional notice from the PMC | Officer Candidate School Command Headquarters.",
      },
    });
  }

  async sendCadetRegistrationConfirmation(input: {
    email: string;
    cadetName: string;
    cadetNumber: string;
    trackingCode: string;
    batchName: string | null;
    program: string;
    course: string;
  }): Promise<DeliveryExecutionResult> {
    const portalUrl = this.webOrigin() + "/cadet";
    return this.sendWithOutcome({
      email: input.email,
      subject: `Official Cadet Registration Confirmed — ${input.cadetNumber} | PMC OCS`,
      dedupKey: `cadet-enrolled:${input.cadetNumber}`,
      content: {
        title: "Official Cadet Registration & Portal Activation",
        paragraphs: [
          `Dear Officer Candidate ${input.cadetName},`,
          `Your official registration into the Philippine Marine Corps Officer Candidate School (PMC | OCS) has been completed by the Office of Personnel and Administrative Affairs (OPAA).`,
          `Official Cadet Number: ${input.cadetNumber} · Application Reference: ${input.trackingCode} · Assigned Batch: ${input.batchName ?? "Pending Batch Assignment"} · Track: ${input.course} — ${input.program}.`,
          `Your Officer Candidate role and Cadet Command Deck are now active. Sign in to view your training schedule, subjects, Certificate of Registration (COR), and attendance notices.`,
        ],
        action: { label: "Open Cadet Command Deck", url: portalUrl },
        note: "Maintain your Cadet Number for all OPAA, OTAA, and ODPA academic and accountability records.",
      },
    });
  }

  async sendNotificationEmail(input: { email: string; title: string; message: string; href?: string | null }): Promise<boolean> {
    // In-app links are relative paths, which do not work inside an email.
    const url = input.href?.startsWith("/") ? this.webOrigin() + input.href : input.href;
    return this.send({
      email: input.email,
      subject: input.title.slice(0, 120),
      content: { title: input.title, paragraphs: [input.message], ...(url ? { action: { label: "Open in PMC OCS", url } } : {}) },
    });
  }
}
