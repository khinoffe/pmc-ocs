"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  APPOINTMENT_STATUSES,
  INSTITUTIONAL_OFFICE_LABELS,
  OFFICIAL_POSITIONS,
  PERSONNEL_LIFECYCLE_STATUSES,
  SENSITIVE_PERSONNEL_STATUSES,
  canApproveAppointment,
  type PersonnelLifecycleStatus,
  type PersonnelStatusChangeEntry,
  type StaffAppointmentRecord,
} from "@pmc-ocs/shared";
import { Icon } from "../../../components/icon";
import { useSession } from "../../../components/session-context";
import { apiGet, apiPatch, apiPost, formatApiError } from "../../../lib/api";

type Rank = { id: string; code: string; name: string; level: number };
type Unit = { id: string; code: string; name: string; isActive?: boolean };
type Position = {
  id: string;
  code: string;
  title: string;
  officialTitle: string | null;
  classification: string | null;
  officeCode: string | null;
};
type Account = { id: string; displayName: string; robloxUsername: string | null; email?: string | null };

type DirectoryPerson = {
  id: string;
  personnelNumber: string;
  status: string;
  lifecycleStatus: PersonnelLifecycleStatus;
  joinedAt: string;
  officialPositionTitle: string | null;
  officeCode: string | null;
  officeName: string | null;
  appointmentStatus: string;
  appointedAt: string | null;
  approvedAt: string | null;
  activatedAt: string | null;
  appointmentCount: number;
  user: {
    id: string;
    email?: string | null;
    displayName: string;
    robloxUsername: string | null;
    robloxUserId: string | null;
    status: string;
    emailVerifiedAt?: string | null;
    lastLoginAt?: string | null;
  };
  rank: Rank;
  position: Position | null;
  organizationUnit: Unit | null;
};

