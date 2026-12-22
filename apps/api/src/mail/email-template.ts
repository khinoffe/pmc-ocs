// Shared branded layout. Tables and inline styles keep it consistent across email clients.
export type EmailContent = {
  title: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  note?: string;
};

export const EMAIL_DISCLAIMER = "PMC OCS is an unofficial Roblox roleplay community. It is not affiliated with the Philippine Marine Corps or any government agency.";

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character] ?? character);

export function renderEmail(content: EmailContent, webOrigin: string): { text: string; html: string } {
  const { title, paragraphs, action, note } = content;
  const text = [title, ...paragraphs, action ? `${action.label}: ${action.url}` : "", note ?? "", "--", EMAIL_DISCLAIMER]
    .filter(Boolean).join("\n\n");

  const logo = `${webOrigin}/images/pmc-ocs-philippine-marine-corps-emblem.png`;
  const button = action ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0"><tr><td bgcolor="#69121e" style="border-radius:3px"><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:14px 26px;color:#ffffff;font-weight:bold;font-size:14px;text-decoration:none">${escapeHtml(action.label)}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#6b6b6b">If the button does not work, copy this link:<br><a href="${escapeHtml(action.url)}" style="color:#69121e;word-break:break-all">${escapeHtml(action.url)}</a></p>` : "";

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4efe6;font-family:Arial,Helvetica,sans-serif;color:#2b0f14">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4efe6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #d9d2c3">
<tr><td align="center" bgcolor="#69121e" style="padding:22px;border-bottom:4px solid #b08a45">
<img src="${escapeHtml(logo)}" width="96" height="70" alt="Philippine Marine Corps emblem" style="display:block;border:0;background:#ffffff;border-radius:6px;padding:6px">
<div style="margin-top:12px;color:#ffffff;font-size:15px;font-weight:bold;letter-spacing:2px">OFFICER CANDIDATE SCHOOL</div></td></tr>
<tr><td style="padding:32px 28px">
<h1 style="margin:0 0 18px;font-family:Georgia,serif;font-size:24px;font-weight:normal;color:#69121e">${escapeHtml(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.7">${escapeHtml(p).replace(/\r?\n/g, "<br>")}</p>`).join("\n")}
${button}${note ? `<p style="margin:0;font-size:12px;line-height:1.6;color:#6b6b6b">${escapeHtml(note)}</p>` : ""}
</td></tr>
<tr><td bgcolor="#f7f1e4" style="padding:18px 28px;font-size:11px;line-height:1.6;color:#6b6b6b">${escapeHtml(EMAIL_DISCLAIMER)}</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}
