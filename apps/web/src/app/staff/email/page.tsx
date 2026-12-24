"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Log = { id: string; recipient: string; subject: string; status: string; error: string | null; createdAt: string };
type Invite = { id: string; email: string; status: string; expiresAt: string; role: { name: string } };
const LABELS: Record<string, string> = { SENDING: "Sending or delivery unknown", ACCEPTED_BY_GMAIL: "Accepted by Gmail API", FAILED: "Failed" };
const TEMPLATES: [string, string][] = [
  ["Staff invitation", "Sent when an administrator invites a staff member. Holds a single-use link that expires in 72 hours."],
  ["Email verification", "Sent after registration. Holds a verification link."],
  ["Password reset", "Sent from Forgot password. Holds a single-use reset link."],
  ["Notification", "Sent for account notifications, with the notification title and message."],
];

async function api<T>(path: string, method = "GET"): Promise<T> {
  const response = await fetch(API + path, { method, credentials: "include" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "The request could not be completed.");
  return data as T;
}

export default function EmailPage() {
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const [historyRows, inviteRows] = await Promise.all([
        api<Log[]>("/email/history" + (status ? "?status=" + status : "")),
        api<Invite[]>("/auth/staff-invitations"),
      ]);
      setLogs(historyRows);
      setInvites(inviteRows);
      setError("");
    } catch (e) {
      setLoadFailed(true);
      setError(e instanceof Error ? e.message : "Unable to load email records.");
    }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  async function act(id: string, action: "resend" | "revoke") {
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/auth/staff-invitations/${id}/${action}`, "POST");
      setNotice(action === "resend" ? "A new invitation link was sent. The old link no longer works." : "Invitation revoked.");
    } catch (e) { setError(e instanceof Error ? e.message : "The action failed."); }
    finally { await load(); setBusy(false); }
  }

  return <main className="site-shell staff-page">
    <section className="command-banner"><h1><em>Email.</em></h1><p>“Accepted by Gmail API” means Gmail took the message. It does not confirm the message reached an inbox.</p></section>
    {error && <p className="form-error" role="alert">{error} {loadFailed && <button type="button" className="secondary-button" onClick={() => void load()}>Retry</button>}</p>}
    {notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">STAFF INVITATIONS</span><h2>Invitations</h2></div></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>RECIPIENT</th><th>STATUS</th><th>EXPIRES</th><th>ACTIONS</th></tr></thead><tbody>
        {invites.map((i) => <tr key={i.id}><td><strong>{i.email}</strong><small>{i.role.name}</small></td><td><span className="status-pill">{i.status}</span></td><td>{new Date(i.expiresAt).toLocaleString()}</td>
          <td>{i.status !== "ACCEPTED" && <span style={{ display: "flex", gap: 8 }}><button className="secondary-button" disabled={busy} onClick={() => void act(i.id, "resend")}>Resend</button>{i.status === "PENDING" && <button className="secondary-button" disabled={busy} onClick={() => void act(i.id, "revoke")}>Revoke</button>}</span>}</td></tr>)}
        {!invites.length && <tr><td colSpan={4}>{loadFailed ? "Invitations could not be loaded." : "No invitations yet."}</td></tr>}
      </tbody></table></div>
    </section>
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">SENDING HISTORY</span><h2>Recent messages</h2></div><select aria-label="Filter by delivery status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{Object.entries(LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>RECIPIENT</th><th>STATUS</th><th>WHEN</th></tr></thead><tbody>
        {(logs ?? []).map((log) => <tr key={log.id}><td><strong>{log.recipient}</strong><small>{log.subject}</small></td><td><span className="status-pill">{LABELS[log.status] ?? log.status}</span>{log.error && <small>{log.error}</small>}</td><td>{new Date(log.createdAt).toLocaleString()}</td></tr>)}
        {logs && !logs.length && <tr><td colSpan={3}>No messages recorded yet. History starts from this release.</td></tr>}
        {!logs && <tr><td colSpan={3}>{loadFailed ? "Message history could not be loaded." : "Loading…"}</td></tr>}
      </tbody></table></div>
    </section>
    <section className="personnel-panel">
      <span className="form-kicker">TEMPLATES</span><h2>What each message is for</h2>
      {TEMPLATES.map(([name, text]) => <article key={name}><strong>{name}</strong><p className="form-subtitle">{text}</p></article>)}
    </section>
  </main>;
}
