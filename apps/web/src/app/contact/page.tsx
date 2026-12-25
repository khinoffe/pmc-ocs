import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "../../components/public-shell";

export const metadata: Metadata = { title: "Contact | Officer Candidate School" };

const help: readonly [string, string, string][] = [
  ["/track", "Check an application", "Use your reference number and email address."],
  ["/forgot-password", "Recover your account", "Request a password reset link."],
  ["/verify", "Verify a certificate", "Enter the code printed on a Certificate of Registration."],
];

export default function ContactPage() {
  return (
    <PublicShell>
      <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" /> CONTACT</div><h1>Get help.</h1><p>Most requests can be handled online.</p></section>
      <section className="seal-grid">{help.map(([href, title, text]) => <Link key={href} href={href}><h2>{title}</h2><p>{text}</p></Link>)}</section>
    </PublicShell>
  );
}
