"use client";
import { BrandMarks } from "../../components/brand";

const workspaces = [
  { number: "01", title: "Applications", description: "Review candidate submissions, record recruitment decisions, and inspect review history.", href: "/staff/applications", label: "Open application queue" },
  { number: "02", title: "Personnel", description: "Maintain personnel records, ranks, organizational units, and appointments.", href: "/staff/personnel", label: "Manage personnel" },
  { number: "03", title: "Academics", description: "Organize degree programs, training phases, subjects, and instructor assignments.", href: "/staff/academics", label: "Open academic catalog" },
  { number: "04", title: "Announcements", description: "Prepare public notices and manage their publication schedules.", href: "/staff/announcements", label: "Manage announcements" },
  { number: "05", title: "Screening", description: "Access recruitment screening tools and candidate assessment workflows.", href: "/staff/screening", label: "Open screening" },
];

export default function StaffDashboardPage() {
  return (
    <main className="site-shell staff-page">
      <nav className="topbar">
        <a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>STAFF COMMAND WORKSPACE</small></span></a>
        <div className="staff-nav" aria-label="Staff workspace navigation">
          <a href="/staff">Overview</a><a href="/staff/applications">Applications</a><a href="/staff/personnel">Personnel</a><a href="/staff/academics">Academics</a><a href="/staff/announcements">Announcements</a><a href="/staff/screening">Screening</a><a href="/">Public portal ↗</a>
        </div>
      </nav>

      <section className="staff-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> STAFF COMMAND WORKSPACE</div>
          <h1>Institutional<br /><em>operations.</em></h1>
          <p className="hero-description">A central starting point for authorized staff to manage recruitment, personnel, academic programs, and public communications across the Officer Candidate School roleplay platform.</p>
        </div>
        <div className="queue-count"><span>WORKSPACE MODULES</span><strong>{String(workspaces.length).padStart(2, "0")}</strong><small>Available management areas</small></div>
      </section>

      <section className="staff-dashboard-intro">
        <div><span className="form-kicker">OPERATIONS DIRECTORY</span><h2>Choose a workspace.</h2><p className="form-subtitle">Open the management area required for your assigned duties. Access to records and actions remains controlled by your account permissions.</p></div>
      </section>

      <section className="staff-workspace-grid" aria-label="Staff management modules">
        {workspaces.map((item) => (
          <article className="staff-workspace-card" key={item.number}>
            <span className="staff-workspace-number">{item.number} / WORKSPACE</span>
            <h2>{item.title}</h2>
            <p>{item.description}</p>
            <a href={item.href}>{item.label} <span aria-hidden="true">→</span></a>
          </article>
        ))}
      </section>

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