type DirectoryEnvelope = {
  items: DirectoryPerson[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: {
    total: number;
    active: number;
    onLeave: number;
    suspended: number;
    inactiveOrSeparated: number;
  };
};

type FullPersonnelProfile = {
  id: string;
  personnelNumber: string;
  dbStatus: string;
  lifecycleStatus: PersonnelLifecycleStatus;
  joinedAt: string;
  createdAt: string;
  notes: string | null;
  user: {
    id: string;
    email: string | null;
    displayName: string;
    robloxUsername: string | null;
    robloxUserId: string | null;
    status: string;
    emailVerifiedAt: string | null;
    lastLoginAt: string | null;
  };
  rank: Rank;
  position: Position | null;
  officialPositionTitle: string | null;
  officeCode: string | null;
  officeName: string | null;
  dates: {
    appointedAt: string | null;
    approvedAt: string | null;
    activatedAt: string | null;
    lastLoginAt: string | null;
  };
  roles: { key: string; name: string }[];
  dashboards: string[];
  permissions: {
    effective: string[];
    grantedOverrides: string[];
    deniedOverrides: string[];
    notes: string | null;
  };
  appointmentHistory: StaffAppointmentRecord[];
  statusHistory: PersonnelStatusChangeEntry[];
  auditHistory: {
    id: string;
    action: string;
    targetType: string;
    createdAt: string;
    actor: string;
  }[];
};

const pretty = (label: string) =>
  label
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

function lifecycleBadgeClass(status: string): string {
  if (status === "ACTIVE") return "s5-badge is-active";
  if (status === "ON_LEAVE") return "s5-badge is-leave";
  if (status === "INACTIVE") return "s5-badge is-pending";
  return "s5-badge is-danger";
}

export default function PersonnelPage() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const canManage = Boolean(signedIn?.permissions.includes("personnel.manage"));
  const canRevoke = useMemo(() => {
    if (!signedIn) return false;
    return canApproveAppointment({
      userId: signedIn.userId,
      status: "ACTIVE",
      roles: signedIn.roles,
      rolePermissions: signedIn.permissions,
      positionCode: signedIn.position?.code ?? null,
      officeCode: signedIn.officeCode ?? null,
      oicDelegation: signedIn.oicDelegation ?? null,
    });
  }, [signedIn]);

  // Directory filters, sort, pagination
  const [query, setQuery] = useState("");
  const [officeFilter, setOfficeFilter] = useState("ALL");
  const [positionFilter, setPositionFilter] = useState("ALL");
  const [apptStatusFilter, setApptStatusFilter] = useState("ALL");
  const [lifecycleFilter, setLifecycleFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"createdAt" | "name" | "personnelNumber" | "office" | "status" | "lastLogin">("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [directory, setDirectory] = useState<DirectoryEnvelope | null>(null);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Selected Personnel Profile & Lifecycle Status form
  const [profile, setProfile] = useState<FullPersonnelProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileTab, setProfileTab] = useState<"overview" | "appointments" | "permissions" | "audit">("overview");
  const [nextLifecycle, setNextLifecycle] = useState<PersonnelLifecycleStatus>("ACTIVE");
  const [lifecycleReason, setLifecycleReason] = useState("");

  // Register personnel form
  const [form, setForm] = useState({ userId: "", personnelNumber: "", rankId: "", positionId: "", organizationUnitId: "" });
  const [accountQuery, setAccountQuery] = useState("");
  const [accounts, setAccounts] = useState<Account[] | null>(null);

  const loadDirectory = useCallback(async () => {
    setError("");
    const params = new URLSearchParams({
      envelope: "1",
      page: String(page),
      pageSize: "15",
      sortBy,
      sortDir,
    });
    if (query.trim()) params.set("q", query.trim());
    if (officeFilter !== "ALL") params.set("office", officeFilter);
    if (positionFilter !== "ALL") params.set("position", positionFilter);
    if (apptStatusFilter !== "ALL") params.set("appointmentStatus", apptStatusFilter);
    if (lifecycleFilter !== "ALL") params.set("personnelStatus", lifecycleFilter);

    try {
      const [dir, r, u, pos] = await Promise.all([
        apiGet<DirectoryEnvelope>(`/personnel?${params.toString()}`),
        apiGet<Rank[]>("/organization/ranks"),
        apiGet<Unit[]>("/organization/units"),
        apiGet<Position[]>("/organization/positions"),
      ]);
      setDirectory(dir);
      setRanks(r);
      setUnits(u.filter((unit) => unit.isActive !== false));
      setPositions(pos);
      setForm((current) => ({ ...current, rankId: current.rankId || r[0]?.id || "" }));
    } catch (e) {
      setError(formatApiError(e, "Unable to load personnel directory."));
    } finally {
      setReady(true);
    }
  }, [page, sortBy, sortDir, query, officeFilter, positionFilter, apptStatusFilter, lifecycleFilter]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  async function inspectProfile(id: string) {
    setProfileLoading(true);
    setError("");
    try {
      const full = await apiGet<FullPersonnelProfile>(`/personnel/${encodeURIComponent(id)}`);
      setProfile(full);
      setNextLifecycle(full.lifecycleStatus);
      setLifecycleReason("");
      setProfileTab("overview");
    } catch (e) {
      setError(formatApiError(e, "Unable to load personnel profile."));
    } finally {
      setProfileLoading(false);
    }
  }

  async function submitLifecycleChange(event: FormEvent) {
    event.preventDefault();
    if (!profile || busy) return;
    const isSensitive =
      profile.lifecycleStatus !== nextLifecycle &&
      SENSITIVE_PERSONNEL_STATUSES.includes(nextLifecycle);
    if (isSensitive && lifecycleReason.trim().length < 8) {
      setError(`A documented reason (minimum 8 characters) is required when changing status to ${pretty(nextLifecycle)}.`);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/personnel/${encodeURIComponent(profile.id)}/lifecycle`, {
        lifecycleStatus: nextLifecycle,
        reason: lifecycleReason.trim() || undefined,
      });
      setNotice(
        `Personnel status for ${profile.user.displayName} updated to ${pretty(nextLifecycle)}. Institutional records were preserved without deletion.`,
      );
      setLifecycleReason("");
      await Promise.all([loadDirectory(), inspectProfile(profile.id)]);
    } catch (e) {
      setError(formatApiError(e, "Unable to update personnel lifecycle status."));
    } finally {
      setBusy(false);
    }
  }

  async function updateField(
    person: DirectoryPerson,
    field: "rankId" | "positionId" | "organizationUnitId",
    value: string,
  ) {
    setError("");
    setNotice("");
    try {
      await apiPatch(`/personnel/${encodeURIComponent(person.id)}`, { [field]: value || null });
      await loadDirectory();
      setNotice(`${person.personnelNumber} updated.`);
    } catch (e) {
      setError(formatApiError(e, "Unable to update personnel record."));
    }
  }

  async function addPerson(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiPost("/personnel", {
        ...form,
        positionId: form.positionId || undefined,
        organizationUnitId: form.organizationUnitId || undefined,
      });
      setForm((v) => ({ ...v, userId: "", personnelNumber: "" }));
      await loadDirectory();
      setNotice("Personnel record registered.");
    } catch (e) {
      setError(formatApiError(e, "Unable to create personnel record."));
    } finally {
      setBusy(false);
    }
  }

  async function findAccounts() {
    setError("");
    try {
      const found = await apiGet<Account[]>(`/personnel/accounts?q=${encodeURIComponent(accountQuery.trim())}`);
      setAccounts(found);
      setForm((v) => ({ ...v, userId: found[0]?.id ?? "" }));
    } catch (e) {
      setError(formatApiError(e, "Unable to search accounts."));
    }
  }

  const people = directory?.items ?? [];
  const summary = directory?.summary;
  const requiresReason =
    profile !== null &&
    profile.lifecycleStatus !== nextLifecycle &&
    SENSITIVE_PERSONNEL_STATUSES.includes(nextLifecycle);

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> STAGE 5 · PERSONNEL LIFECYCLE & DIRECTORY
          </div>
          <h1>
            Personnel
            <br />
            <em>directory.</em>
          </h1>
          <p className="hero-description">
            Search, inspect, and govern institutional staff & faculty records, official positions, appointment history,
            individual permissions, and lifecycle statuses without deleting historical records.
          </p>
        </div>
        <div className="queue-count">
          <span>TOTAL PERSONNEL</span>
          <strong>{(summary?.total ?? people.length).toString().padStart(2, "0")}</strong>
          <small>{summary ? `${summary.active} Active · ${summary.suspended} Suspended` : "Institutional roster"}</small>
        </div>
      </section>

      {summary && (
        <section className="s5-summary-strip" aria-label="Personnel lifecycle summary">
          <div className="s5-summary-tile">
            <span>Active Staff</span>
            <strong>{summary.active}</strong>
          </div>
          <div className="s5-summary-tile">
            <span>On Leave</span>
            <strong>{summary.onLeave}</strong>
          </div>
          <div className="s5-summary-tile">
            <span>Suspended</span>
            <strong>{summary.suspended}</strong>
          </div>
          <div className="s5-summary-tile">
            <span>Inactive / Separated</span>
            <strong>{summary.inactiveOrSeparated}</strong>
          </div>
        </section>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="form-success" role="status">
          {notice}
        </p>
      )}

      <section className="personnel-panel">
        <div className="personnel-panel-head">
          <div>
            <span className="form-kicker">MASTER DIRECTORY</span>
            <h2>Staff & Faculty Records</h2>
          </div>
          <span className="bento-section-count">
            {!ready
              ? "Loading…"
              : directory
                ? `${directory.total} matching record${directory.total === 1 ? "" : "s"}`
                : "0 matching records"}
          </span>
        </div>

        <div className="s5-toolbar" role="search" aria-label="Filter and sort personnel directory">
          <input
            aria-label="Search personnel"
            placeholder="Search name, Gmail, personnel #, or position…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter by office"
            value={officeFilter}
            onChange={(e) => {
              setOfficeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All offices</option>
            <option value="COMMAND">School Command</option>
            <option value="OPAA">OPAA</option>
            <option value="OTAA">OTAA</option>
            <option value="ODPA">ODPA</option>
          </select>
          <select
            aria-label="Filter by official position"
            value={positionFilter}
            onChange={(e) => {
              setPositionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All 22 official positions</option>
            {OFFICIAL_POSITIONS.map((p) => (
              <option key={p.code} value={p.code}>
                [{p.officeCode}] {p.officialTitle}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by personnel lifecycle status"
            value={lifecycleFilter}
            onChange={(e) => {
              setLifecycleFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All 7 lifecycle statuses</option>
            {PERSONNEL_LIFECYCLE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {pretty(st)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by appointment status"
            value={apptStatusFilter}
            onChange={(e) => {
              setApptStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All appointment statuses</option>
            {APPOINTMENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {pretty(st)}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort personnel directory"
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(":") as [typeof sortBy, typeof sortDir];
              setSortBy(field);
              setSortDir(dir);
            }}
          >
            <option value="createdAt:desc">Sort: Newest first</option>
            <option value="name:asc">Sort: Name (A–Z)</option>
            <option value="name:desc">Sort: Name (Z–A)</option>
            <option value="office:asc">Sort: Office</option>
            <option value="status:asc">Sort: Lifecycle status</option>
            <option value="lastLogin:desc">Sort: Recent activity</option>
          </select>
        </div>

        {!ready ? (
          <p className="form-subtitle">Loading directory…</p>
        ) : people.length === 0 ? (
          <p className="form-subtitle">No personnel records match the current filters.</p>
        ) : (
          <div className="personnel-table-wrap">
            <table className="personnel-table">
              <thead>
                <tr>
                  <th>PERSONNEL & VERIFIED EMAIL</th>
                  <th>RANK</th>
                  <th>OFFICIAL POSITION & OFFICE</th>
                  <th>LIFECYCLE STATUS</th>
                  <th>PROFILE</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.user.displayName}</strong>
                      <small>
                        {p.personnelNumber} · {p.user.email ?? "No email"}
                        {p.user.emailVerifiedAt ? " (Verified)" : ""}
                      </small>
                      {p.user.lastLoginAt && (
                        <small>Last login: {new Date(p.user.lastLoginAt).toLocaleDateString()}</small>
                      )}
                    </td>
                    <td>
                      {canManage ? (
                        <select
                          aria-label={`Rank of ${p.user.displayName}`}
                          value={p.rank.id}
                          onChange={(e) => void updateField(p, "rankId", e.target.value)}
                        >
                          {ranks.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        p.rank.name
                      )}
                    </td>
                    <td>
                      <strong>{p.officialPositionTitle ?? p.position?.title ?? "Unassigned"}</strong>
                      <small>{p.officeName ?? p.organizationUnit?.name ?? "Unassigned Office"}</small>
                      {canManage && (
                        <div style={{ display: "grid", gap: 4, marginTop: 4 }}>
                          <select
                            aria-label={`Position of ${p.user.displayName}`}
                            value={p.position?.id ?? ""}
                            onChange={(e) => void updateField(p, "positionId", e.target.value)}
                          >
                            <option value="">No position</option>
                            {positions.map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.officialTitle ?? x.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={lifecycleBadgeClass(p.lifecycleStatus)}>
                        {pretty(p.lifecycleStatus)}
                      </span>
                      <small style={{ display: "block", marginTop: 4 }}>
                        Appt: {pretty(p.appointmentStatus)}
                      </small>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void inspectProfile(p.id)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {directory && directory.totalPages > 1 && (
          <div className="s5-pagination">
            <span>
              Page {directory.page} of {directory.totalPages} ({directory.total} total)
            </span>
            <div className="bento-record-actions">
              <button
                type="button"
                className="bento-mini-btn"
                disabled={directory.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="bento-mini-btn"
                disabled={directory.page >= directory.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {(profileLoading || profile) && (
        <section className="s5-detail-panel" aria-label="Personnel profile and lifecycle controls">
          {profileLoading || !profile ? (
            <p className="form-subtitle">Loading full personnel profile…</p>
          ) : (
            <>
              <div className="bento-panel-head">
                <div>
                  <span className="form-kicker">PERSONNEL PROFILE · {profile.personnelNumber}</span>
                  <h2>{profile.user.displayName}</h2>
                </div>
                <div className="bento-record-actions">
                  <span className={lifecycleBadgeClass(profile.lifecycleStatus)}>
                    {pretty(profile.lifecycleStatus)}
                  </span>
                  <button type="button" className="bento-mini-btn" onClick={() => setProfile(null)}>
                    Close profile
                  </button>
                </div>
              </div>

              <div className="s5-meta-grid">
                <div className="s5-meta-item">
                  <span>Verified Gmail</span>
                  <strong>
                    {profile.user.email ?? "None"}
                    {profile.user.emailVerifiedAt ? " · Verified" : " · Unverified"}
                  </strong>
                </div>
                <div className="s5-meta-item">
                  <span>Account Status</span>
                  <strong>{pretty(profile.user.status)}</strong>
                </div>
                <div className="s5-meta-item">
                  <span>Official Position</span>
                  <strong>{profile.officialPositionTitle ?? profile.position?.title ?? "Unassigned"}</strong>
                </div>
                <div className="s5-meta-item">
                  <span>Office Assignment</span>
                  <strong>
                    {profile.officeCode && profile.officeCode in INSTITUTIONAL_OFFICE_LABELS
                      ? INSTITUTIONAL_OFFICE_LABELS[profile.officeCode as keyof typeof INSTITUTIONAL_OFFICE_LABELS]
                      : profile.officeName ?? "Unassigned"}
                  </strong>
                </div>
                <div className="s5-meta-item">
                  <span>Appointed / Approved</span>
                  <strong>
                    {profile.dates.appointedAt ? new Date(profile.dates.appointedAt).toLocaleDateString() : "—"}
                    {" / "}
                    {profile.dates.approvedAt ? new Date(profile.dates.approvedAt).toLocaleDateString() : "—"}
                  </strong>
                </div>
                <div className="s5-meta-item">
                  <span>Activated / Last Login</span>
                  <strong>
                    {profile.dates.activatedAt ? new Date(profile.dates.activatedAt).toLocaleDateString() : "—"}
                    {" / "}
                    {profile.dates.lastLoginAt ? new Date(profile.dates.lastLoginAt).toLocaleDateString() : "Never"}
                  </strong>
                </div>
              </div>

              <div className="bento-record-actions" role="tablist" aria-label="Personnel profile sections">
                {(["overview", "appointments", "permissions", "audit"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={profileTab === t}
                    className={`bento-mini-btn${profileTab === t ? " is-approve" : ""}`}
                    onClick={() => setProfileTab(t)}
                  >
                    {t === "overview" && "Lifecycle Status"}
                    {t === "appointments" && `Appointments (${profile.appointmentHistory.length})`}
                    {t === "permissions" && `Permissions (${profile.permissions.effective.length})`}
                    {t === "audit" && `Audit History (${profile.auditHistory.length})`}
                  </button>
                ))}
              </div>

              {profileTab === "overview" && (
                <>
                  {canManage && (
                    <form className="s5-action-drawer" onSubmit={submitLifecycleChange}>
                      <strong>Personnel Lifecycle Status Management (Records Are Never Deleted)</strong>
                      <p className="bento-empty-note">
                        Any non-ACTIVE status immediately suspends restricted institutional permissions. Suspended, Revoked,
                        Resigned, or Retired statuses also terminate active login sessions immediately.
                      </p>
                      <div className="bento-form-row">
                        <div>
                          <label htmlFor="lifecycle-select">TARGET LIFECYCLE STATUS</label>
                          <select
                            id="lifecycle-select"
                            value={nextLifecycle}
                            onChange={(e) => setNextLifecycle(e.target.value as PersonnelLifecycleStatus)}
                          >
                            {PERSONNEL_LIFECYCLE_STATUSES.map((st) => (
                              <option key={st} value={st} disabled={st === "REVOKED" && !canRevoke}>
                                {pretty(st)}
                                {st === "REVOKED" && !canRevoke ? " (Commandant/OIC only)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="lifecycle-reason">
                            {requiresReason ? "DOCUMENTED REASON (REQUIRED · MIN 8 CHARS)" : "REASON / REMARKS (OPTIONAL)"}
                          </label>
                          <input
                            id="lifecycle-reason"
                            value={lifecycleReason}
                            onChange={(e) => setLifecycleReason(e.target.value)}
                            required={requiresReason}
                            minLength={requiresReason ? 8 : 0}
                            placeholder="Document the official basis for this lifecycle status transition…"
                          />
                        </div>
                      </div>
                      <div className="bento-record-actions">
                        <button type="submit" className="bento-mini-btn is-approve" disabled={busy}>
                          {busy ? "Applying…" : "Update personnel status"}
                        </button>
                      </div>
                    </form>
                  )}

                  <div>
                    <span className="form-kicker">STATUS CHANGE HISTORY</span>
                    {profile.statusHistory.length === 0 ? (
                      <p className="bento-empty-note" style={{ marginTop: 6 }}>
                        No lifecycle transitions recorded yet.
                      </p>
                    ) : (
                      <ol className="s5-timeline" style={{ marginTop: 10 }}>
                        {profile.statusHistory.map((item) => (
                          <li key={item.id}>
                            <strong>
                              {pretty(item.previousStatus)} → {pretty(item.newStatus)}
                            </strong>
                            <small>
                              {item.initiatedByName} · {new Date(item.timestamp).toLocaleString()}
                            </small>
                            <p>{item.reason}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </>
              )}

              {profileTab === "appointments" && (
                <div>
                  <span className="form-kicker">APPOINTMENT HISTORY</span>
                  {profile.appointmentHistory.length === 0 ? (
                    <p className="bento-empty-note" style={{ marginTop: 6 }}>
                      No Stage 5 appointment records linked to this personnel profile yet.
                    </p>
                  ) : (
                    <div className="bento-list-stack" style={{ marginTop: 8 }}>
                      {profile.appointmentHistory.map((appt) => (
                        <div key={appt.id} className="bento-record-row">
                          <div>
                            <strong>
                              {pretty(appt.appointmentClassification)} · {appt.proposedPositionCode.replaceAll("_", " ")}
                            </strong>
                            <small>
                              Office: {appt.proposedOfficeCode} · Initiated by {appt.initiatedByName} ·{" "}
                              {new Date(appt.createdAt).toLocaleDateString()}
                            </small>
                            <p>{appt.justification}</p>
                          </div>
                          <span className="s5-badge is-pending">{pretty(appt.status)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {profileTab === "permissions" && (
                <div style={{ display: "grid", gap: 12 }}>
                  <div>
                    <span className="form-kicker">EFFECTIVE PERMISSIONS ({profile.permissions.effective.length})</span>
                    <div className="bento-tag-cloud" style={{ marginTop: 6 }}>
                      {profile.permissions.effective.length === 0 ? (
                        <p className="bento-empty-note">No active institutional permissions (restricted status).</p>
                      ) : (
                        profile.permissions.effective.map((perm) => (
                          <span key={perm} className="s5-perm-chip">
                            {perm}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  {profile.permissions.deniedOverrides.length > 0 && (
                    <div>
                      <span className="form-kicker">
                        EXPLICITLY REVOKED / DENIED PERMISSIONS ({profile.permissions.deniedOverrides.length})
                      </span>
                      <div className="bento-tag-cloud" style={{ marginTop: 6 }}>
                        {profile.permissions.deniedOverrides.map((perm) => (
                          <span key={perm} className="s5-perm-chip is-denied">
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {profileTab === "audit" && (
                <div>
                  <span className="form-kicker">AUDIT TRAIL</span>
                  {profile.auditHistory.length === 0 ? (
                    <p className="bento-empty-note" style={{ marginTop: 6 }}>
                      No audit events recorded for this account.
                    </p>
                  ) : (
                    <ol className="s5-timeline" style={{ marginTop: 10 }}>
                      {profile.auditHistory.map((ev) => (
                        <li key={ev.id}>
                          <strong>{pretty(ev.action)}</strong>
                          <small>
                            {ev.actor} · {ev.targetType} · {new Date(ev.createdAt).toLocaleString()}
                          </small>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {canManage && (
        <section className="personnel-create">
          <div>
            <span className="form-kicker">ADMINISTRATIVE REGISTRATION</span>
            <h2>Register existing staff account</h2>
            <p className="form-subtitle">
              New staff should enter via Direct Staff Appointment in School Command. Use this form only to bind an
              existing unregistered staff account to a personnel record.
            </p>
          </div>
          <form onSubmit={addPerson}>
            <label>
              FIND ACCOUNT
              <input
                value={accountQuery}
                onChange={(e) => setAccountQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void findAccounts();
                  }
                }}
                placeholder="Name, Roblox username, or email"
              />
            </label>
            <button
              type="button"
              className="secondary-button"
              disabled={accountQuery.trim().length < 2}
              onClick={() => void findAccounts()}
            >
              Search accounts
            </button>
            {accounts && (
              <label>
                ACCOUNT
                <select required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
                  {accounts.length === 0 && <option value="">No unregistered staff account matches</option>}
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName}
                      {a.robloxUsername ? ` (@${a.robloxUsername})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              PERSONNEL NUMBER
              <input
                required
                minLength={2}
                maxLength={32}
                value={form.personnelNumber}
                onChange={(e) => setForm({ ...form, personnelNumber: e.target.value })}
                placeholder="e.g. OCS-STF-2026-001"
              />
            </label>
            <label>
              RANK
              <select required value={form.rankId} onChange={(e) => setForm({ ...form, rankId: e.target.value })}>
                <option value="">Select rank</option>
                {ranks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              ORGANIZATIONAL UNIT
              <select
                value={form.organizationUnitId}
                onChange={(e) => setForm({ ...form, organizationUnitId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              POSITION
              <select value={form.positionId} onChange={(e) => setForm({ ...form, positionId: e.target.value })}>
                <option value="">No position</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.officialTitle ?? p.title}
                  </option>
                ))}
              </select>
            </label>
            <button className="submit-button" disabled={busy || !ranks.length || !form.userId}>
              {busy ? "Saving…" : "Create personnel record"} <Icon name="arrow" />
            </button>
          </form>
        </section>
      )}

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>INSTITUTIONAL PERSONNEL ADMINISTRATION</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
