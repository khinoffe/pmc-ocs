"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bento, bentoSpanClass, moduleBentoSpan } from "../../components/bento";
import { STAFF_TILES } from "../../lib/dashboard-tiles";
import { canOpen, OFFICES, officesFor } from "../../lib/offices";
import { useSession } from "../../components/session-context";
import { StaffInvite } from "../../components/staff-invite";
import { Icon } from "../../components/icon";
import { STAFF_LINKS } from "../../components/portal-nav";
import { SlidingPill, type SlidingPillOption } from "../../components/sliding-pill";
import { apiGet } from "../../lib/api";

const DESCRIPTIONS: Record<string, string> = {
  "/staff/search": "Find people, applications, and records you may read.",
  "/staff/command": "School-wide counts and matters waiting on command.",
  "/staff/handoffs": "Send, receive, and track work between offices.",
  "/staff/email": "Invitations, sending history, and failed messages.",
  "/staff/departments": "The three OCS offices and their leadership.",
  "/staff/personnel": "Personnel records, ranks, units, and appointments.",
  "/staff/announcements": "Write public notices and schedule their publication.",
  "/staff/recruitment": "Open, schedule, and close recruitment cycles.",
  "/staff/applications": "Review candidate submissions and record decisions.",
  "/staff/screening": "Criteria, scores, interviews, and examinations.",
  "/staff/academics": "Degree programs, training phases, and subjects.",
  "/staff/grading": "Create assessments and record grades.",
  "/staff/cadets": "Cadet batches, enrollment, and status.",
  "/staff/degree-applications": "Review admissions and enroll approved candidates.",
  "/staff/cor": "Generate, reissue, and revoke Certificates of Registration.",
  "/staff/degree-transcripts": "Academic records by cadet enrollment.",
  "/staff/attendance": "Sessions, attendance, and performance records.",
  "/staff/discipline": "Incident reports, hearings, and decisions.",
  "/staff/logistics": "Inventory items and stock movements.",
  "/staff/graduation": "Clearances, graduation, and commissioning.",
  "/staff/alumni": "Alumni registry and commissioning history.",
};

const groups = STAFF_LINKS.map((group) => ({ ...group, links: group.links.filter((link) => link.href !== "/staff") }));

const GROUP_SHORT_LABELS: Record<string, string> = {
  Command: "Command",
  [OFFICES.OPAA]: "OPAA",
  [OFFICES.OTAA]: "OTAA",
  [OFFICES.ODPA]: "ODPA",
};

type PersonnelSummary = {
  record?: {
    rank?: { name?: string | null } | null;
    position?: { officialTitle?: string | null; title?: string | null } | null;
    organizationUnit?: { name?: string | null } | null;
  } | null;
};

export default function StaffDashboardPage() {
  const session = useSession();
  const [identity, setIdentity] = useState("");
  const [activeGroup, setActiveGroup] = useState<string>("all");

  useEffect(() => {
    // Shows the signed-in person's own rank and title. Accounts without a personnel record show nothing.
    apiGet<PersonnelSummary>("/personnel/me")
      .then((data) => {
        const record = data?.record;
        if (record) {
          setIdentity([record.rank?.name, record.position?.officialTitle ?? record.position?.title, record.organizationUnit?.name].filter(Boolean).join(" · "));
        }
      })
      .catch(() => undefined);
  }, []);

  const permissions = session?.state === "signed-in" ? session.permissions : [];
  const offices = officesFor(permissions);
  const [only] = offices;
  const title = offices.length === 1 && only ? OFFICES[only] : "Institutional operations";
  const visible = groups
    .map((group) => ({ ...group, links: group.links.filter((link) => canOpen(link.href, permissions)) }))
    .filter((group) => group.links.length > 0);
  const totalModules = visible.reduce((sum, group) => sum + group.links.length, 0);
  const groupOptions = useMemo<SlidingPillOption<string>[]>(
    () => [
      { value: "all", label: "All workspaces", count: totalModules },
      ...visible.map((group) => ({
        value: group.group,
        label: GROUP_SHORT_LABELS[group.group] ?? group.group,
        count: group.links.length,
      })),
    ],
    [visible, totalModules],
  );
  const currentGroup = groupOptions.some((opt) => opt.value === activeGroup) ? activeGroup : "all";
  const shownGroups = currentGroup === "all" ? visible : visible.filter((group) => group.group === currentGroup);
  const canSearch = canOpen("/staff/search", permissions);
  const canCommand = canOpen("/staff/command", permissions);

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="Workspace overview">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow"><span className="eyebrow-line" /> STAFF COMMAND WORKSPACE</div>
          {identity && <p className="bento-identity-line">{identity}</p>}
          <h1><em>{title}.</em></h1>
          <p>Recruitment, academics, personnel, and cadet operations in one place. What you can open and change depends on your account permissions.</p>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="Access summary">
          <span className="form-kicker">YOUR ACCESS</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{totalModules}</strong>
              <span>Available modules</span>
            </div>
            <div className="bento-stat-row">
              <strong>{visible.length}</strong>
              <span>Workspace groups</span>
            </div>
            <div className="bento-stat-row">
              <strong>{offices.length || "All"}</strong>
              <span>{offices.length === 1 ? "Assigned office" : "Assigned offices"}</span>
            </div>
          </div>
          <div className="bento-side-actions">
            {canCommand && <Link className="bento-pill-link" href="/staff/command">Command overview <Icon name="arrow" /></Link>}
            {canSearch && <Link className="bento-text-link" href="/staff/search">Search records <Icon name="out" /></Link>}
            {!canCommand && !canSearch && <Link className="bento-text-link" href="/notifications">View notifications <Icon name="arrow" /></Link>}
          </div>
        </aside>
      </section>

      {session?.state === "signed-in" && (
        <Bento
          label="Waiting for you"
          tiles={STAFF_TILES.filter((tile) => canOpen(tile.page, permissions))}
        />
      )}

      {visible.length > 1 && (
        <div className="bento-filter-bar">
          <SlidingPill
            label="Filter workspace modules by office"
            options={groupOptions}
            value={currentGroup}
            onChange={setActiveGroup}
          />
        </div>
      )}

      {shownGroups.map((group) => (
        <section className="module-section bento-section" key={group.group} aria-label={group.group}>
          <div className="bento-section-head">
            <h2>{group.group}</h2>
            <span className="bento-section-count">{group.links.length} {group.links.length === 1 ? "module" : "modules"}</span>
          </div>
          <div className="bento-grid bento-modules">
            {group.links.map((link, index) => (
              <Link
                className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(index, group.links.length))}`}
                key={link.href}
                href={link.href}
              >
                <div className="bento-module-top">
                  <span className="module-icon"><Icon name={link.icon} /></span>
                  <Icon name="out" className="bento-corner" />
                </div>
                <strong className="bento-module-title">{link.label}</strong>
                <p>{DESCRIPTIONS[link.href]}</p>
                <span className="module-open">Open <Icon name="arrow" /></span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {permissions.includes("roles.manage") && (
        <section className="bento-grid bento-invite-wrap" aria-label="Staff onboarding">
          <div className="bento-span-full">
            <StaffInvite />
          </div>
        </section>
      )}

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
