"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useSession } from "../../../components/session-context";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Batch = { id: string; code: string; name: string; _count: { cadets: number } };
type Cadet = { id: string; cadetNumber: string; status: string; user: { displayName: string; robloxUsername: string | null }; batch: { name: string } | null; application: { trackingCode: string } };
type Accepted = { id: string; trackingCode: string; applicant: { displayName: string } };
const STATUSES = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "DISMISSED"];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

async function acceptedApplications() {
  const all: Accepted[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await api<{ data: Accepted[]; pagination: { hasNextPage: boolean } }>(`/applications?status=ACCEPTED&page=${page}&pageSize=50`);
    all.push(...result.data);
    if (!result.pagination.hasNextPage) break;
  }
  return all;
}

export default function CadetRegistryPage() {
  const session = useSession();
  const permissions = session?.state === "signed-in" ? session.permissions : [];
  const canManage = permissions.includes("cadets.manage");
  const canEnroll = permissions.includes("registration.manage") && permissions.includes("applications.read");
  const [cadets, setCadets] = useState<Cadet[] | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [accepted, setAccepted] = useState<Accepted[]>([]);
  const [batchForm, setBatchForm] = useState({ code: "", name: "" });
  const [enrollForm, setEnrollForm] = useState({ applicationId: "", batchId: "" });
  const [pendingStatus, setPendingStatus] = useState<{ id: string; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [cadetRows, batchRows, acceptedRows] = await Promise.all([
      api<Cadet[]>("/cadets"), api<Batch[]>("/cadets/batches"), canEnroll ? acceptedApplications() : Promise.resolve([]),
    ]);
    setCadets(cadetRows); setBatches(batchRows); setAccepted(acceptedRows);
  }, [canEnroll]);

  useEffect(() => { load().catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load the cadet registry.")); }, [load]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await load(); setNotice(message); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed."); }
    finally { setBusy(false); }
  }

  function createBatch(event: FormEvent) {
    event.preventDefault();
    void run(async () => { await api("/cadets/batches", { method: "POST", body: JSON.stringify(batchForm) }); setBatchForm({ code: "", name: "" }); }, "Batch created.");
  }

  function enroll(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await api("/cadets/enroll", { method: "POST", body: JSON.stringify({ applicationId: enrollForm.applicationId, ...(enrollForm.batchId ? { batchId: enrollForm.batchId } : {}) }) });
      setEnrollForm({ applicationId: "", batchId: "" });
    }, "Cadet enrolled.");
  }

  const waiting = accepted.filter((item) => !cadets?.some((cadet) => cadet.application.trackingCode === item.trackingCode));

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> PERSONNEL AND ADMINISTRATIVE AFFAIRS</div><h1>Cadet<br /><em>registry.</em></h1><p className="hero-description">Organize cadet batches, enrol accepted applicants, and keep each cadet&apos;s status current.</p></div></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {canEnroll && cadets && <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">ACCEPTED APPLICANTS</span><h2>Enrol a cadet</h2></div></div>
        {waiting.length === 0 ? <p className="form-subtitle">No accepted applicant is waiting to be enrolled.</p> : <form className="queue-filters" onSubmit={enroll}>
          <div><label htmlFor="applicant">APPLICANT</label><select id="applicant" required value={enrollForm.applicationId} onChange={(e) => setEnrollForm({ ...enrollForm, applicationId: e.target.value })}><option value="">Select an applicant</option>{waiting.map((item) => <option key={item.id} value={item.id}>{item.applicant.displayName} · {item.trackingCode}</option>)}</select></div>
          <div><label htmlFor="batch">BATCH (OPTIONAL)</label><select id="batch" value={enrollForm.batchId} onChange={(e) => setEnrollForm({ ...enrollForm, batchId: e.target.value })}><option value="">No batch</option>{batches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          <button className="submit-button" disabled={busy}>Enrol cadet</button>
        </form>}</section>}
      {canManage && <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">BATCHES</span><h2>Create a batch</h2></div></div>
        <form className="queue-filters" onSubmit={createBatch}>
          <div><label htmlFor="code">CODE</label><input id="code" required minLength={2} maxLength={40} value={batchForm.code} onChange={(e) => setBatchForm({ ...batchForm, code: e.target.value })} /></div>
          <div><label htmlFor="name">NAME</label><input id="name" required minLength={3} maxLength={120} value={batchForm.name} onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })} /></div>
          <button className="submit-button" disabled={busy}>Create batch</button>
        </form>
        {batches.length > 0 && <p className="form-subtitle">{batches.map((item) => `${item.name} (${item._count.cadets})`).join(" · ")}</p>}</section>}
      {!cadets ? (error ? null : <p className="form-subtitle">Loading cadet registry…</p>)
        : cadets.length === 0 ? <p className="form-subtitle">No cadets are registered yet.</p>
        : <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">REGISTERED CADETS</span><h2>{cadets.length} on record</h2></div></div>
          <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CADET</th><th>NUMBER</th><th>BATCH</th><th>STATUS</th></tr></thead><tbody>
            {cadets.map((cadet) => <tr key={cadet.id}>
              <td><strong>{cadet.user.displayName}</strong><small>{cadet.application.trackingCode}</small></td>
              <td>{cadet.cadetNumber}</td><td>{cadet.batch?.name ?? "—"}</td>
              <td>{canManage && cadet.status !== "GRADUATED"
                ? <div className="inline-status-control">
                  <select aria-label={`Status of ${cadet.user.displayName}`} value={pendingStatus?.id === cadet.id ? pendingStatus.status : cadet.status} disabled={busy} onChange={(e) => { const status = e.target.value; setPendingStatus(status === cadet.status ? null : { id: cadet.id, status }); }}>{STATUSES.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select>
                  {pendingStatus?.id === cadet.id && <span className="inline-status-actions">
                    <button type="button" className="submit-button" disabled={busy} onClick={() => void run(async () => { await api(`/cadets/${cadet.id}/status`, { method: "PATCH", body: JSON.stringify({ status: pendingStatus.status }) }); setPendingStatus(null); }, "Status updated.")}>Confirm</button>
                    <button type="button" className="secondary-button" disabled={busy} onClick={() => setPendingStatus(null)}>Cancel</button>
                  </span>}
                </div>
                : <span className="status-pill">{cadet.status.replaceAll("_", " ")}</span>}</td>
            </tr>)}
          </tbody></table></div></section>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
