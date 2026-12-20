"use client";

import { useEffect, useState } from "react";

type Announcement = { slug: string; title: string; excerpt: string; publishedAt: string | null };
type RecruitmentCycle = { slug: string; title: string; description: string | null; closesAt: string | null };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function HomePage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [cycles, setCycles] = useState<RecruitmentCycle[]>([]);

  useEffect(() => {
    fetch(`${API_URL}/public/announcements`)
      .then((response) => response.ok ? response.json() : [])
      .then((data) => setAnnouncements(data))
      .catch(() => undefined);
    fetch(`${API_URL}/public/recruitment-cycles`)
      .then((response) => response.ok ? response.json() : [])
      .then((data) => setCycles(data))
      .catch(() => undefined);
  }, []);

  return (
    <main className="site-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Officer Candidate School home">
          <span className="brand-mark">OCS</span>
          <span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span>
        </a>
        <div className="nav-actions">
          <a className="nav-link" href="#history">Our history</a>
          <a className="nav-link" href="#updates">Announcements</a>
          <a className="nav-link" href="/register">Apply</a>
          <a className="nav-link" href="/track">Track application</a>
          <a className="nav-link nav-login" href="/login">Portal sign in <span>→</span></a>
        </div>
      </nav>

      <section className="public-hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> PMC ROLEPLAY COMMUNITY • OFFICER DEVELOPMENT</div>
          <h1>Earn the trust.<br /><em>Lead with purpose.</em></h1>
          <p className="hero-description">The Officer Candidate School is a structured leadership and development institution for members of the Philippine Marine Corps roleplay community. Explore the academy, follow official announcements, and learn how to begin your candidate journey.</p>
          <div className="hero-meta"><span><i className="status-dot" /> OFFICIAL ACADEMY INFORMATION</span><span className="meta-divider" /><span>RECRUITMENT • TRAINING • SERVICE</span></div>
          <div className="public-hero-actions"><a className="public-primary" href="/register">Begin application <span>→</span></a><a className="public-secondary" href="#history">Discover the academy</a></div>
        </div>
        <div className="public-hero-panel" aria-label="Academy principles">
          <span className="panel-overline">THE OFFICER CANDIDATE SCHOOL</span>
          <div className="panel-emblem">OCS</div>
          <span className="panel-rule" />
          <h2>Discipline.<br />Integrity.<br /><em>Leadership.</em></h2>
          <p>Preparing candidates to serve with competence, accountability, and purpose.</p>
          <span className="panel-index">PMC • OCS</span>
        </div>
      </section>

      <section className="info-strip">
        <div><span className="strip-number">01</span><span><strong>RECRUITMENT</strong><small>Application & candidate screening</small></span></div>
        <div><span className="strip-number">02</span><span><strong>SELECTION</strong><small>Assessment & board evaluation</small></span></div>
        <div><span className="strip-number">03</span><span><strong>TRAINING</strong><small>Structured phases & performance</small></span></div>
        <div><span className="strip-number">04</span><span><strong>RECORDS</strong><small>Registration & candidate progress</small></span></div>
      </section>

      <section className="history-section" id="history">
        <div className="history-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> ABOUT THE ACADEMY</div>
          <h2>A standard built on<br /><em>service and discipline.</em></h2>
          <p>The Officer Candidate School serves as the candidate-development arm of the PMC roleplay community. It provides an organized pathway through recruitment, assessment, instruction, and evaluation, helping candidates understand the responsibilities expected of future leaders.</p>
          <p>Its academic and administrative framework is designed to keep candidate records, training progress, and institutional decisions consistent and accountable.</p>
        </div>
        <div className="history-facts">
          <div><span>01 / PURPOSE</span><strong>Develop capable and responsible leaders.</strong></div>
          <div><span>02 / METHOD</span><strong>Structured phases, instruction, and evaluation.</strong></div>
          <div><span>03 / STANDARD</span><strong>Integrity, discipline, and service.</strong></div>
        </div>
      </section>

      <section className="public-updates" id="updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> LATEST FROM THE ACADEMY</div><h2>Recruitment & announcements.</h2></div><a href="/register">Start your application <span>→</span></a></div>
        {cycles.length > 0 ? <div className="cycle-grid">{cycles.map((cycle) => <article className="cycle-card" key={cycle.slug}><span className="cycle-status">RECRUITMENT CYCLE</span><h3>{cycle.title}</h3><p>{cycle.description || "The Officer Candidate School has published a recruitment cycle."}</p>{cycle.closesAt && <small>Closes {new Date(cycle.closesAt).toLocaleDateString()}</small>}<a href="/register">Apply for this cycle →</a></article>)}</div> : <p className="empty-updates">There are no open recruitment cycles at this time. Check back for the next official announcement.</p>}
        <div className="announcement-grid">{announcements.map((item) => <article className="announcement-card" key={item.slug}><span className="announcement-date">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "ACADEMY UPDATE"}</span><h3>{item.title}</h3><p>{item.excerpt}</p></article>)}</div>
      </section>

      <section className="public-cta">
        <div><span className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT STEP</span><h2>Ready to begin your<br /><em>candidate journey?</em></h2><p>Review the recruitment information and create an applicant account when applications are available.</p></div>
        <a className="public-primary" href="/register">Applicant registration <span>→</span></a>
      </section>

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
