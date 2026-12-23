"use client";
import { BrandMarks } from "../../components/brand";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { canOpen, OFFICES, officesFor } from "../../lib/offices";
import { loadSession } from "../../lib/session";
import { StaffInvite } from "../../components/staff-invite";
import { Icon } from "../../components/icon";
import { PortalNav, STAFF_LINKS } from "../../components/portal-nav";

const DESCRIPTIONS: Record<string, string> = {
  "/staff/search": "Find people, applications, and records you may read.",
  "/staff/email": "Invitations, sending history, and failed messages.",
  "/staff/departments": "The three OCS offices and their leadership.",
  "/staff/personnel": "Personnel records, ranks, units, and appointments.",
  "/staff/announcements": "Write public notices and schedule their publication.",
  "/staff/recruitment": "Open, schedule, and close recruitment cycles.",
  "/staff/applications": "Review candidate submissions and record decisions.",
  "/staff/screening": "Criteria, scores, interviews, and examinations.",
  "/staff/academics": "Degree programs, training phases, and subjects.",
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
  const [permissions, setPermissions] = useState<string[]>([]);
  useEffect(() => {
    void loadSession().then((session) => { if (session.state === "signed-in") setPermissions(session.permissions); });
  }, []);
  const offices = officesFor(permissions);
  const [only] = offices;
  const title = offices.length === 1 && only ? OFFICES[only] : "Institutional operations";
  const visible = groups
    .map((group) => ({ ...group, links: group.links.filter((link) => canOpen(link.href, permissions)) }))
    .filter((group) => group.links.length > 0);

  return (
    <main className="site-shell staff-page">
      <nav className="topbar">
        <a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>STAFF COMMAND WORKSPACE</small></span></a>
        <PortalNav area="staff" />
      </nav>

      <section className="command-banner">
        <div className="eyebrow"><span className="eyebrow-line" /> STAFF COMMAND WORKSPACE</div>
        <h1><em>{title}.</em></h1>
        <p>Recruitment, academics, personnel, and cadet operations in one place. What you can open and change depends on your account permissions.</p>
      </section>

      {visible.map((group) => (
        <section className="module-section" key={group.group} aria-label={group.group}>
          <h2>{group.group}</h2>
          <div className="module-grid">
            {group.links.map((link, index) => (
              <motion.a className="module-card" key={link.href} href={link.href} initial={{ y: 14 }} animate={{ y: 0 }} transition={{ duration: 0.35, delay: index * 0.05 }} whileHover={{ y: -4, transition: { duration: 0.18 } }} whileTap={{ scale: 0.98 }}>
                <span className="module-icon"><Icon name={link.icon} /></span>
                <strong>{link.label}</strong>
                <p>{DESCRIPTIONS[link.href]}</p>
                <span className="module-open">Open <Icon name="arrow" /></span>
              </motion.a>
            ))}
          </div>
        </section>
      ))}

      {permissions.includes("roles.manage") && <StaffInvite />}

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
