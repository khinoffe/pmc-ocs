"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMarks } from "./brand";
import { Icon } from "./icon";

export type MenuLink = { href: string; label: string };

const DEFAULT_NAV_LINKS: readonly MenuLink[] = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/organization", label: "Organization" },
  { href: "/academy", label: "Academy" },
  { href: "/recruitment", label: "Recruitment" },
  { href: "/announcements", label: "News & Updates" },
  { href: "/contact", label: "Contact Us" },
];

export function PublicMenu({
  links = DEFAULT_NAV_LINKS,
  showLoginCta = true,
}: {
  links?: readonly MenuLink[];
  showLoginCta?: boolean;
}) {
  const path = (usePathname() ?? "").replace(/\/$/, "") || "/";
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const prevTrigger = triggerRef.current;
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prevTrigger?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        className="topbar-menu-btn"
        aria-label="Open navigation menu"
        aria-expanded={open}
        aria-controls="public-menu-drawer"
        onClick={() => setOpen((current) => !current)}
      >
        <Icon name={open ? "close" : "menu"} />
        <span>Menu</span>
      </button>

      {open && (
        <div
          className="public-menu-overlay"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}

      <div
        id="public-menu-drawer"
        className={`public-menu-drawer${open ? " is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        aria-hidden={!open}
      >
        <div className="public-menu-head">
          <Link className="brand" href="/" onClick={() => setOpen(false)}>
            <BrandMarks />
            <span>
              <strong>OFFICER CANDIDATE SCHOOL</strong>
              <small>NAVIGATION</small>
            </span>
          </Link>
          <button
            type="button"
            ref={closeRef}
            className="public-menu-close"
            aria-label="Close navigation menu"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="public-menu-links">
          {links.map((item) => {
            const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`public-menu-link${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <span>{item.label}</span>
                <Icon name="arrow" />
              </Link>
            );
          })}
        </div>

        {showLoginCta && (
          <div className="public-menu-foot">
            <Link
              className="submit-button button-link public-menu-login"
              href="/login"
              onClick={() => setOpen(false)}
            >
              Portal Login <Icon name="out" />
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
