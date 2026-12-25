import Link from "next/link";
import { IMAGES } from "../lib/images";
import { BrandMarks } from "./brand";
import { PublicMenu } from "./public-menu";

export function Photo({ image, eager = false }: { image: (typeof IMAGES)[keyof typeof IMAGES]; eager?: boolean }) {
  return <img {...image} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="site-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="Officer Candidate School home"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></Link>
        <PublicMenu />
      </nav>
      {children}
      <footer><span className="footer-brand"><img {...IMAGES.pmcEmblem} />PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span className="footer-links"><Link href="/about">About</Link><Link href="/contact">Contact</Link></span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
