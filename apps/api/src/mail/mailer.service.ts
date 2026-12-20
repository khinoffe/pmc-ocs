import { Injectable, ServiceUnavailableException } from "@nestjs/common";

@Injectable()
export class MailerService {
  private escapeHtml(value: string): string { return value.replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;" }[char] ?? char)); }

  isConfigured(): boolean {
    return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
  }

  assertAvailable(): void {
    if (process.env.NODE_ENV === "production" && !this.isConfigured()) {
      throw new ServiceUnavailableException("Transactional email is not configured. Set RESEND_API_KEY and MAIL_FROM.");
    }
  }

  async sendStaffInvitation(input: { email: string; roleName: string; invitationUrl: string; expiresAt: Date }): Promise<boolean> {
    this.assertAvailable();
    if (!this.isConfigured()) return false;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [input.email],
        subject: "Your PMC OCS staff invitation",
        text: "You have been invited to the PMC OCS portal as " + input.roleName + ". Accept within 72 hours: " + input.invitationUrl,
        html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1 style="font-size:28px">Your staff invitation</h1><p>You have been invited to access the PMC OCS management portal as <strong>' + input.roleName + '</strong>.</p><p><a href="' + input.invitationUrl + '" style="display:inline-block;background:#172a22;color:#fff;padding:14px 22px;text-decoration:none">Accept invitation</a></p><p>This one-time invitation expires in 72 hours.</p><p style="font-size:12px;color:#68746d">If you were not expecting this invitation, you can ignore this email.</p></div>',
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ServiceUnavailableException("Invitation email delivery failed: " + detail.slice(0, 300));
    }
    return true;
  }
  async sendEmailVerification(input: { email: string; verificationUrl: string }): Promise<boolean> {
    this.assertAvailable();
    if (!this.isConfigured()) return false;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [input.email],
        subject: "Verify your PMC OCS applicant account",
        text: "Verify your email address to activate your applicant account: " + input.verificationUrl,
        html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1>Verify your email</h1><p>Confirm this email address to activate your applicant portal account.</p><p><a href="' + input.verificationUrl + '" style="display:inline-block;background:#172a22;color:#fff;padding:14px 22px;text-decoration:none">Verify email address</a></p><p style="font-size:12px;color:#68746d">This verification link expires in 24 hours.</p></div>',
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ServiceUnavailableException("Verification email delivery failed: " + detail.slice(0, 300));
    }
    return true;
  }


  async sendPasswordReset(input: { email: string; resetUrl: string }): Promise<boolean> {
    this.assertAvailable();
    if (!this.isConfigured()) return false;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [input.email],
        subject: "Reset your PMC OCS portal password",
        text: "Use this one-time link to reset your password within one hour: " + input.resetUrl,
        html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172a22"><p style="letter-spacing:2px;color:#9b834c;font-size:11px">OFFICER CANDIDATE SCHOOL</p><h1>Reset your password</h1><p>We received a request to reset your portal password.</p><p><a href="' + input.resetUrl + '" style="display:inline-block;background:#172a22;color:#fff;padding:14px 22px;text-decoration:none">Reset password</a></p><p style="font-size:12px;color:#68746d">This one-time link expires in one hour. If you did not request this, ignore this email.</p></div>',
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ServiceUnavailableException("Password reset email delivery failed: " + detail.slice(0, 300));
    }
    return true;
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] ?? char));
  }

  async sendNotification(input: { email: string; title: string; message: string; link?: string | null }): Promise<boolean> {
    if (!this.isConfigured()) return false;
    const title = this.escapeHtml(input.title);
    const message = this.escapeHtml(input.message).replace(/\n/g, "<br/>");
    const base = (process.env.WEB_URL ?? process.env.APP_URL ?? "").replace(/\/$/, "");
    const safeLink = input.link && base ? base + input.link : "";
    const linkMarkup = safeLink ? '<p><a href="' + this.escapeHtml(safeLink) + '" style="display:inline-block;background:#7b111b;color:#fff;padding:13px 20px;text-decoration:none">View notification</a></p>' : "";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [input.email],
        subject: "PMC OCS: " + input.title,
        text: input.message + (safeLink ? "\n\nOpen: " + safeLink : ""),
        html: '<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#282226;border-top:4px solid #d7ad3c;padding:28px"><p style="letter-spacing:2px;color:#7b111b;font-size:11px;font-weight:bold">OFFICER CANDIDATE SCHOOL</p><h1 style="font-size:26px">' + title + '</h1><p style="font-size:14px;line-height:1.8">' + message + '</p>' + linkMarkup + '<p style="font-size:11px;color:#746966">Automated notice from the fictional PMC OCS roleplay platform.</p></div>',
      }),
    });
    if (!response.ok) throw new ServiceUnavailableException("Notification email delivery failed.");
    return true;
  }

}
