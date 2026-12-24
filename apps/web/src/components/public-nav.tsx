"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMarks } from "./brand";

const links = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/organization", label: "Organization" },
  { href: "/academy", label: "Academy" },
  { href: "/recruitment", label: "Recruitment" },
  { href: "/announcements", label: "News & Updates" },
  { href: "/contact", label: "Contact Us" },
];

export function PublicNav() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    close.current?.focus();
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
      trigger.current?.focus();
    };
  }, [open]);

  const closeMenu = () => setOpen(false);

  return (
    <>
      <header className="topbar public-topbar">
        <Link className="brand" href="/" aria-label="Officer Candidate School home" onClick={closeMenu}>
          <BrandMarks />
          <span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span>
        </Link>
        <button
          ref={trigger}
          className="public-menu-trigger"
          type="button"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          aria-controls="public-navigation-drawer"
          onClick={() => setOpen((value) => !value)}
        >
          <span className={open ? "public-menu-lines is-open" : "public-menu-lines"} aria-hidden="true"><i /><i /><i /></span>
          <span className="public-menu-label">MENU</span>
        </button>
      </header>
      {open && <button className="public-menu-backdrop" type="button" aria-label="Close navigation menu" onClick={closeMenu} />}
      <aside id="public-navigation-drawer" className={open ? "public-drawer is-open" : "public-drawer"} aria-label="Public navigation" aria-hidden={!open}>
        <div className="public-drawer-head">
          <span>EXPLORE THE ACADEMY</span>
          <button ref={close} type="button" className="public-drawer-close" onClick={closeMenu} aria-label="Close menu"><span aria-hidden="true">×</span></button>
        </div>
        <nav>
          {links.map((item, index) => (
            <Link key={item.href} href={item.href} onClick={closeMenu}>
              <span className="public-drawer-index">{String(index + 1).padStart(2, "0")}</span>
              <span>{item.label}</span>
              <span className="public-drawer-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
        <div className="public-drawer-actions">
          <Link href="/login" onClick={closeMenu}>PORTAL LOGIN <span aria-hidden="true">↗</span></Link>
          <Link href="/register" onClick={closeMenu}>APPLY TO THE ACADEMY <span aria-hidden="true">→</span></Link>
        </div>
        <p className="public-drawer-note">HONOR. DUTY. SERVICE.</p>
      </aside>
    </>
  );
}
