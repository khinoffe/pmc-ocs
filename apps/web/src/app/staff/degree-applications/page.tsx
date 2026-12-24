"use client";
import { Icon } from "../../../components/icon";

import { useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Submission = {
  id: string; requirementId: string; fileName: string; mimeType: string; sizeBytes: number;
  status: string; reviewedAt: string | null; reviewNotes: string | null; createdAt: string;
  requirement: { id: string; code: string; title: string; description: string | null; isRequired: boolean };
};
type DegreeApplication = {
  id: string; applicationNumber: string; status: string; createdAt: string; submittedAt: string | null;
  applicant: { id: string; displayName: string; robloxUsername: string | null; email: string };
  targetProgram: { code: string; name: string; description?: string | null; admissionRequirements: { id: string; code: string; title: string; isRequired: boolean; isActive: boolean }[] };
  previousEnrollment: { enrollmentNumber: string; program: { code: string; name: string } } | null;
  submissions: Submission[];
  reviewedAt: string | null;
  enrollment: { enrollmentNumber: string } | null;
};
const formatSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
type CatalogProgram = { id: string; code: string; name: string; requirements: { id: string; code: string; title: string; isRequired: boolean }[] };

function RequirementManager() {
  const [programs, setPrograms] = useState<CatalogProgram[]>([]);
  const [programId, setProgramId] = useState("");
  const [draft, setDraft] = useState({ code: "", title: "", description: "", isRequired: true });
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const response = await fetch(`${API_URL}/degree/catalog`, { credentials: "include" });
    const result = await response.json();
    if (response.ok && Array.isArray(result)) setPrograms(result);
  }
  useEffect(() => { void load().catch(() => setMessage("Unable to load programs.")); }, []);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true); setMessage("");
    try {
      const response = await fetch(`${API_URL}/degree/registrar/programs/${programId}/requirements`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(Array.isArray(result.message) ? result.message.join(", ") : result.message ?? "Unable to add the requirement.");
      setDraft({ code: "", title: "", description: "", isRequired: true });
      setMessage("Requirement added.");
      await load();
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Unable to add the requirement."); }
    finally { setSaving(false); }
  }
  const current = programs.find((program) => program.id === programId);

  return <section className="personnel-panel">
    <span className="form-kicker">ADMISSION REQUIREMENTS</span><h2>Required documents per program</h2>
    <form className="form-grid" onSubmit={(event) => void add(event)}>
      <label className="form-field"><span>PROGRAM</span><select required value={programId} onChange={(e) => setProgramId(e.target.value)}><option value="">Select a program</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="form-field"><span>REQUIREMENT CODE</span><input required value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} /></label>
      <label className="form-field"><span>DOCUMENT NAME</span><input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      <label className="form-field"><span>INSTRUCTIONS (OPTIONAL)</span><input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
      <label className="check-field"><input type="checkbox" checked={draft.isRequired} onChange={(e) => setDraft({ ...draft, isRequired: e.target.checked })} /> Required before submission</label>
      <button className="submit-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Add requirement"}</button>
    </form>
    {message && <p className="form-subtitle" role="status">{message}</p>}
    {current && (current.requirements.length === 0 ? <p className="form-subtitle">No documents are required for this program yet.</p> : <ul>{current.requirements.map((r) => <li key={r.id}>{r.code} · {r.title} ({r.isRequired ? "Required" : "Optional"})</li>)}</ul>)}
  </section>;
}

