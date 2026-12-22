import type { Metadata } from "next";
import { Photo, PublicShell } from "../../components/public-shell";
import { IMAGES } from "../../lib/images";

export const metadata: Metadata = { title: "The Academy | Officer Candidate School" };

const gallery = [
  { image: IMAGES.paradeGround, caption: "Parade ground" },
  { image: IMAGES.headquarters, caption: "Headquarters" },
  { image: IMAGES.buildingWide, caption: "Academy building and grounds" },
  { image: IMAGES.interiorHall, caption: "Interior hall" },
  { image: IMAGES.mainGate, caption: "Main gate" },
];

export default function AcademyPage() {
  return (
    <PublicShell>
      <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" /> THE ACADEMY</div><h1>Our campus.</h1><p>The grounds and facilities of the Officer Candidate School roleplay community.</p></section>
      <figure className="feature-photo"><Photo image={IMAGES.campusEntrance} eager /><figcaption>Main campus entrance</figcaption></figure>
      <section className="photo-grid">{gallery.map((item) => <figure key={item.caption}><Photo image={item.image} /><figcaption>{item.caption}</figcaption></figure>)}</section>
    </PublicShell>
  );
}
