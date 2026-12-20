"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export default function AcademyLoadingExperience() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);
  const previousPath = useRef(pathname);
  const initialTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    initialTimer.current = setTimeout(() => setVisible(false), 720);

    const beginNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank" || target.hasAttribute("download")) return;
      const href = target.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      let destination: URL;
      try { destination = new URL(href, window.location.href); } catch { return; }
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      if (initialTimer.current) clearTimeout(initialTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setVisible(true);
      hideTimer.current = setTimeout(() => setVisible(false), 3200);
    };

    document.addEventListener("click", beginNavigation, true);
    return () => {
      document.removeEventListener("click", beginNavigation, true);
      if (initialTimer.current) clearTimeout(initialTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (initialTimer.current) clearTimeout(initialTimer.current);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setVisible(true);
    hideTimer.current = setTimeout(() => setVisible(false), 520);
  }, [pathname]);

  if (!visible) return null;
  return (
    <div className="academy-loading academy-global-loading" role="status" aria-live="polite" aria-label="Loading academy page">
      <div className="academy-loader-halo" />
      <div className="academy-loader-content">
        <div className="academy-loader-crest-wrap"><img src="/assets/ocs-crest.webp" alt="" className="academy-loader-crest" /><span className="academy-loader-orbit" /></div>
        <p className="academy-loader-overline">PHILIPPINE MARINE CORPS</p>
        <h2>Officer Candidate School</h2>
        <p className="academy-loader-caption">Preparing your academy workspace</p>
        <div className="academy-loader-track"><span /></div>
        <span className="academy-loader-foot">HONOR · DUTY · LEADERSHIP</span>
      </div>
    </div>
  );
}
