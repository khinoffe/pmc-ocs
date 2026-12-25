import { Icon } from "../../components/icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Photo, PublicShell } from "../../components/public-shell";
import { IMAGES } from "../../lib/images";

export const metadata: Metadata = { title: "Recruitment | Officer Candidate School" };

const steps = [
  ["Apply", "Submit an online application and keep your reference number."],
  ["Review", "Admissions staff approve, reject, or request corrections."],
  ["Examination", "Approved applicants take the assigned entrance examination."],
  ["Registration", "Accepted applicants complete registration for registrar verification."],
];

export default function RecruitmentPage() {
  return (
    <PublicShell>
      <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" /> RECRUITMENT</div><h1>Begin your journey.</h1><p>How an application moves from submission to registration.</p><div className="page-actions"><Link className="submit-button button-link" href="/register">Apply for candidacy <Icon name="arrow" /></Link><Link href="/track">Track an application <Icon name="arrow" /></Link></div></section>
      <figure className="feature-photo"><Photo image={IMAGES.mainGate} eager /></figure>
      <section className="step-grid">{steps.map(([title, text], index) => <article key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{text}</p></article>)}</section>
      <section className="photo-grid"><figure><Photo image={IMAGES.campusEntrance} /></figure><figure><Photo image={IMAGES.paradeGround} /></figure></section>
    </PublicShell>
  );
}
