"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost, formatApiError } from "../../../lib/api";

type Log = { id: string; recipient: string; subject: string; status: string; error: string | null; createdAt: string };
type Invite = { id: string; email: string; status: string; expiresAt: string; role: { name: string } };

const LABELS: Record<string, string> = {
  SENDING: "Sending (in flight)",
  ACCEPTED_BY_GMAIL: "Accepted by Gmail API",
  DEVELOPMENT_PREVIEW: "Development preview (Gmail unconfigured)",
  DUPLICATE_SUPPRESSED: "Duplicate suppressed",
  FAILED: "Failed",
};

const TEMPLATES: [string, string][] = [
  [
    "Staff appointment invitation (Stage 5)",
    "Issued strictly after School Commandant approval. Contains official position, assigned office, onboarding instructions, and a single-use SHA-256 hashed link with configurable expiry (default 72h).",
  ],
  ["Staff invitation (legacy admin)", "Direct role invitation sent by a portal administrator. Single-use 72-hour expiry."],
  ["Email verification", "Sent after applicant registration. Holds a 24-hour verification link."],
  ["Password reset", "Sent from Forgot password. Holds a single-use 1-hour reset link."],
  ["Notification", "Sent for account notifications, with the notification title and message."],
];

export default function EmailPage() {
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLogs(await apiGet<Log[]>("/email/history" + (status ? "?status=" + status : "")));
      setInvites(await apiGet<Invite[]>("/auth/staff-invitations"));
    } catch (e) {
      setMessage(formatApiError(e, "Unable to load email records."));
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(id: string, action: "resend" | "revoke") {
    setBusy(true);
    setMessage("");
    try {
      await apiPost(`/auth/staff-invitations/${id}/${action}`);
      setMessage(
        action === "resend"
          ? "A new invitation link was sent. The old link no longer works."
          : "Invitation revoked.",
      );
    } catch (e) {
      setMessage(formatApiError(e, "The action failed."));
    } finally {
      await load();
      setBusy(false);
    }
  }

  return (
    <main className="site-shell staff-page">
      <section className="command-banner">
        <div className="eyebrow">
          <span className="eyebrow-line" /> GMAIL DELIVERY AUDIT & INVITATION LOG
        </div>
        <h1>
          <em>Email</em> & Invitations.
        </h1>
        <p>
          “Accepted by Gmail API” confirms Gmail accepted the outbound message — it does not claim recipient inbox
          placement. Staff appointments are initiated and approved in{" "}
          <Link href="/staff/command#appointments" style={{ color: "#e3c988", fontWeight: 700 }}>
            School Command → Staff Appointments
          </Link>
          .
        </p>
      </section>

      {message && (
        <p className="form-subtitle" role="status">
          {message}
        </p>
      )}

      <section className="personnel-panel">
        <div className="personnel-panel-head">
          <div>
            <span className="form-kicker">STAFF INVITATIONS</span>
            <h2>Issued Onboarding Invitations</h2>
          </div>
        </div>
        <div className="personnel-table-wrap">
          <table className="personnel-table">
            <thead>
              <tr>
                <th>RECIPIENT</th>
                <th>STATUS</th>
                <th>EXPIRES</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((i) => (
                <tr key={i.id}>
                  <td>
                    <strong>{i.email}</strong>
                    <small>{i.role.name}</small>
                  </td>
                  <td>
                    <span className="status-pill">{i.status}</span>
                  </td>
                  <td>{new Date(i.expiresAt).toLocaleString()}</td>
                  <td>
                    {i.status !== "ACCEPTED" && (
                      <span className="inline-toolbar inline-toolbar--tight">
                        <button className="secondary-button" disabled={busy} onClick={() => void act(i.id, "resend")}>
                          Resend
                        </button>
                        {i.status === "PENDING" && (
                          <button className="secondary-button" disabled={busy} onClick={() => void act(i.id, "revoke")}>
                            Revoke
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {!invites.length && (
                <tr>
                  <td colSpan={4}>No invitations yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="personnel-panel">
        <div className="personnel-panel-head">
          <div>
            <span className="form-kicker">TRUTHFUL DELIVERY LOG</span>
            <h2>Recent Gmail API Messages</h2>
          </div>
          <select aria-label="Filter by delivery status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="personnel-table-wrap">
          <table className="personnel-table">
            <thead>
              <tr>
                <th>RECIPIENT</th>
                <th>STATUS</th>
                <th>WHEN</th>
              </tr>
            </thead>
            <tbody>
              {(logs ?? []).map((log) => (
                <tr key={log.id}>
                  <td>
                    <strong>{log.recipient}</strong>
                    <small>{log.subject}</small>
                  </td>
                  <td>
                    <span className="status-pill">{LABELS[log.status] ?? log.status}</span>
                    {log.error && <small>{log.error}</small>}
                  </td>
                  <td>{new Date(log.createdAt).toLocaleString()}</td>
                </tr>
              ))}
              {logs && !logs.length && (
                <tr>
                  <td colSpan={3}>No messages recorded yet.</td>
                </tr>
              )}
              {!logs && (
                <tr>
                  <td colSpan={3}>Loading…</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="personnel-panel">
        <span className="form-kicker">TEMPLATES</span>
        <h2>Institutional Email Templates</h2>
        {TEMPLATES.map(([name, text]) => (
          <article key={name}>
            <strong>{name}</strong>
            <p className="form-subtitle">{text}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
