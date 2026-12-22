"use client";

import { useEffect, useState } from "react";
import { IMAGES } from "../lib/images";
import { BrandMarks } from "../components/brand";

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
        <a className="brand" href="/" aria-label="Officer Candidate School home">
          <BrandMarks />
          <span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span>
        </a>
        <div className="nav-actions">
          <a className="nav-link" href="/academy">The Academy</a>
          <a className="nav-link" href="/organization">Organization</a>
          <a className="nav-link" href="/recruitment">Recruitment</a>
          <a className="nav-link" href="/announcements">Announcements</a>
          <a className="nav-link" href="/track">Track application</a>
          <a className="nav-link nav-signin" href="/login">Portal sign in <span>↗</span></a>
        </div>
      </nav>

      <section className="hero hero-photo">
        <img className="hero-backdrop" {...IMAGES.campusEntrance} alt="" fetchPriority="high" />
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> THE OFFICER CANDIDATE SCHOOL</div>
          <h1>Leadership is<br /><em>earned through service.</em></h1>
          <p className="hero-description">A structured officer-development experience for the PMC roleplay community — from application and selection to training, commissioning, and lifelong service.</p>
          <div className="hero-meta"><span><i className="status-dot" /> CANDIDATE DEVELOPMENT</span><span className="meta-divider" /><span>DISCIPLINE • INTEGRITY • DUTY</span></div>
          <div className="hero-note"><span className="note-rule" /><p>Character before rank. Service before self.</p></div>
          <div className="hero-actions">
            <a className="submit-button button-link" href="/register">Apply for candidacy <span>→</span></a>
            <a className="text-button" href="#about">Discover the academy ↓</a>
          </div>
        </div>
        <aside className="login-card public-intro-card">
          <div className="card-topline"><span>OUR STANDARD</span><span className="lock-icon">✦</span></div>
          <div className="hero-emblem"><img {...IMAGES.pmcEmblem} /></div>
          <p className="form-kicker">A COMMITMENT TO EXCELLENCE</p>
          <h2>Prepare to lead. Learn to serve.</h2>
          <p className="form-subtitle">A community built around professional standards, accountable leadership, and purposeful development.</p>
          <div className="role-list"><span>DISCIPLINE</span><span>INTEGRITY</span><span>SERVICE</span><span>EXCELLENCE</span></div>
          <a className="submit-button button-link" href="/register">Explore the application process <span>→</span></a>
        </aside>
      </section>

      <section className="info-strip" id="about">
        <div><span className="strip-number">01</span><span><strong>RECRUITMENT</strong><small>Application & candidate screening</small></span></div>
        <div><span className="strip-number">02</span><span><strong>SELECTION</strong><small>Assessment & board evaluation</small></span></div>
        <div><span className="strip-number">03</span><span><strong>TRAINING</strong><small>Structured phases & performance</small></span></div>
        <div><span className="strip-number">04</span><span><strong>COMMISSIONING</strong><small>Graduation & alumni progression</small></span></div>
      </section>

      <section className="academy-band">
        <div className="academy-band-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> THE ACADEMY EXPERIENCE</div>
          <h2>One standard.<br /><em>Every stage of the journey.</em></h2>
          <p>From the first application to the alumni record, the academy brings each part of the candidate journey into one organized experience. Candidates can follow their progress while authorized staff manage records, evaluations, and institutional operations.</p>
          <a href="/track" className="academy-text-link">Follow your application <span>→</span></a>
        </div>
        <div className="principle-grid">
          <article><span>01 / PURPOSE</span><h3>Service</h3><p>Put the mission and the community before personal recognition.</p></article>
          <article><span>02 / CHARACTER</span><h3>Integrity</h3><p>Act with honesty, accountability, and respect at every stage.</p></article>
          <article><span>03 / STANDARD</span><h3>Discipline</h3><p>Build consistent habits through responsibility and preparation.</p></article>
          <article><span>04 / IMPACT</span><h3>Leadership</h3><p>Earn trust through sound judgment and example.</p></article>
        </div>
      </section>

      <section className="photo-grid home-photos" aria-label="Campus">
        <figure><img {...IMAGES.buildingWide} loading="lazy" /><figcaption>Academy building and grounds</figcaption></figure>
        <figure><img {...IMAGES.headquarters} loading="lazy" /><figcaption>Headquarters</figcaption></figure>
        <figure><img {...IMAGES.paradeGround} loading="lazy" /><figcaption>Parade ground</figcaption></figure>
      </section>

      <section className="public-updates" id="updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> OFFICIAL ACADEMY BULLETIN</div><h2>News from the academy.</h2></div><a href="/register">Begin your journey <span>→</span></a></div>
        {cycles.length > 0 ? <div className="cycle-grid">{cycles.map((cycle) => <article className="cycle-card" key={cycle.slug}><span className="cycle-status">APPLICATIONS OPEN</span><h3>{cycle.title}</h3><p>{cycle.description || "The Officer Candidate School is accepting applications for this recruitment cycle."}</p>{cycle.closesAt && <small>Closes {new Date(cycle.closesAt).toLocaleDateString()}</small>}<a href="/register">Apply for this cycle →</a></article>)}</div> : <p className="empty-updates">No recruitment cycle is currently published. Please check this bulletin for the next official announcement.</p>}
        <div className="announcement-grid">{announcements.map((item) => <article className="announcement-card" key={item.slug}><span className="announcement-date">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "ACADEMY UPDATE"}</span><h3>{item.title}</h3><p>{item.excerpt}</p></article>)}</div>
      </section>

      <footer><span className="footer-brand"><img {...IMAGES.pmcEmblem} />PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span className="footer-links"><a href="/about">About</a><a href="/contact">Contact</a></span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
