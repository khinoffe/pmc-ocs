import type { Metadata } from "next";
import { Photo, PublicShell } from "../../components/public-shell";
import { IMAGES } from "../../lib/images";

export const metadata: Metadata = { title: "About | Officer Candidate School" };

const principles = [
  ["Service", "Put the mission and the community before personal recognition."],
  ["Integrity", "Act with honesty, accountability, and respect at every stage."],
  ["Discipline", "Build consistent habits through responsibility and preparation."],
  ["Leadership", "Earn trust through sound judgment and example."],
];

export default function AboutPage() {
  return (
    <PublicShell>
      <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" /> ABOUT</div><h1>Honor. Duty. Service.</h1><p>PMC OCS is a fictional Roblox military roleplay and educational simulation. It is not an official Philippine Marine Corps, AFP, or government organization.</p></section>
      <figure className="feature-photo"><Photo image={IMAGES.buildingWide} eager /></figure>
      <section className="page-head"><h2>One record for the whole journey</h2><p>The academy brings recruitment, admissions, examinations, training, cadet administration and alumni records into one place.</p></section>
      <section className="step-grid">{principles.map(([title, text]) => <article key={title}><h3>{title}</h3><p>{text}</p></article>)}</section>
    </PublicShell>
  );
}
