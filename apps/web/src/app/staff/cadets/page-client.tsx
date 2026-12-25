"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { isLegacyCadetNumber } from "@pmc-ocs/shared";
import { Icon } from "../../../components/icon";
import { useSession } from "../../../components/session-context";
import { apiBlob, apiGet, apiPatch, apiPost, formatApiError } from "../../../lib/api";

type Batch = {
  id: string;
  code: string;
  name: string;
  startsAt?: string | null;
  endsAt?: string | null;
  _count: { cadets: number };
};

type Cadet = {
  id: string;
  cadetNumber: string;
  status: string;
  admittedAt?: string;
  user: { displayName: string; email?: string | null; robloxUsername: string | null };
  batch: { id: string; code: string; name: string } | null;
  application: { id?: string; trackingCode: string; program?: string; course?: string };
};

type Accepted = {
  id: string;
  trackingCode: string;
  course?: string;
  program?: string;
  applicant: { displayName: string };
};

type EnrollResponse = Cadet & {
  emailDeliveryStatus?: string | null;
  handoffCreated?: boolean;
  handoffReference?: string | null;
};

const STATUSES = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "DISMISSED"] as const;
const FILTER_STATUSES = ["ALL", "ACTIVE", "ON_LEAVE", "SUSPENDED", "GRADUATED", "DISMISSED"] as const;

