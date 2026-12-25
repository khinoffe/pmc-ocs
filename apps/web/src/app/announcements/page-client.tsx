"use client";

import type { PublicAnnouncement } from "@pmc-ocs/shared";
import { useEffect, useState } from "react";
import { PublicShell } from "../../components/public-shell";
import { apiGet } from "../../lib/api";

export default function AnnouncementsPage() {
  const [items, setItems] = useState<PublicAnnouncement[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<PublicAnnouncement[]>("/public/announcements", { skipAuthRefresh: true })
      .then(setItems)
      .catch(() => setError("Announcements could not be loaded. Please try again later."));
  }, []);

  return (
    <PublicShell>
      <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" /> ACADEMY BULLETIN</div><h1>Announcements.</h1></section>
      {error ? <p className="form-error" role="alert">{error}</p> : !items ? <p className="form-subtitle">Loading…</p> : items.length === 0 ? <p className="empty-updates">No announcements have been published yet.</p> : (
        <section className="application-queue">{items.map((item) => (
          <article className="application-review-card" key={item.slug}>
            <span className="announcement-date">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "ACADEMY UPDATE"}</span>
            <h2>{item.title}</h2><p>{item.excerpt}</p>
            <details><summary>Read more</summary><p className="pre-wrap">{item.content}</p></details>
          </article>
        ))}</section>
      )}
    </PublicShell>
  );
}
