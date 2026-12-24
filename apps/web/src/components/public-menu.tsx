"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMarks } from "./brand";
import { Icon } from "./icon";
import { MenuIcon } from "./menu-icon";

export type MenuLink = { href: string; label: string };

export const PUBLIC_NAV_LINKS: readonly MenuLink[] = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/organization", label: "Organization" },
  { href: "/academy", label: "Academy" },
  { href: "/recruitment", label: "Recruitment" },
  { href: "/announcements", label: "News & Updates" },
  { href: "/contact", label: "Contact Us" },
  { href: "/verify", label: "Verify COR" },
];

export const AUTH_NAV_LINKS: readonly MenuLink[] = [
  { href: "/", label: "Public homepage" },
  { href: "/login", label: "Portal login" },
  { href: "/register", label: "Applicant registration" },
  { href: "/track", label: "Track application" },
  { href: "/forgot-password", label: "Forgot password" },
];

export const ADMISSIONS_NAV_LINKS: readonly MenuLink[] = [
  { href: "/", label: "Public homepage" },
  { href: "/apply", label: "Apply to OCS" },
  { href: "/track", label: "Track application" },
  { href: "/register", label: "Applicant registration" },
  { href: "/login", label: "Portal login" },
];

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
}

export function PublicMenu({
  links = PUBLIC_NAV_LINKS,
  showLoginCta = true,
}: {
  links?: readonly MenuLink[];
  showLoginCta?: boolean;
}) {
  const path = (usePathname() ?? "").replace(/\/$/, "") || "/";
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const prevTrigger = triggerRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => closeRef.current?.focus());

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = getFocusable(drawerRef.current);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevTrigger?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        className={`topbar-menu-btn${open ? " is-open" : ""}`}
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        aria-controls="public-menu-drawer"
        onClick={() => setOpen((current) => !current)}
      >
        <MenuIcon open={open} />
        <span>Menu</span>
      </button>

      <div
        className={`public-menu-overlay${open ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />

      <div
        id="public-menu-drawer"
        ref={drawerRef}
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

        <nav className="public-menu-links" aria-label="Primary site links">
          {links.map((item) => {
            const active =
              item.href === "/" ? path === "/" : path === item.href || path.startsWith(`${item.href}/`);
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
        </nav>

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