export default function StaffDegreeApplicationsPage() {
  const [items, setItems] = useState<DegreeApplication[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  const [view, setView] = useState<"open" | "decided">("open");
  const [notice, setNotice] = useState("");

  async function loadQueue(which: "open" | "decided" = view) {
    const response = await fetch(`${API_URL}/degree/registrar/applications?view=${which}`, { credentials: "include" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message ?? "You do not have permission to review degree applications.");
    setItems(Array.isArray(result) ? result : []);
  }
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const me = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
        if (!me.ok) throw new Error("Sign in with an authorized registrar account.");
        if (active) setAuthorized(true);
        await loadQueue();
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load degree applications.");
      } finally { if (active) setReady(true); }
    }
    void init();
    return () => { active = false; };
  }, []);

  async function showView(which: "open" | "decided") {
    setView(which); setItems([]); setError(""); setNotice(""); setReady(false);
    try { await loadQueue(which); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load degree applications."); }
    finally { setReady(true); }
  }
  async function reviewDocument(application: DegreeApplication, submission: Submission, status: "ACCEPTED" | "REJECTED") {
    setBusy(submission.id); setError("");
    try {
      const response = await fetch(`${API_URL}/degree/registrar/documents/${submission.id}/review`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, notes: notes[submission.id] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Document review failed.");
      await loadQueue();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Document review failed."); }
    finally { setBusy(""); }
  }
  async function downloadDocument(submission: Submission) {
    setBusy(submission.id); setError("");
    try {
      const response = await fetch(`${API_URL}/degree/registrar/documents/${submission.id}/download`, { credentials: "include" });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message ?? "Unable to download admission document.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = submission.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Document download failed."); }
    finally { setBusy(""); }
  }
  async function decideApplication(application: DegreeApplication, decision: "APPROVED" | "FOR_CORRECTION" | "REJECTED") {
    setBusy(application.id); setError("");
    try {
      const response = await fetch(`${API_URL}/degree/registrar/applications/${application.id}/decision`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, notes: decisionNotes[application.id] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Application decision failed.");
      setNotice(decision === "FOR_CORRECTION"
        ? `${application.applicationNumber} returned to the applicant. It stays in this list until resubmitted or decided.`
        : `${application.applicationNumber} ${decision === "APPROVED" ? `approved, enrollment ${result.enrollment?.enrollmentNumber ?? ""} created` : "rejected"}. Find it under Decided.`);
      await loadQueue();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Application decision failed."); }
    finally { setBusy(""); }
  }
  return (
    <main className="site-shell staff-page">
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> REGISTRAR WORKSPACE</div><h1>Degree application<br /><em>document review.</em></h1><p className="hero-description">Inspect submitted admission requirements, record document decisions, and finalize eligible degree applications.</p></div><div className="queue-count"><span>{view === "open" ? "OPEN APPLICATIONS" : "DECIDED APPLICATIONS"}</span><strong>{items.length.toString().padStart(2, "0")}</strong><small>Maximum 100 queue records</small></div></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {authorized && <RequirementManager />}
      {authorized && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 18px" }}>
        <button type="button" className="secondary-button" aria-pressed={view === "open"} onClick={() => void showView("open")}>{view === "open" ? "● " : ""}Awaiting review</button>
        <button type="button" className="secondary-button" aria-pressed={view === "decided"} onClick={() => void showView("decided")}>{view === "decided" ? "● " : ""}Decided</button>
      </div>}
      {!ready ? <p className="form-subtitle">Loading registrar queue…</p> : !authorized ? <section className="login-card queue-empty"><h2>Registrar sign-in required.</h2><p className="form-subtitle">{error || "Please sign in with an authorized account."}</p><a className="submit-button button-link" href="/">Return to portal <Icon name="arrow" /></a></section> : view === "decided" ? <section className="personnel-panel"><div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>APPLICANT</th><th>PROGRAM</th><th>DECISION</th><th>DECIDED</th><th>ENROLLMENT</th></tr></thead><tbody>
        {items.map((application) => <tr key={application.id}><td><strong>{application.applicant.displayName}</strong><small>{application.applicationNumber}</small></td><td>{application.targetProgram.code}</td><td><span className="status-pill">{application.status}</span></td><td>{application.reviewedAt ? new Date(application.reviewedAt).toLocaleDateString() : "—"}</td><td>{application.enrollment?.enrollmentNumber ?? "—"}</td></tr>)}
        {items.length === 0 && <tr><td colSpan={5}>No applications have been approved or rejected yet.</td></tr>}
      </tbody></table></div><p className="form-subtitle">Enrolled applicants continue in Registration (COR).</p></section> : items.length === 0 ? <section className="login-card queue-empty"><h2>No degree applications awaiting review.</h2><p className="form-subtitle">New submitted applications will appear here.</p></section> : <section className="application-queue">{items.map((application) => {
        const required = application.targetProgram.admissionRequirements.filter((requirement) => requirement.isRequired && requirement.isActive);
        const allRequiredAccepted = required.every((requirement) => application.submissions.some((submission) => submission.requirementId === requirement.id && submission.status === "ACCEPTED"));
        return <article className="application-review-card" key={application.id}>
          <div className="application-card-head"><div><span className="application-code">{application.applicationNumber}</span><h2>{application.applicant.displayName}</h2><p>@{application.applicant.robloxUsername || "Roblox username unavailable"} · {application.applicant.email}</p></div><span className="status-pill">{application.status.replaceAll("_", " ")}</span></div>
          <div className="candidate-facts"><div><small>TARGET PROGRAM</small><strong>{application.targetProgram.code}</strong></div><div><small>PROGRAM NAME</small><strong>{application.targetProgram.name}</strong></div><div><small>PRIOR ENROLLMENT</small><strong>{application.previousEnrollment ? application.previousEnrollment.enrollmentNumber : "First degree"}</strong></div><div><small>DOCUMENTS</small><strong>{application.submissions.length}</strong></div></div>
          <div className="review-history"><h3>Admission requirements</h3>{application.submissions.length === 0 && <p>No documents uploaded.</p>}{application.submissions.map((submission) => <div className="review-history-entry" key={submission.id}>
            <strong>{submission.requirement.code} · {submission.requirement.title} {submission.requirement.isRequired ? "(Required)" : "(Optional)"}</strong>
            <span>{submission.fileName} · {formatSize(submission.sizeBytes)} · {submission.mimeType} · {submission.status.replaceAll("_", " ")}</span>
            {submission.reviewNotes && <p>Previous note: {submission.reviewNotes}</p>}
            <div className="review-actions"><div><label htmlFor={`note-${submission.id}`}>REVIEW NOTE</label><input id={`note-${submission.id}`} value={notes[submission.id] ?? ""} maxLength={2000} onChange={(event) => setNotes((current) => ({ ...current, [submission.id]: event.target.value }))} placeholder="Optional document feedback" /></div>
              <button className="secondary-button" disabled={busy === submission.id} onClick={() => void downloadDocument(submission)}>Download file</button>
              <button className="secondary-button" disabled={busy === submission.id} onClick={() => void reviewDocument(application, submission, "ACCEPTED")}>Accept</button>
              <button className="secondary-button" disabled={busy === submission.id} onClick={() => void reviewDocument(application, submission, "REJECTED")}>Reject</button>
            </div>
          </div>)}{required.filter((requirement) => !application.submissions.some((submission) => submission.requirementId === requirement.id)).map((requirement) => <div className="review-history-entry" key={requirement.id}><strong>{requirement.code} · {requirement.title} (Required)</strong><span>Not yet uploaded by candidate.</span></div>)}</div>
          <div className="review-actions"><div><label htmlFor={`decision-${application.id}`}>APPLICATION DECISION NOTE</label><input id={`decision-${application.id}`} value={decisionNotes[application.id] ?? ""} maxLength={2000} onChange={(event) => setDecisionNotes((current) => ({ ...current, [application.id]: event.target.value }))} placeholder="Optional registrar decision note" /></div>
            <button className="submit-button" disabled={busy === application.id || !allRequiredAccepted} onClick={() => void decideApplication(application, "APPROVED")}>Approve & enroll <Icon name="arrow" /></button>
            <button className="secondary-button" disabled={busy === application.id} onClick={() => void decideApplication(application, "FOR_CORRECTION")}>Return for correction</button>
            <button className="secondary-button" disabled={busy === application.id} onClick={() => void decideApplication(application, "REJECTED")}>Reject application</button>
          </div>
          {!allRequiredAccepted && <p className="form-subtitle">Approval stays disabled until every required document is accepted.</p>}
          <p className="submitted-date">Submitted {application.submittedAt ? new Date(application.submittedAt).toLocaleString() : "date unavailable"}</p>
        </article>;
      })}</section>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
