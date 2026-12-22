import { Icon } from "./icon";
import { IMAGES } from "../lib/images";
import { BrandMarks } from "./brand";

export function Photo({ image, eager = false }: { image: (typeof IMAGES)[keyof typeof IMAGES]; eager?: boolean }) {
  return <img {...image} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="site-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Officer Candidate School home"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a>
        <div className="nav-actions">
          <a className="nav-link" href="/">Home</a>
          <a className="nav-link" href="/about">About Us</a>
          <a className="nav-link" href="/organization">Organization</a>
          <a className="nav-link" href="/academy">Academy</a>
          <a className="nav-link" href="/recruitment">Recruitment</a>
          <a className="nav-link" href="/announcements">News &amp; Updates</a>
          <a className="nav-link" href="/contact">Contact Us</a>
          <a className="nav-link nav-signin" href="/login">Portal Login <Icon name="out" /></a>
        </div>
      </nav>
      {children}
      <footer><span className="footer-brand"><img {...IMAGES.pmcEmblem} />PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span className="footer-links"><a href="/about">About</a><a href="/contact">Contact</a></span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
