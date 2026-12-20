"use client";

import { useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

type LinkStatus = {
  linked: boolean;
  robloxUserId: string | null;
  robloxUsername: string | null;
  profileUrl: string | null;
};

export default function RobloxIntegrationPage() {
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadStatus() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/roblox/status`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 401 ? "Sign in to manage your Roblox connection." : "Unable to load Roblox connection status.");
      setStatus(await response.json() as LinkStatus);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus().then(() => {
      if (new URLSearchParams(window.location.search).get("roblox") === "failed") {
        setError("Roblox verification was not completed. You can try connecting again.");
      }
    });
  }, []);

  function connect() {
    setBusy(true);
    window.location.assign(`${API_URL}/roblox/connect`);
  }

  async function unlink() {
    if (!window.confirm("Unlink this Roblox account from your OCS account?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/roblox/unlink`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Unable to unlink Roblox account.");
      await loadStatus();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="site-shell" style={{ minHeight: "100vh" }}>
      <nav className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark">OCS</span>
          <span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span>
        </a>
        <a className="nav-link" href="/">Return to portal</a>
      </nav>
      <section style={{ maxWidth: 760, margin: "72px auto", background: "#fff", padding: "clamp(24px, 5vw, 48px)", borderTop: "3px solid var(--gold)", boxShadow: "0 22px 65px rgba(23,42,34,.08)" }}>
        <p className="form-kicker" style={{ marginTop: 0 }}>ACCOUNT SECURITY</p>
        <h1 style={{ fontSize: "clamp(34px, 5vw, 52px)", marginTop: 12 }}>Roblox identity</h1>
        <p className="form-subtitle" style={{ fontSize: 14, maxWidth: 560 }}>
          Securely connect the Roblox account you use for PMC | OCS. We verify ownership through Roblox authorization; your Roblox password is never requested or stored here.
        </p>
        <div style={{ border: "1px solid var(--line)", padding: 22, marginTop: 28 }}>
          {loading ? <p>Checking connection status…</p> : status?.linked ? (
            <>
              <p className="form-kicker" style={{ marginTop: 0 }}>VERIFIED ROBLOX ACCOUNT</p>
              <h2 style={{ fontFamily: "'Playfair Display', serif", color: "var(--deep)", fontWeight: 500, fontSize: 28, margin: "8px 0" }}>{status.robloxUsername}</h2>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>Roblox User ID: {status.robloxUserId}</p>
              {status.profileUrl && <a className="nav-link" href={status.profileUrl} target="_blank" rel="noreferrer">View Roblox profile ↗</a>}
              <button className="submit-button" style={{ marginTop: 28, maxWidth: 260 }} disabled={busy} onClick={unlink}>Unlink account <span>→</span></button>
            </>
          ) : (
            <>
              <p className="form-kicker" style={{ marginTop: 0 }}>NO ACCOUNT LINKED</p>
              <h2 style={{ fontFamily: "'Playfair Display', serif", color: "var(--deep)", fontWeight: 500, fontSize: 25, margin: "8px 0" }}>Connect your Roblox account</h2>
              <p style={{ color: "var(--muted)", fontSize: 12, lineHeight: 1.8 }}>You will be redirected to Roblox to sign in and approve the requested identity permissions.</p>
              <button className="submit-button" style={{ marginTop: 24, maxWidth: 300 }} disabled={busy} onClick={connect}>Continue with Roblox <span>↗</span></button>
            </>
          )}
        </div>
        {error && <p className="form-error" role="alert" style={{ marginTop: 18 }}>{error}</p>}
        <p style={{ color: "var(--muted)", fontSize: 11, lineHeight: 1.8, marginTop: 24 }}>
          Only your Roblox User ID and username are used for account association. Linking is optional until required by an approved OCS policy. Group ranks and roles are not changed by this connection.
        </p>
      </section>
    </main>
  );
}
