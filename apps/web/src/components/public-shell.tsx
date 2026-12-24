import { Icon } from "./icon";
import { IMAGES } from "../lib/images";
import { PublicNav } from "./public-nav";

export function Photo({ image, eager = false }: { image: (typeof IMAGES)[keyof typeof IMAGES]; eager?: boolean }) {
  return <img {...image} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="site-shell">
      <PublicNav />
      {children}
      <footer><span className="footer-brand"><img {...IMAGES.pmcEmblem} />PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span className="footer-links"><a href="/about">About</a><a href="/contact">Contact</a></span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
