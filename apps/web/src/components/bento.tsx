"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon, IconName } from "./icon";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export type BentoSpan = "sm" | "md" | "lg" | "xl" | "full";
export type Summary = { value: string; note: string };

// `read` turns one API response into the figure shown. It must be defined outside render.
export type Tile = {
  label: string;
  href: string;
  icon: IconName;
  path: string;
  read: (data: any) => Summary;
  wide?: boolean;
  span?: BentoSpan;
  featured?: boolean;
};

export function bentoSpanClass(span: BentoSpan): string {
  return `bento-span-${span}`;
}

export function resolveRowSpan(index: number, total: number, explicit?: BentoSpan, _wide?: boolean): BentoSpan {
  if (explicit) return explicit;
  if (total === 1) return "full";
  if (total === 2) return "lg";
  if (total === 3) return index === 0 ? "lg" : "sm";
  if (total === 4) return "lg";
  if (total === 5) return index < 2 ? "lg" : "md";
  if (total === 6) return index === 0 ? "lg" : index < 3 ? "sm" : "md";
  if (total === 7) return index === 0 ? "lg" : "sm";
  return "md";
}

export function moduleBentoSpan(index: number, total: number): BentoSpan {
  if (total === 1) return "full";
  if (total === 2) return index === 0 ? "xl" : "md";
  if (total === 3) return "md";
  if (total === 4) return index === 0 ? "xl" : index === 1 ? "md" : index === 2 ? "md" : "xl";
  if (total === 5) return index < 2 ? "lg" : "md";
  const remainder = (total - 2) % 3;
  if (index === 0) return "xl";
  if (index === 1) return "md";
  const tailIndex = index - 2;
  const tailCount = total - 2;
  if (remainder === 1 && tailIndex === tailCount - 1) return "full";
  if (remainder === 2 && tailIndex >= tailCount - 2) return "lg";
  return "md";
}

function BentoTile({ tile, span }: { tile: Tile; span: BentoSpan }) {
  const [state, setState] = useState<"loading" | "error" | Summary>("loading");
  const [attempt, setAttempt] = useState(0);
  const { path, read } = tile;

  useEffect(() => {
    let active = true;
    setState("loading");
    fetch(`${API}${path}`, { credentials: "include" })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data) => { if (active) setState(read(data)); })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [path, read, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const classes = [
    "bento-tile",
    bentoSpanClass(span),
    tile.featured ? "bento-tile--featured" : "",
    state === "error" ? "is-error" : "",
    state === "loading" ? "is-loading" : "",
  ].filter(Boolean).join(" ");

  if (state === "error") {
    return (
      <article className={classes} aria-busy="false">
        <span className="bento-head">
          <span className="bento-icon"><Icon name={tile.icon} /></span>
          <span className="bento-label">{tile.label}</span>
        </span>
        <strong className="bento-value">—</strong>
        <small className="bento-note">Unable to load right now.</small>
        <div className="bento-actions">
          <button type="button" className="bento-retry" onClick={retry}>Retry</button>
          <Link className="bento-open" href={tile.href}>Open page <Icon name="arrow" /></Link>
        </div>
      </article>
    );
  }

  return (
    <Link className={classes} href={tile.href} aria-busy={state === "loading"}>
      <span className="bento-head">
        <span className="bento-icon"><Icon name={tile.icon} /></span>
        <span className="bento-label">{tile.label}</span>
        <Icon name="out" className="bento-corner" />
      </span>
      {state === "loading" ? (
        <>
          <span className="bento-skeleton bento-skeleton-value" aria-hidden="true" />
          <span className="bento-skeleton bento-skeleton-note" aria-hidden="true" />
          <span className="sr-only">Loading {tile.label}</span>
        </>
      ) : (
        <>
          <strong className="bento-value">{state.value}</strong>
          <small className="bento-note">{state.note}</small>
        </>
      )}
    </Link>
  );
}

export function Bento({ label, tiles, extra }: { label: string; tiles: Tile[]; extra?: React.ReactNode }) {
  if (!tiles.length && !extra) return null;
  const count = tiles.length + (extra ? 1 : 0);
  return (
    <section className="bento-grid" aria-label={label}>
      {tiles.map((tile, index) => (
        <BentoTile
          key={tile.label}
          tile={tile}
          span={resolveRowSpan(index, count, tile.span, tile.wide)}
        />
      ))}
      {extra}
    </section>
  );
}
