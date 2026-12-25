"use client";

import { useState } from "react";
import type { StaffInvitationDelivery } from "@pmc-ocs/shared";
import { apiPost, formatApiError } from "../lib/api";
import { OFFICES, OfficeCode } from "../lib/offices";

const ROLES: Record<OfficeCode, [string, string][]> = {
  OPAA: [["ADMISSION_OFFICER", "Admission Officer"], ["RECRUITMENT_OFFICER", "Recruitment Officer"], ["EVALUATOR", "Evaluator"], ["REGISTRAR", "Registrar"], ["LOGISTICS_OFFICER", "Logistics Officer"]],
  OTAA: [["ACADEMIC_OFFICER", "Academic Officer"], ["TRAINING_OFFICER", "Training Officer"], ["INSTRUCTOR", "Instructor"]],
  ODPA: [["DISCIPLINARY_OFFICER", "Disciplinary Officer"]],
};

export function StaffInvite() {
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const result = await apiPost<{ delivery?: StaffInvitationDelivery }>(
        "/auth/staff-invitations",
        { email, roleKey },
        { fallbackError: "Unable to send the invitation." },
      );
      setMessage(result.delivery === "EMAIL_SENT" ? "Invitation accepted by Gmail for sending. The link expires in 72 hours." : "Invitation created, but no email was sent.");
      setEmail(""); setRoleKey("");
    } catch (cause) { setMessage(formatApiError(cause, "Unable to send the invitation.")); }
    finally { setBusy(false); }
  }

  return <section className="personnel-panel">
    <span className="form-kicker">STAFF ONBOARDING</span><h2>Invite a staff member to an office</h2>
    <form className="form-grid" onSubmit={(event) => void send(event)}>
      <label className="form-field"><span>EMAIL</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="form-field"><span>OFFICE AND ROLE</span><select required value={roleKey} onChange={(e) => setRoleKey(e.target.value)}><option value="">Select a role</option>
        {(Object.keys(ROLES) as OfficeCode[]).map((code) => <optgroup key={code} label={OFFICES[code]}>{ROLES[code].map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>)}
      </select></label>
      <button className="submit-button" type="submit" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</button>
    </form>
    {message && <p className="form-subtitle" role="status">{message}</p>}
  </section>;
}
