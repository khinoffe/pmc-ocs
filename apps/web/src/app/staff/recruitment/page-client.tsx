"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Icon } from "../../../components/icon";
import { apiGet, apiPatch, apiPost, formatApiError } from "../../../lib/api";

type Cycle = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: "DRAFT" | "OPEN" | "CLOSED" | "ARCHIVED";
  opensAt: string | null;
  closesAt: string | null;
  createdAt: string;
  _count?: { applications: number };
};

type Draft = { title: string; slug: string; description: string; opensAt: string; closesAt: string };
type EditDraft = { id: string; title: string; description: string; opensAt: string; closesAt: string };

const emptyDraft: Draft = { title: "", slug: "", description: "", opensAt: "", closesAt: "" };

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 150);
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function StaffRecruitmentPage() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<EditDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const data = await apiGet<Cycle[]>("/public/recruitment-cycles/manage");
    setCycles(data);
  }

  useEffect(() => {
    let active = true;
    apiGet<Cycle[]>("/public/recruitment-cycles/manage")
      .then((data) => {
        if (active) setCycles(data);
      })
      .catch((cause) => {
        if (active) setError(formatApiError(cause, "Unable to load recruitment cycles."));
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiPost("/public/recruitment-cycles", {
        title: draft.title,
        slug: draft.slug || slugify(draft.title),
        description: draft.description,
        opensAt: draft.opensAt ? new Date(draft.opensAt).toISOString() : undefined,
        closesAt: draft.closesAt ? new Date(draft.closesAt).toISOString() : undefined,
      });
      await load();
      setDraft(emptyDraft);
      setNotice("Recruitment cycle created as a draft. Open it when it is ready.");
    } catch (cause) {
      setError(formatApiError(cause, "Recruitment cycle could not be created."));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusyId(editing.id);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/public/recruitment-cycles/${editing.id}`, {
        title: editing.title,
        description: editing.description,
        opensAt: editing.opensAt ? new Date(editing.opensAt).toISOString() : null,
        closesAt: editing.closesAt ? new Date(editing.closesAt).toISOString() : null,
      });
      await load();
      setNotice(`Updated schedule & details for “${editing.title}”.`);
      setEditing(null);
    } catch (cause) {
      setError(formatApiError(cause, "Unable to update recruitment cycle."));
    } finally {
      setBusyId("");
    }
  }

  async function changeStatus(cycle: Cycle, status: "OPEN" | "CLOSED" | "ARCHIVED") {
    setBusyId(cycle.id);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/public/recruitment-cycles/${cycle.id}/status`, { status });
      await load();
      setNotice(`“${cycle.title}” is now ${status.toLowerCase()}.`);
    } catch (cause) {
      setError(formatApiError(cause, "Status update failed."));
    } finally {
      setBusyId("");
    }
  }

  const openCount = cycles.filter((c) => c.status === "OPEN").length;
  const draftCount = cycles.filter((c) => c.status === "DRAFT").length;
  const closedCount = cycles.filter((c) => c.status === "CLOSED").length;
  const totalApplicants = cycles.reduce((sum, c) => sum + (c._count?.applications ?? 0), 0);

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> OPAA RECRUITMENT ADMINISTRATION
          </div>
          <h1>
            Recruitment<br /><em>cycle control.</em>
          </h1>
          <p className="hero-description">
            Create intake periods, adjust opening and closing windows, monitor applicant volume, and control which
            recruitment cycle accepts Officer Candidate applications.
          </p>
        </div>
        <div className="queue-count">
          <span>RECRUITMENT CYCLES</span>
          <strong>{cycles.length.toString().padStart(2, "0")}</strong>
          <small>{totalApplicants} total application(s)</small>
        </div>
      </section>

      {!ready ? (
        <p className="form-subtitle">Loading recruitment cycles…</p>
      ) : error && cycles.length === 0 ? (
        <section className="login-card queue-empty">
          <h2>Staff access required.</h2>
          <p className="form-subtitle">{error}</p>
          <Link className="submit-button button-link" href="/">
            Return to portal <Icon name="arrow" />
          </Link>
        </section>
      ) : (
        <>
          <section className="s5-summary-strip" aria-label="Recruitment cycle status summary">
            <div className="s5-summary-tile">
              <span>Open Cycles</span>
              <strong>{openCount}</strong>
            </div>
            <div className="s5-summary-tile">
              <span>Draft Cycles</span>
              <strong>{draftCount}</strong>
            </div>
            <div className="s5-summary-tile">
              <span>Closed Cycles</span>
              <strong>{closedCount}</strong>
            </div>
            <div className="s5-summary-tile">
              <span>Total Intake Applications</span>
              <strong>{totalApplicants}</strong>
            </div>
          </section>

          <section className="login-card announcement-editor">
            <div className="card-topline">
              <span>NEW RECRUITMENT CYCLE</span>
              <span className="lock-icon"><Icon name="shield" /></span>
            </div>
            <p className="form-kicker">CANDIDATE INTAKE</p>
            <h2>Create an intake period.</h2>
            <p className="form-subtitle">
              New cycles begin as drafts. Opening a cycle automatically closes any other currently open cycle.
            </p>
            <form onSubmit={create}>
              <label htmlFor="cycle-title">CYCLE TITLE</label>
              <input
                id="cycle-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value, slug: draft.slug || slugify(e.target.value) })}
                minLength={4}
                maxLength={120}
                required
                placeholder="e.g. Officer Candidate Class 2027-A"
              />
              <label htmlFor="cycle-slug">PUBLIC SLUG</label>
              <input
                id="cycle-slug"
                value={draft.slug}
                onChange={(e) => setDraft({ ...draft, slug: slugify(e.target.value) })}
                minLength={3}
                maxLength={160}
                required
                placeholder="officer-candidate-class-2027-a"
              />
              <label htmlFor="cycle-description">DESCRIPTION (OPTIONAL)</label>
              <textarea
                id="cycle-description"
                rows={3}
                maxLength={2000}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Describe the recruitment intake…"
              />
              <div className="form-two-col">
                <div>
                  <label htmlFor="cycle-open">OPENS AT (OPTIONAL)</label>
                  <input
                    id="cycle-open"
                    type="datetime-local"
                    value={draft.opensAt}
                    onChange={(e) => setDraft({ ...draft, opensAt: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="cycle-close">CLOSES AT (OPTIONAL)</label>
                  <input
                    id="cycle-close"
                    type="datetime-local"
                    value={draft.closesAt}
                    onChange={(e) => setDraft({ ...draft, closesAt: e.target.value })}
                  />
                </div>
              </div>
              {error && <p className="form-error" role="alert">{error}</p>}
              {notice && <p className="form-success" role="status">{notice}</p>}
              <button className="submit-button" type="submit" disabled={busy}>
                {busy ? "Creating…" : "Create draft cycle"} <Icon name="arrow" />
              </button>
            </form>
          </section>

          <section className="announcement-management-list">
            <div className="updates-heading">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow-line" /> INTAKE REGISTER
                </div>
                <h2>Recruitment cycles.</h2>
              </div>
            </div>
            {cycles.length === 0 ? (
              <p className="empty-updates">No recruitment cycles have been created yet.</p>
            ) : (
              cycles.map((cycle) => {
                const isEditing = editing?.id === cycle.id;
                return (
                  <article className="managed-announcement" key={cycle.id}>
                    <div>
                      <span className={`managed-status ${cycle.status === "OPEN" ? "is-published" : ""}`}>
                        {cycle.status}
                      </span>
                      <h3>{cycle.title}</h3>
                      <p>{cycle.description || "No description provided."}</p>
                      <small>
                        {cycle.slug} · {cycle._count?.applications ?? 0} application(s)
                      </small>
                      <small className="schedule-line">
                        {cycle.opensAt ? new Date(cycle.opensAt).toLocaleString() : "No opening date"} –{" "}
                        {cycle.closesAt ? new Date(cycle.closesAt).toLocaleString() : "No closing date"}
                      </small>

                      {isEditing && editing && (
                        <form className="s5-action-drawer" onSubmit={saveEdit}>
                          <label htmlFor={`edit-title-${cycle.id}`}>CYCLE TITLE</label>
                          <input
                            id={`edit-title-${cycle.id}`}
                            required
                            minLength={4}
                            maxLength={120}
                            value={editing.title}
                            onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                          />
                          <label htmlFor={`edit-desc-${cycle.id}`}>DESCRIPTION</label>
                          <textarea
                            id={`edit-desc-${cycle.id}`}
                            rows={2}
                            maxLength={2000}
                            value={editing.description}
                            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                          />
                          <div className="form-two-col">
                            <div>
                              <label htmlFor={`edit-open-${cycle.id}`}>OPENS AT</label>
                              <input
                                id={`edit-open-${cycle.id}`}
                                type="datetime-local"
                                value={editing.opensAt}
                                onChange={(e) => setEditing({ ...editing, opensAt: e.target.value })}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-close-${cycle.id}`}>CLOSES AT</label>
                              <input
                                id={`edit-close-${cycle.id}`}
                                type="datetime-local"
                                value={editing.closesAt}
                                onChange={(e) => setEditing({ ...editing, closesAt: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="s6-command-actions">
                            <button className="submit-button" type="submit" disabled={busyId === cycle.id}>
                              {busyId === cycle.id ? "Saving…" : "Save schedule"}
                            </button>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => setEditing(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                    <div className="cycle-actions">
                      {cycle.status !== "ARCHIVED" && !isEditing && (
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busyId === cycle.id}
                          onClick={() =>
                            setEditing({
                              id: cycle.id,
                              title: cycle.title,
                              description: cycle.description ?? "",
                              opensAt: toLocalDateTimeInput(cycle.opensAt),
                              closesAt: toLocalDateTimeInput(cycle.closesAt),
                            })
                          }
                        >
                          Edit schedule
                        </button>
                      )}
                      {cycle.status === "DRAFT" && (
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busyId === cycle.id}
                          onClick={() => void changeStatus(cycle, "OPEN")}
                        >
                          Open cycle
                        </button>
                      )}
                      {cycle.status === "OPEN" && (
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busyId === cycle.id}
                          onClick={() => void changeStatus(cycle, "CLOSED")}
                        >
                          Close cycle
                        </button>
                      )}
                      {cycle.status !== "ARCHIVED" && cycle.status !== "OPEN" && (
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busyId === cycle.id}
                          onClick={() => void changeStatus(cycle, "ARCHIVED")}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </>
      )}

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
