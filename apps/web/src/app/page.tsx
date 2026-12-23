"use client";
import { Icon } from "../components/icon";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { IMAGES } from "../lib/images";
import { PublicShell } from "../components/public-shell";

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
    <PublicShell>
      <section className="hero hero-photo">
        <img className="hero-backdrop" {...IMAGES.campusEntrance} alt="" fetchPriority="high" />
        <div className="hero-copy">
          <img className="hero-crest" {...IMAGES.ocsCrest} />
          <div className="eyebrow"><span className="eyebrow-line" /> FICTIONAL ROBLOX ACADEMY SIMULATION</div>
          <h1>Philippine Marine Corps<br /><em>Officer Candidate School</em></h1>
          <p className="hero-motto">Honor. Duty. Service.</p>
          <p className="hero-description">A structured officer-development experience for the PMC roleplay community, from application and selection to training, commissioning, and lifelong service.</p>
          <div className="hero-actions">
            <a className="submit-button button-link" href="/register">Apply now <Icon name="arrow" /></a>
            <a className="text-button" href="#about">Learn more <Icon name="down" /></a>
          </div>
        </div>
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
          <a href="/track" className="academy-text-link">Follow your application <Icon name="arrow" /></a>
        </div>
        <div className="principle-grid">
          <motion.article initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.00 }}><span>01 / PURPOSE</span><h3>Service</h3><p>Put the mission and the community before personal recognition.</p></motion.article>
          <motion.article initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.06 }}><span>02 / CHARACTER</span><h3>Integrity</h3><p>Act with honesty, accountability, and respect at every stage.</p></motion.article>
          <motion.article initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.12 }}><span>03 / STANDARD</span><h3>Discipline</h3><p>Build consistent habits through responsibility and preparation.</p></motion.article>
          <motion.article initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.18 }}><span>04 / IMPACT</span><h3>Leadership</h3><p>Earn trust through sound judgment and example.</p></motion.article>
        </div>
      </section>

      <section className="photo-grid home-photos" aria-label="Campus">
        <motion.figure initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.00 }}><img {...IMAGES.buildingWide} loading="lazy" /><figcaption>Academy building and grounds</figcaption></motion.figure>
        <motion.figure initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.06 }}><img {...IMAGES.headquarters} loading="lazy" /><figcaption>Headquarters</figcaption></motion.figure>
        <motion.figure initial={{ y: 18 }} whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.12 }}><img {...IMAGES.paradeGround} loading="lazy" /><figcaption>Parade ground</figcaption></motion.figure>
      </section>

      <section className="public-updates" id="updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> OFFICIAL ACADEMY BULLETIN</div><h2>News from the academy.</h2></div><a href="/register">Begin your journey <Icon name="arrow" /></a></div>
        {cycles.length > 0 ? <div className="cycle-grid">{cycles.map((cycle) => <article className="cycle-card" key={cycle.slug}><span className="cycle-status">APPLICATIONS OPEN</span><h3>{cycle.title}</h3><p>{cycle.description || "The Officer Candidate School is accepting applications for this recruitment cycle."}</p>{cycle.closesAt && <small>Closes {new Date(cycle.closesAt).toLocaleDateString()}</small>}<a href="/register">Apply for this cycle <Icon name="arrow" /></a></article>)}</div> : <p className="empty-updates">No recruitment cycle is currently published. Please check this bulletin for the next official announcement.</p>}
        <div className="announcement-grid">{announcements.map((item) => <article className="announcement-card" key={item.slug}><span className="announcement-date">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "ACADEMY UPDATE"}</span><h3>{item.title}</h3><p>{item.excerpt}</p></article>)}</div>
      </section>

    </PublicShell>
  );
}
