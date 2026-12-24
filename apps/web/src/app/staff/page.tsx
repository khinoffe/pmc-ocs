"use client";
import { useEffect, useState } from "react";
import { Bento } from "../../components/bento";
import { STAFF_TILES } from "../../lib/dashboard-tiles";
import { canOpen, OFFICES, officesFor } from "../../lib/offices";
import { useSession } from "../../components/session-context";
import Link from "next/link";
import { StaffInvite } from "../../components/staff-invite";
import { Icon } from "../../components/icon";
import { STAFF_LINKS } from "../../components/portal-nav";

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

export default function StaffDashboardPage() {
  const session = useSession();
  const [identity, setIdentity] = useState("");
  useEffect(() => {
    // Shows the signed-in person's own rank and title. Accounts without a personnel record show nothing.
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"}/personnel/me`, { credentials: "include" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { const record = data?.record; if (record) setIdentity([record.rank?.name, record.position?.officialTitle ?? record.position?.title, record.organizationUnit?.name].filter(Boolean).join(" · ")); })
      .catch(() => undefined);
  }, []);
  const permissions = session?.state === "signed-in" ? session.permissions : [];
  const offices = officesFor(permissions);
  const [only] = offices;
  const title = offices.length === 1 && only ? OFFICES[only] : "Institutional operations";
  const visible = groups
    .map((group) => ({ ...group, links: group.links.filter((link) => canOpen(link.href, permissions)) }))
    .filter((group) => group.links.length > 0);

  return (
    <main className="site-shell staff-page">

      <section className="command-banner">
        <div className="eyebrow"><span className="eyebrow-line" /> STAFF COMMAND WORKSPACE</div>
        {identity && <p className="form-subtitle">{identity}</p>}
        <h1><em>{title}.</em></h1>
        <p>Recruitment, academics, personnel, and cadet operations in one place. What you can open and change depends on your account permissions.</p>
      </section>

      {session?.state === "signed-in" && <Bento label="Waiting for you" tiles={STAFF_TILES.filter((tile) => canOpen(tile.page, permissions))} />}

      {visible.map((group) => (
        <section className="module-section" key={group.group} aria-label={group.group}>
          <h2>{group.group}</h2>
          <div className="module-grid">
            {group.links.map((link) => (
              <Link className="module-card" key={link.href} href={link.href}>
                <span className="module-icon"><Icon name={link.icon} /></span>
                <strong>{link.label}</strong>
                <p>{DESCRIPTIONS[link.href]}</p>
                <span className="module-open">Open <Icon name="arrow" /></span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {permissions.includes("roles.manage") && <StaffInvite />}

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
