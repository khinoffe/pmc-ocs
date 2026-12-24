"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, IconName } from "./icon";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export type Summary = { value: string; note: string };
// `read` turns one API response into the figure shown. It must be defined outside render.
export type Tile = { label: string; href: string; icon: IconName; path: string; read: (data: any) => Summary; wide?: boolean };

function BentoTile({ tile }: { tile: Tile }) {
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

  const className = tile.wide ? "bento-tile is-wide" : "bento-tile";
  if (state === "error") {
    return (
      <div className={className} role="group" aria-label={tile.label}>
        <span className="bento-head"><Icon name={tile.icon} />{tile.label}</span>
        <strong>—</strong>
        <small>Could not load.</small>
        <div className="bento-actions">
          <button type="button" className="secondary-button" onClick={() => setAttempt((current) => current + 1)}>Retry</button>
          <Link href={tile.href}>Open page</Link>
        </div>
      </div>
    );
  }

  return (
    <Link className={className} href={tile.href} aria-busy={state === "loading"}>
      <span className="bento-head"><Icon name={tile.icon} />{tile.label}</span>
      {state === "loading" ? <><strong>…</strong><small>Loading</small></>
        : <><strong>{state.value}</strong><small>{state.note}</small></>}
    </Link>
  );
}

export function Bento({ label, tiles }: { label: string; tiles: Tile[] }) {
  if (!tiles.length) return null;
  return <section className="bento" aria-label={label}>{tiles.map((tile) => <BentoTile key={tile.label} tile={tile} />)}</section>;
}
