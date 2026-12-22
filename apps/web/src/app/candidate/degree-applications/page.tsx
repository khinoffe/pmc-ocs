"use client";

import { useCallback, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Requirement = { id: string; code: string; title: string; description: string | null; isRequired: boolean };
type Program = { id: string; code: string; name: string; degreeLevel: string | null; requirements: Requirement[] };
type Submission = { id: string; requirementId: string; fileName: string; mimeType: string; sizeBytes: number; status: string; reviewNotes: string | null; requirement: Requirement };
type Application = {
  id: string; applicationNumber: string; status: string; createdAt: string; submittedAt: string | null;
  targetProgram: { id: string; code: string; name: string };
  previousEnrollment: { enrollmentNumber: string; program: { code: string; name: string } } | null;
  submissions: Submission[];
  enrollment: { enrollmentNumber: string; status: string; cor: { corNumber: string; status: string; verificationCode: string } | null } | null;
};
export default function CandidateDegreeApplicationsPage() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [selectedProgram, setSelectedProgram] = useState("");
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  const load = useCallback(async () => {
    const [catalogResponse, applicationsResponse] = await Promise.all([
      fetch(`${API}/degree/catalog`, { credentials: "include" }),
      fetch(`${API}/degree/applications/mine`, { credentials: "include" }),
    ]);
    const catalogData = await catalogResponse.json().catch(() => []);
    const applicationData = await applicationsResponse.json().catch(() => []);
    if (!catalogResponse.ok || !applicationsResponse.ok) throw new Error(catalogData.message ?? applicationData.message ?? "Unable to load degree applications.");
    setPrograms(Array.isArray(catalogData) ? catalogData : []);
    setApplications(Array.isArray(applicationData) ? applicationData : []);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const me = await fetch(`${API}/auth/me`, { credentials: "include" });
        if (!me.ok) throw new Error("Sign in to access degree applications.");
        if (active) setAuthorized(true);
        await load();
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load degree applications."); }
      finally { if (active) setReady(true); }
    }
    void init();
    return () => { active = false; };
  }, [load]);

  async function createApplication() {
    if (!selectedProgram) return;
    setBusy("create"); setError(""); setNotice("");
    try {
      const response = await fetch(`${API}/degree/applications`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetProgramId: selectedProgram }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Unable to create degree application.");
      await load(); setSelectedProgram(""); setNotice(`Application ${result.applicationNumber} created. Upload the required documents before submitting.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Application creation failed."); }
    finally { setBusy(""); }
  }

  async function uploadDocument(application: Application, requirement: Requirement) {
    const file = files[`${application.id}:${requirement.id}`];
    if (!file) { setError("Choose a PDF, PNG, or JPEG file first."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("The maximum document size is 5 MB."); return; }
    setBusy(`${application.id}:${requirement.id}`); setError(""); setNotice("");
    try {
      const body = new FormData(); body.set("requirementId", requirement.id); body.set("file", file);
      const response = await fetch(`${API}/degree/applications/${application.id}/documents`, {
        method: "POST", credentials: "include", body,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Document upload failed.");
      await load();
      setFiles((current) => { const next = { ...current }; delete next[`${application.id}:${requirement.id}`]; return next; });
      setNotice(`${requirement.title} uploaded successfully.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Document upload failed."); }
    finally { setBusy(""); }
  }

  async function submitApplication(application: Application) {
    setBusy(application.id); setError(""); setNotice("");
    try {
      const response = await fetch(`${API}/degree/applications/${application.id}/submit`, { method: "POST", credentials: "include" });
      const result = await response.json();
      if (!response.ok) {
        const missing = Array.isArray(result.missing) ? ` Missing: ${result.missing.map((item: { title: string }) => item.title).join(", ")}.` : "";
        throw new Error((result.message ?? "Application submission failed.") + missing);
      }
      await load(); setNotice(`Application ${application.applicationNumber} submitted for registrar review.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Application submission failed."); }
    finally { setBusy(""); }
  }

  async function downloadOwnDocument(submission: Submission) {
    setBusy(submission.id); setError("");
    try {
      const response = await fetch(`${API}/degree/applications/documents/${submission.id}/download`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to download your uploaded document.");
      const blob = await response.blob(); const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = submission.fileName; anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Download failed."); }
    finally { setBusy(""); }
  }

  const openPrograms = programs.filter((program) => !applications.some((application) =>
    application.targetProgram.id === program.id && ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION"].includes(application.status)));
  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>ACADEMIC ADMISSIONS</small></span></a><div className="staff-nav" aria-label="Candidate portal navigation"><a href="/candidate/degree-applications">My applications</a><a href="/candidate/transcript">Transcript</a><a href="/candidate/graduation">Graduation</a><a href="/candidate/alumni">Alumni</a><a href="/">Public portal ↗</a></div></nav>
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> CANDIDATE SELF-SERVICE</div><h1>Degree program<br /><em>applications.</em></h1><p className="hero-description">Apply for an eligible program, upload its admission requirements, and monitor each registrar decision from your account.</p></div><div className="queue-count"><span>MY APPLICATIONS</span><strong>{applications.length.toString().padStart(2, "0")}</strong><small>Degree progression records</small></div></section>
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-subtitle" role="status">{notice}</p>}
      {!ready ? <p className="form-subtitle">Loading degree catalog…</p> : !authorized ? <section className="login-card queue-empty"><h2>Candidate sign-in required.</h2><p className="form-subtitle">{error || "Sign in to manage your academic applications."}</p><a className="submit-button button-link" href="/">Return to portal <span>→</span></a></section> : <>
        <section className="personnel-panel"><span className="form-kicker">START A DEGREE APPLICATION</span><h2>Choose your next program.</h2><p className="form-subtitle">Master's applications require a completed Bachelor's enrollment. Doctorate applications require a completed Master's enrollment.</p><div className="review-actions"><div><label htmlFor="degree-program">AVAILABLE PROGRAMS</label><select id="degree-program" value={selectedProgram} onChange={(event) => setSelectedProgram(event.target.value)}><option value="">Select a program</option>{openPrograms.map((program) => <option key={program.id} value={program.id}>{program.code} — {program.name}</option>)}</select></div><button className="submit-button" disabled={!selectedProgram || busy === "create"} onClick={() => void createApplication()}>{busy === "create" ? "Creating…" : "Start application"} <span>→</span></button></div></section>
        {applications.length === 0 ? <section className="login-card queue-empty"><h2>No degree applications yet.</h2><p className="form-subtitle">Choose an eligible program above to begin.</p></section> : <section className="application-queue">{applications.map((application) => {
          const program = programs.find((item) => item.id === application.targetProgram.id);
          const editable = ["DRAFT", "FOR_CORRECTION"].includes(application.status);
          const requirements = program?.requirements ?? [];
          const submitted = new Set(application.submissions.filter((item) => item.status !== "REJECTED").map((item) => item.requirementId));
          const missing = requirements.filter((item) => item.isRequired && !submitted.has(item.id));
          return <article className="application-review-card" key={application.id}>
            <div className="application-card-head"><div><span className="application-code">{application.applicationNumber}</span><h2>{application.targetProgram.code} · {application.targetProgram.name}</h2><p>{application.previousEnrollment ? `Prerequisite: ${application.previousEnrollment.program.code} (${application.previousEnrollment.enrollmentNumber})` : "Bachelor's entry pathway"}</p></div><span className="status-pill">{application.status.replaceAll("_", " ")}</span></div>
            <div className="candidate-facts"><div><small>CREATED</small><strong>{new Date(application.createdAt).toLocaleDateString()}</strong></div><div><small>DOCUMENTS</small><strong>{application.submissions.length} / {requirements.length}</strong></div><div><small>ENROLLMENT</small><strong>{application.enrollment?.enrollmentNumber ?? "Not issued"}</strong></div><div><small>COR</small><strong>{application.enrollment?.cor?.corNumber ?? "Not issued"}</strong></div></div>
            {requirements.length > 0 && <div className="review-history"><h3>Admission requirements</h3>{requirements.map((requirement) => {
              const submission = application.submissions.find((item) => item.requirementId === requirement.id);
              return <div className="review-history-entry" key={requirement.id}><strong>{requirement.code} · {requirement.title} {requirement.isRequired ? "(Required)" : "(Optional)"}</strong>{requirement.description && <p>{requirement.description}</p>}
                {submission ? <><span>{submission.fileName} · {submission.status.replaceAll("_", " ")}</span>{submission.reviewNotes && <p>Registrar note: {submission.reviewNotes}</p>}<button className="text-button" disabled={busy === submission.id} onClick={() => void downloadOwnDocument(submission)}>Download uploaded file ↗</button></> : <span>Not uploaded</span>}
                {editable && <div className="review-actions"><input aria-label={`Choose file for ${requirement.title}`} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={(event) => setFiles((current) => ({ ...current, [`${application.id}:${requirement.id}`]: event.target.files?.[0] }))} /><button className="secondary-button" disabled={!files[`${application.id}:${requirement.id}`] || busy === `${application.id}:${requirement.id}`} onClick={() => void uploadDocument(application, requirement)}>{busy === `${application.id}:${requirement.id}` ? "Uploading…" : "Upload / replace"}</button></div>}
              </div>;
            })}</div>}
            {editable && <div className="review-actions"><button className="submit-button" disabled={busy === application.id || missing.length > 0} onClick={() => void submitApplication(application)}>Submit for review <span>→</span></button></div>}
            {editable && missing.length > 0 && <p className="form-subtitle">Required documents remaining: {missing.map((item) => item.title).join(", ")}.</p>}
            {application.enrollment?.cor?.status === "ISSUED" && <p className="form-subtitle">Your COR is issued: {application.enrollment.cor.corNumber} · verification {application.enrollment.cor.verificationCode}</p>}
            {application.submittedAt && <p className="submitted-date">Submitted {new Date(application.submittedAt).toLocaleString()}</p>}
          </article>;
        })}</section>}
      </>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
