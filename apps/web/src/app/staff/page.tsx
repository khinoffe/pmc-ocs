"use client";
import { BrandMarks } from "../../components/brand";
import { motion } from "motion/react";
import { Icon } from "../../components/icon";
import { PortalNav, STAFF_LINKS } from "../../components/portal-nav";

const DESCRIPTIONS: Record<string, string> = {
  "/staff/departments": "Offices, organizational units, and command structure.",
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
  return (
    <main className="site-shell staff-page">
      <nav className="topbar">
        <a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>STAFF COMMAND WORKSPACE</small></span></a>
        <PortalNav area="staff" />
      </nav>

      <section className="command-banner">
        <div className="eyebrow"><span className="eyebrow-line" /> STAFF COMMAND WORKSPACE</div>
        <h1>Institutional <em>operations.</em></h1>
        <p>Recruitment, academics, personnel, and cadet operations in one place. What you can open and change depends on your account permissions.</p>
      </section>

      {groups.map((group) => (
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

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
