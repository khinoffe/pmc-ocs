"use client";
import { Icon } from "../../components/icon";

import { FormEvent, useState } from "react";
import { PublicShell } from "../../components/public-shell";
import { request } from "../../lib/download";

type Result = { valid: boolean; corNumber: string; status: string; issuedAt: string; robloxUsername: string | null; program: string };

export default function VerifyCorPage() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function verify(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    try { setResult(await (await request(`/degree/cor/verify/${encodeURIComponent(code.trim())}`)).json()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Verification failed."); }
    finally { setBusy(false); }
  }

  return (
    <PublicShell>
      <section className="login-card tracking-panel">
        <h2>Verify a Certificate of Registration</h2>
        <p className="form-subtitle">Type the verification code printed on the certificate, or scan its barcode into this box.</p>
        <form onSubmit={verify}><label htmlFor="code">VERIFICATION CODE</label><input id="code" value={code} maxLength={40} onChange={(event) => setCode(event.target.value)} required /><button className="submit-button" type="submit" disabled={busy}>{busy ? "Checking…" : "Verify"} <Icon name="arrow" /></button></form>
        {error && <p className="form-error" role="alert">{error}</p>}
        {result && <div className="tracking-result"><span className="status-pill">{result.valid ? "VALID — ISSUED" : `NOT VALID — ${result.status}`}</span><p className="tracking-code">{result.corNumber}</p><p className="form-subtitle">{result.robloxUsername} · {result.program} · issued {new Date(result.issuedAt).toLocaleDateString()}</p></div>}
      </section>
    </PublicShell>
  );
}
