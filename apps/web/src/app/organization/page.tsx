import type { Metadata } from "next";
import Link from "next/link";
import { Photo, PublicShell } from "../../components/public-shell";
import { DEPARTMENTS, FACULTY_POSITIONS, SCHOOL_COMMAND } from "../../lib/departments";

export const metadata: Metadata = { title: "Organization | Officer Candidate School" };

export default function OrganizationPage() {
  return (
    <PublicShell>
      <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" /> ORGANIZATION</div><h1>Our offices.</h1></section>
      <section className="org-block"><h2>School Command</h2><ol className="org-list">{SCHOOL_COMMAND.map((office) => <li key={office}>{office}</li>)}</ol></section>
      <section className="seal-grid">{DEPARTMENTS.map((d) => <Link key={d.slug} href={`/organization/${d.slug}`}><Photo image={d.seal} /><span>{d.code}</span><h2>{d.name}</h2></Link>)}</section>
      <section className="org-block"><h2>Faculty Office</h2><ol className="org-list">{FACULTY_POSITIONS.map((position) => <li key={position}>{position}</li>)}</ol></section>
    </PublicShell>
  );
}
