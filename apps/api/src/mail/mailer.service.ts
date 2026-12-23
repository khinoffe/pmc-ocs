import { Injectable, Logger, Optional, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { EmailContent, renderEmail } from "./email-template";

type MailMessage = { email: string; subject: string; content: EmailContent };

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);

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

  private async send(input: MailMessage): Promise<boolean> {
    this.assertAvailable();
    if (!this.isConfigured()) return false;
    const entry = { recipient: input.email, subject: input.subject };
    const id = await this.record(undefined, { ...entry, status: "SENDING" });
    try {
      await this.deliver(input);
    } catch (error) {
      await this.record(id, { ...entry, status: "FAILED", error: (error instanceof Error ? error.message : "Unknown error").slice(0, 500) });
      throw error;
    }
    // Gmail accepting a message does not prove it reached the inbox.
    await this.record(id, { ...entry, status: "ACCEPTED_BY_GMAIL" });
    return true;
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

  async sendStaffInvitation(input: { email: string; roleName: string; invitationUrl: string; expiresAt: Date }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Your PMC OCS staff invitation",
      content: {
        title: "Your staff invitation",
        paragraphs: ["You have been invited to the PMC OCS management portal as " + input.roleName + "."],
        action: { label: "Accept invitation", url: input.invitationUrl },
        note: "This one-time invitation expires in 72 hours. If you were not expecting it, you can ignore this email.",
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