async function acceptedApplications() {
  const all: Accepted[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await apiGet<{ data: Accepted[]; pagination: { hasNextPage: boolean } }>(
      `/applications?status=ACCEPTED&page=${page}&pageSize=50`,
    );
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

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [batchFilter, setBatchFilter] = useState<string>("ALL");

  const [batchForm, setBatchForm] = useState({ code: "", name: "", startsAt: "", endsAt: "" });
  const [enrollForm, setEnrollForm] = useState({ applicationId: "", batchId: "", createOtaaHandoff: true });
  const [pendingStatusChange, setPendingStatusChange] = useState<{ cadet: Cadet; nextStatus: string; notes: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (batchFilter !== "ALL") params.set("batchId", batchFilter);
    const qs = params.toString();

    const [cadetRows, batchRows, acceptedRows] = await Promise.all([
      apiGet<Cadet[]>(`/cadets${qs ? `?${qs}` : ""}`),
      apiGet<Batch[]>("/cadets/batches"),
      canEnroll ? acceptedApplications() : Promise.resolve([]),
    ]);
    setCadets(cadetRows);
    setBatches(batchRows);
    setAccepted(acceptedRows);
  }, [canEnroll, search, statusFilter, batchFilter]);

  useEffect(() => {
    load().catch((cause) => setError(formatApiError(cause, "Unable to load the cadet registry.")));
  }, [load]);

  async function run(action: () => Promise<string | void>, fallbackNotice: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const msg = await action();
      await load();
      setNotice(msg || fallbackNotice);
    } catch (cause) {
      setError(formatApiError(cause, "Action failed."));
    } finally {
      setBusy(false);
    }
  }

  function createBatch(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await apiPost("/cadets/batches", {
        code: batchForm.code,
        name: batchForm.name,
        ...(batchForm.startsAt ? { startsAt: new Date(batchForm.startsAt).toISOString() } : {}),
        ...(batchForm.endsAt ? { endsAt: new Date(batchForm.endsAt).toISOString() } : {}),
      });
      setBatchForm({ code: "", name: "", startsAt: "", endsAt: "" });
      return "Cadet batch created.";
    }, "Cadet batch created.");
  }

  function enroll(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const result = await apiPost<EnrollResponse>("/cadets/enroll", {
        applicationId: enrollForm.applicationId,
        ...(enrollForm.batchId ? { batchId: enrollForm.batchId } : {}),
        createOtaaHandoff: enrollForm.createOtaaHandoff,
      });
      setEnrollForm({ applicationId: "", batchId: "", createOtaaHandoff: true });
      const emailPart =
        result.emailDeliveryStatus === "SENT"
          ? "Confirmation email sent."
          : result.emailDeliveryStatus === "NO_RECIPIENT_EMAIL"
            ? "No email on applicant account (in-app notice sent)."
            : result.emailDeliveryStatus
              ? `Email status: ${result.emailDeliveryStatus}.`
              : "";
      const handoffPart = result.handoffReference ? `OTAA handoff ${result.handoffReference} ready.` : "";
      return `Cadet ${result.cadetNumber} registered. ${[emailPart, handoffPart].filter(Boolean).join(" ")}`.trim();
    }, "Cadet registered.");
  }

  async function confirmStatusChange() {
    if (!pendingStatusChange) return;
    const { cadet, nextStatus, notes } = pendingStatusChange;
    await run(async () => {
      await apiPatch(`/cadets/${cadet.id}/status`, {
        status: nextStatus,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setPendingStatusChange(null);
      return `${cadet.user.displayName} status updated to ${nextStatus.replaceAll("_", " ")}.`;
    }, "Cadet status updated.");
  }

  async function exportRoster(format: "pdf" | "excel") {
    setExporting(format);
    setError("");
    try {
      const blob = await apiBlob(`/cadets/export?format=${format}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pmc-ocs-cadet-roster.${format === "excel" ? "xls" : "pdf"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice(`Cadet roster exported (${format.toUpperCase()}).`);
    } catch (cause) {
      setError(formatApiError(cause, "Unable to export the cadet roster."));
    } finally {
      setExporting(null);
    }
  }

  const waiting = accepted.filter(
    (item) => !cadets?.some((cadet) => cadet.application.trackingCode === item.trackingCode),
  );
  const activeCount = cadets ? cadets.filter((c) => c.status === "ACTIVE").length : 0;

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> PERSONNEL AND ADMINISTRATIVE AFFAIRS
          </div>
          <h1>
            Cadet<br /><em>registration &amp; registry.</em>
          </h1>
          <p className="hero-description">
            Convert Command-approved applicants into official Officer Candidates, assign cadet batches, coordinate OTAA
            onboarding handoffs, and maintain live strength records.
          </p>
        </div>
        <div className="s6-filter-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={exporting !== null}
            onClick={() => void exportRoster("pdf")}
          >
            <Icon name="file" /> {exporting === "pdf" ? "Exporting PDF…" : "Export PDF"}
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={exporting !== null}
            onClick={() => void exportRoster("excel")}
          >
            <Icon name="layers" /> {exporting === "excel" ? "Exporting Excel…" : "Export Excel"}
          </button>
        </div>
      </section>

      <section className="s5-summary-strip" aria-label="Cadet registry strength summary">
        <div className="s5-summary-tile">
          <span>Registered Cadets</span>
          <strong>{cadets ? cadets.length : "—"}</strong>
        </div>
        <div className="s5-summary-tile">
          <span>Active Strength</span>
          <strong>{cadets ? activeCount : "—"}</strong>
        </div>
        <div className="s5-summary-tile">
          <span>Command-Approved Waiting</span>
          <strong>{canEnroll && cadets ? waiting.length : "—"}</strong>
        </div>
        <div className="s5-summary-tile">
          <span>Active Batches</span>
          <strong>{batches.length}</strong>
        </div>
      </section>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      {canEnroll && cadets && (
        <section className="personnel-panel">
          <div className="personnel-panel-head">
            <div>
              <span className="form-kicker">COMMAND-APPROVED CANDIDATES</span>
              <h2>Register a cadet</h2>
            </div>
            <span className="s5-badge is-pending">{waiting.length} awaiting registration</span>
          </div>
          {waiting.length === 0 ? (
            <p className="form-subtitle">
              No Command-approved applicant is waiting for cadet registration. Final acceptance must be issued on the
              School Command Admissions Desk first.
            </p>
          ) : (
            <form className="bento-form" onSubmit={enroll}>
              <div className="s6-filter-grid">
                <div>
                  <label htmlFor="applicant">ACCEPTED APPLICANT</label>
                  <select
                    id="applicant"
                    required
                    value={enrollForm.applicationId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, applicationId: e.target.value })}
                  >
                    <option value="">Select a Command-approved applicant</option>
                    {waiting.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.applicant.displayName} · {item.trackingCode}
                        {item.course ? ` (${item.course})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="batch">CADET BATCH (OPTIONAL)</label>
                  <select
                    id="batch"
                    value={enrollForm.batchId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, batchId: e.target.value })}
                  >
                    <option value="">Assign batch later</option>
                    {batches.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.code} · {item.name} ({item._count.cadets})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="s6-check-row">
                <input
                  type="checkbox"
                  checked={enrollForm.createOtaaHandoff}
                  onChange={(e) => setEnrollForm({ ...enrollForm, createOtaaHandoff: e.target.checked })}
                />
                <span>
                  <strong>Create OPAA → OTAA onboarding handoff automatically</strong>
                  <small>Notifies OTAA to begin academic enrollment and COR issuance once registered.</small>
                </span>
              </label>
              <div>
                <button className="submit-button" type="submit" disabled={busy}>
                  {busy ? "Registering…" : "Register as Officer Candidate"} <Icon name="arrow" />
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {canManage && (
        <section className="personnel-panel">
          <div className="personnel-panel-head">
            <div>
              <span className="form-kicker">BATCH ADMINISTRATION</span>
              <h2>Create a cadet batch</h2>
            </div>
          </div>
          <form className="bento-form" onSubmit={createBatch}>
            <div className="s6-filter-grid">
              <div>
                <label htmlFor="code">BATCH CODE</label>
                <input
                  id="code"
                  required
                  minLength={2}
                  maxLength={40}
                  placeholder="e.g. OCS-2026-B"
                  value={batchForm.code}
                  onChange={(e) => setBatchForm({ ...batchForm, code: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="name">BATCH NAME</label>
                <input
                  id="name"
                  required
                  minLength={3}
                  maxLength={120}
                  placeholder="e.g. Class 2026 Bravo"
                  value={batchForm.name}
                  onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="batch-start">STARTS AT (OPTIONAL)</label>
                <input
                  id="batch-start"
                  type="date"
                  value={batchForm.startsAt}
                  onChange={(e) => setBatchForm({ ...batchForm, startsAt: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="batch-end">ENDS AT (OPTIONAL)</label>
                <input
                  id="batch-end"
                  type="date"
                  value={batchForm.endsAt}
                  onChange={(e) => setBatchForm({ ...batchForm, endsAt: e.target.value })}
                />
              </div>
            </div>
            <div>
              <button className="submit-button" type="submit" disabled={busy}>
                Create batch <Icon name="arrow" />
              </button>
            </div>
          </form>
          {batches.length > 0 && (
            <div className="bento-tag-cloud">
              {batches.map((item) => (
                <span key={item.id} className="s5-perm-chip">
                  {item.code} · {item.name} ({item._count.cadets})
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="personnel-panel">
        <div className="personnel-panel-head">
          <div>
            <span className="form-kicker">REGISTERED CADETS</span>
            <h2>{cadets ? `${cadets.length} on record` : "Loading roster…"}</h2>
          </div>
        </div>

        <div className="s5-toolbar" role="search" aria-label="Filter registered cadets">
          <input
            type="search"
            aria-label="Search cadets by name, Cadet ID, Roblox username, or tracking code"
            placeholder="Search name, Cadet ID (YY-00000), Roblox, ref…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Filter cadets by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {FILTER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === "ALL" ? "All statuses" : st.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter cadets by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
          >
            <option value="ALL">All batches</option>
            <option value="UNASSIGNED">Unassigned batch</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setSearch("");
              setStatusFilter("ALL");
              setBatchFilter("ALL");
            }}
          >
            Reset filters
          </button>
        </div>

        {pendingStatusChange && (
          <div className="s6-confirm-inline" role="region" aria-label="Confirm cadet status change">
            <div>
              <strong>
                Confirm status change for {pendingStatusChange.cadet.user.displayName} (
                {pendingStatusChange.cadet.cadetNumber})
              </strong>
              <p>
                Transition from <em>{pendingStatusChange.cadet.status.replaceAll("_", " ")}</em> to{" "}
                <em>{pendingStatusChange.nextStatus.replaceAll("_", " ")}</em>.
              </p>
            </div>
            <input
              type="text"
              aria-label="Status change remarks"
              placeholder="Optional administrative remarks for audit log…"
              value={pendingStatusChange.notes}
              onChange={(e) =>
                setPendingStatusChange({ ...pendingStatusChange, notes: e.target.value })
              }
            />
            <div className="s6-command-actions">
              <button
                type="button"
                className="submit-button"
                disabled={busy}
                onClick={() => void confirmStatusChange()}
              >
                {busy ? "Saving…" : "Confirm status update"}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setPendingStatusChange(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!cadets ? (
          error ? null : <p className="form-subtitle">Loading cadet registry…</p>
        ) : cadets.length === 0 ? (
          <p className="form-subtitle">No cadets match the selected filters.</p>
        ) : (
          <div className="personnel-table-wrap">
            <table className="personnel-table">
              <thead>
                <tr>
                  <th>CADET</th>
                  <th>CADET ID</th>
                  <th>TRACK &amp; REF</th>
                  <th>BATCH</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {cadets.map((cadet) => (
                  <tr key={cadet.id}>
                    <td>
                      <strong>{cadet.user.displayName}</strong>
                      <small>{cadet.user.robloxUsername ? `@${cadet.user.robloxUsername}` : "No Roblox handle"}</small>
                    </td>
                    <td>
                      <strong>{cadet.cadetNumber}</strong>
                      {isLegacyCadetNumber(cadet.cadetNumber) && <small>Legacy ID (preserved)</small>}
                    </td>
                    <td>
                      <span>{cadet.application.trackingCode}</span>
                      {cadet.application.course && <small>{cadet.application.course}</small>}
                    </td>
                    <td>
                      {canManage && cadet.status !== "GRADUATED" ? (
                        <select
                          aria-label={`Batch for ${cadet.user.displayName}`}
                          value={cadet.batch?.id ?? ""}
                          disabled={busy}
                          onChange={(e) => {
                            const nextBatchId = e.target.value || null;
                            void run(
                              () => apiPatch(`/cadets/${cadet.id}/batch`, { batchId: nextBatchId }),
                              `Batch assignment updated for ${cadet.user.displayName}.`,
                            );
                          }}
                        >
                          <option value="">Unassigned</option>
                          {batches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.code} · {b.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{cadet.batch?.name ?? "Unassigned"}</span>
                      )}
                    </td>
                    <td>
                      {canManage && cadet.status !== "GRADUATED" ? (
                        <select
                          aria-label={`Status of ${cadet.user.displayName}`}
                          value={cadet.status}
                          disabled={busy}
                          onChange={(e) => {
                            const nextStatus = e.target.value;
                            if (nextStatus !== cadet.status) {
                              setPendingStatusChange({ cadet, nextStatus, notes: "" });
                            }
                          }}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="status-pill">{cadet.status.replaceAll("_", " ")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
