import { Injectable, ServiceUnavailableException } from "@nestjs/common";

type MailMessage = { email: string; subject: string; text: string; html?: string };

@Injectable()
export class MailerService {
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

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character] ?? character);
  }

  private safeHeader(value: string): string {
    return value.replace(/[\r\n]+/g, " ").trim();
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

    const sender = this.safeHeader(process.env.GMAIL_SENDER_EMAIL ?? "");
    const subject = this.safeHeader(input.subject);
    const boundary = "pmc-ocs-" + Date.now().toString(36);
    const text = input.text.replace(/\r?\n/g, "\r\n");
    const html = input.html ?? "<div style=\"font-family:Arial,sans-serif;white-space:pre-wrap\">" + this.escapeHtml(input.text) + "</div>";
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
      throw new ServiceUnavailableException("Gmail API message delivery failed (" + response.status + "). Check Gmail API access, sender authorization, and quota.");
    }
    return true;
  }

  async sendStaffInvitation(input: { email: string; roleName: string; invitationUrl: string; expiresAt: Date }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Your PMC OCS staff invitation",
      text: "You have been invited to the PMC OCS portal as " + input.roleName + ". Accept within 72 hours: " + input.invitationUrl,
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1 style="font-size:28px">Your staff invitation</h1><p>You have been invited to access the PMC OCS management portal as <strong>' + this.escapeHtml(input.roleName) + '</strong>.</p><p><a href="' + this.escapeHtml(input.invitationUrl) + '" style="display:inline-block;background:#172a22;color:#fff;padding:14px 22px;text-decoration:none">Accept invitation</a></p><p>This one-time invitation expires in 72 hours.</p><p style="font-size:12px;color:#68746d">If you were not expecting this email, you can ignore it.</p></div>',
    });
  }

  async sendEmailVerification(input: { email: string; verificationUrl: string }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Verify your PMC OCS applicant account",
      text: "Verify your email address to activate your applicant account: " + input.verificationUrl,
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1>Verify your email</h1><p>Confirm this email address to activate your applicant portal account.</p><p><a href="' + this.escapeHtml(input.verificationUrl) + '" style="display:inline-block;background:#172a22;color:#fff;padding:14px 22px;text-decoration:none">Verify email address</a></p><p style="font-size:12px;color:#68746d">This verification link expires in 24 hours.</p></div>',
    });
  }

  async sendPasswordReset(input: { email: string; resetUrl: string }): Promise<boolean> {
    return this.send({
      email: input.email,
      subject: "Reset your PMC OCS portal password",
      text: "Use this one-time link to reset your password within one hour: " + input.resetUrl,
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1>Reset your password</h1><p>We received a request to reset your portal password.</p><p><a href="' + this.escapeHtml(input.resetUrl) + '" style="display:inline-block;background:#172a22;color:#fff;padding:14px 22px;text-decoration:none">Reset password</a></p><p style="font-size:12px;color:#68746d">This one-time link expires in one hour. If you did not request this, ignore this email.</p></div>',
    });
  }

  async sendNotificationEmail(input: { email: string; title: string; message: string; href?: string | null }): Promise<boolean> {
    const text = input.message + (input.href ? "\n\nOpen in PMC OCS: " + input.href : "");
    const html = '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1>' + this.escapeHtml(input.title) + '</h1><p>' + this.escapeHtml(input.message) + '</p>' + (input.href ? '<p><a href="' + this.escapeHtml(input.href) + '">Open in PMC OCS</a></p>' : "") + '</div>';
    return this.send({ email: input.email, subject: input.title.slice(0, 120), text, html });
  }
}
