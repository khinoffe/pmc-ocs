"use client";

import Link from "next/link";
import { useState } from "react";
import { OFFICES, OfficeCode } from "../lib/offices";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

const ROLES: Record<OfficeCode, [string, string][]> = {
  OPAA: [["ADMISSION_OFFICER", "Admission Officer"], ["RECRUITMENT_OFFICER", "Recruitment Officer"], ["EVALUATOR", "Evaluator"], ["REGISTRAR", "Registrar"], ["LOGISTICS_OFFICER", "Logistics Officer"]],
  OTAA: [["ACADEMIC_OFFICER", "Academic Officer"], ["TRAINING_OFFICER", "Training Officer"], ["INSTRUCTOR", "Instructor"]],
  ODPA: [["DISCIPLINARY_OFFICER", "Disciplinary Officer"]],
};

export function StaffInvite() {
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${API}/auth/staff-invitations`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, roleKey }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(Array.isArray(result.message) ? result.message.join(", ") : result.message ?? "Unable to send the invitation.");
      setNotice(result.delivery === "EMAIL_SENT" ? "Invitation accepted by Gmail for sending. The link expires in 72 hours." : "Invitation created, but no email was sent.");
      setEmail(""); setRoleKey("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to send the invitation."); }
    finally { setBusy(false); }
  }

  return <section className="personnel-panel">
    <div className="personnel-panel-head">
      <div><span className="form-kicker">STAFF ONBOARDING</span><h2>Invite a staff member to an office</h2></div>
      <Link className="secondary-button button-link" href="/staff/email">Manage invitations</Link>
    </div>
    <form className="form-grid" onSubmit={(event) => void send(event)}>
      <label className="form-field"><span>EMAIL</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="form-field"><span>OFFICE AND ROLE</span><select required value={roleKey} onChange={(e) => setRoleKey(e.target.value)}><option value="">Select a role</option>
        {(Object.keys(ROLES) as OfficeCode[]).map((code) => <optgroup key={code} label={OFFICES[code]}>{ROLES[code].map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>)}
      </select></label>
      <button className="submit-button" type="submit" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="form-success" role="status">{notice}</p>}
  </section>;
}
