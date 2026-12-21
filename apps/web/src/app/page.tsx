"use client";

import { useEffect, useState } from "react";

type Announcement = { slug: string; title: string; excerpt: string; publishedAt: string | null };
type RecruitmentCycle = { slug: string; title: string; description: string | null; closesAt: string | null };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function HomePage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [cycles, setCycles] = useState<RecruitmentCycle[]>([]);
  useEffect(() => {
    fetch(`${API_URL}/public/announcements`).then((r) => r.ok ? r.json() : []).then((data) => setAnnouncements(data)).catch(() => undefined);
    fetch(`${API_URL}/public/recruitment-cycles`).then((r) => r.ok ? r.json() : []).then((data) => setCycles(data)).catch(() => undefined);
  }, []);
  return (
    <main className="site-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Officer Candidate School home"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a>
        <div className="nav-actions"><a className="nav-link" href="/login">Candidate & staff sign in</a><a className="nav-link" href="/register">Applicant registration</a><a className="nav-link" href="/track">Track application</a><a className="nav-link" href="#about">About the Academy <span>↗</span></a></div>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> CANDIDATE DEVELOPMENT PROGRAM</div>
          <h1>Earn the trust.<br /><em>Lead with purpose.</em></h1>
          <p className="hero-description">A structured candidate experience for recruitment, selection, training, and officer development within the PMC roleplay community.</p>
          <div className="hero-meta"><span><i className="status-dot" /> APPLICATION PORTAL</span><span className="meta-divider" /><span>SECURE CANDIDATE ACCESS</span></div>
          <div className="hero-note"><span className="note-rule" /><p>Discipline is a habit. Leadership is a responsibility.</p></div>
          <div className="hero-actions"><a className="submit-button button-link" href="/register">Begin application <span>→</span></a><a className="text-button" href="/login">Existing account? Sign in ↗</a></div>
        </div>
        <aside className="login-card public-intro-card"><div className="card-topline"><span>THE ACADEMY</span><span className="lock-icon">◆</span></div><p className="form-kicker">PURPOSE & PRINCIPLES</p><h2>Leadership begins with service.</h2><p className="form-subtitle">The Officer Candidate School provides a structured roleplay environment for recruitment, education, leadership development, and professional progression.</p><div className="role-list"><span>DISCIPLINE</span><span>INTEGRITY</span><span>SERVICE</span><span>EXCELLENCE</span></div><a className="submit-button button-link" href="#updates">Explore academy updates <span>↓</span></a></aside>
      </section>
      <section className="info-strip" id="about">
        <div><span className="strip-number">01</span><span><strong>RECRUITMENT</strong><small>Application & candidate screening</small></span></div>
        <div><span className="strip-number">02</span><span><strong>SELECTION</strong><small>Assessment & board evaluation</small></span></div>
        <div><span className="strip-number">03</span><span><strong>TRAINING</strong><small>Structured phases & performance</small></span></div>
        <div><span className="strip-number">04</span><span><strong>RECORDS</strong><small>Registration & candidate progress</small></span></div>
      </section>
      <section className="public-updates" id="updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> LATEST FROM THE ACADEMY</div><h2>Recruitment & announcements.</h2></div><a href="/register">Start your application <span>→</span></a></div>
        {cycles.length > 0 ? <div className="cycle-grid">{cycles.map((cycle) => <article className="cycle-card" key={cycle.slug}><span className="cycle-status">APPLICATIONS OPEN</span><h3>{cycle.title}</h3><p>{cycle.description || "The Officer Candidate School is accepting applications for this recruitment cycle."}</p>{cycle.closesAt && <small>Closes {new Date(cycle.closesAt).toLocaleDateString()}</small>}<a href="/register">Create applicant account →</a></article>)}</div> : <p className="empty-updates">There are no open recruitment cycles at this time. Check back for the next announcement.</p>}
        <div className="announcement-grid">{announcements.map((item) => <article className="announcement-card" key={item.slug}><span className="announcement-date">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "ACADEMY UPDATE"}</span><h3>{item.title}</h3><p>{item.excerpt}</p></article>)}</div>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
