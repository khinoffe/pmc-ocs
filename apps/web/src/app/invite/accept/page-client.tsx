"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { isValidGmailAddress, type StaffInvitationValidationPreview } from "@pmc-ocs/shared";
import { BrandMarks } from "../../../components/brand";
import { Icon } from "../../../components/icon";
import { AUTH_NAV_LINKS, PublicMenu } from "../../../components/public-menu";
import { apiPost, formatApiError } from "../../../lib/api";

type OnboardingMode = "CREATE_ACCOUNT" | "LINK_EXISTING";
type OnboardingStep = 1 | 2 | 3;

interface AcceptResponse {
  success: boolean;
  mode: OnboardingMode;
  user: { id: string; email: string | null; displayName: string; status: string };
  officialPosition?: { officialTitle: string; officeCode: string } | null;
  officeCode?: string | null;
  redirectRoute?: string;
}

const DASHBOARD_ROUTES: Record<string, string> = {
  command: "/staff/command",
  opaa: "/staff/opaa",
  otaa: "/staff/otaa",
  odpa: "/staff/odpa",
  applicant: "/applicant",
  cadet: "/cadet",
  graduate: "/graduate",
};

const pretty = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

export default function AcceptInvitationPage() {
  const [step, setStep] = useState<OnboardingStep>(1);
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<StaffInvitationValidationPreview | null>(null);
  const [validating, setValidating] = useState(false);

  const [mode, setMode] = useState<OnboardingMode>("CREATE_ACCOUNT");
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [existingPassword, setExistingPassword] = useState("");
  const [robloxUsername, setRobloxUsername] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState<AcceptResponse | null>(null);

  const validateToken = useCallback(async (rawToken: string) => {
    const trimmed = rawToken.trim();
    if (trimmed.length < 32) {
      setError("Enter a valid single-use appointment invitation token (minimum 32 characters).");
      return;
    }
    setValidating(true);
    setError("");
    try {
      const result = await apiPost<StaffInvitationValidationPreview>(
        "/auth/staff-invitations/validate",
        { token: trimmed },
        { skipAuthRefresh: true },
      );
      setPreview(result);
      if (result.recipientFullName) {
        setDisplayName((prev) => prev || result.recipientFullName || "");
      }
      if (result.existingAccountDetected) {
        setMode("LINK_EXISTING");
      } else {
        setMode("CREATE_ACCOUNT");
      }
      setStep(2);
    } catch (cause) {
      setPreview(null);
      setError(formatApiError(cause, "This appointment invitation is invalid, expired, revoked, or already used."));
    } finally {
      setValidating(false);
    }
  }, []);

  useEffect(() => {
    const queryToken = new URLSearchParams(window.location.search).get("token");
    if (queryToken) {
      setToken(queryToken);
      window.history.replaceState({}, "", "/invite/accept");
      void validateToken(queryToken);
    }
  }, [validateToken]);

  async function handleValidateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await validateToken(token);
  }

  async function handleCompleteOnboarding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!isValidGmailAddress(confirmedEmail)) {
      setError("Confirm the approved Gmail address (@gmail.com or @googlemail.com) that received this invitation.");
      return;
    }
    if (mode === "CREATE_ACCOUNT" && password.length < 12) {
      setError("Create a strong password of at least 12 characters.");
      return;
    }
    if (mode === "LINK_EXISTING" && existingPassword.length === 0) {
      setError("Enter your current OCS account password to verify ownership and prevent unauthorized account linking.");
      return;
    }

    setBusy(true);
    try {
      const response = await apiPost<AcceptResponse>(
        "/auth/staff-invitations/accept",
        {
          token: token.trim(),
          mode,
          confirmedEmail: confirmedEmail.trim().toLowerCase(),
          displayName: displayName.trim() || undefined,
          password: mode === "CREATE_ACCOUNT" ? password : undefined,
          existingPassword: mode === "LINK_EXISTING" ? existingPassword : undefined,
          robloxUsername: robloxUsername.trim() || undefined,
        },
        { skipAuthRefresh: true },
      );
      setCompleted(response);
      setStep(3);
      setToken("");
      setPassword("");
      setExistingPassword("");
    } catch (cause) {
      setError(formatApiError(cause, "Could not complete staff onboarding. Verify your Gmail address and credentials."));
    } finally {
      setBusy(false);
    }
  }

  const targetDashboardPath: string =
    (completed?.redirectRoute ? DASHBOARD_ROUTES[completed.redirectRoute] : undefined) ?? "/login";

  return (
    <main className="site-shell invite-shell">
      <nav className="topbar">
        <Link className="brand" href="/">
          <BrandMarks />
          <span>
            <strong>OFFICER CANDIDATE SCHOOL</strong>
            <small>LEADERSHIP • SERVICE • EXCELLENCE</small>
          </span>
        </Link>
        <PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} />
      </nav>

      <section className="invite-wrap">
        <div className="invite-intro">
          <div className="eyebrow">
            <span className="eyebrow-line" /> DIRECT STAFF APPOINTMENT ONBOARDING
          </div>
          <h1>
            Accept your
            <br />
            <em>OCS appointment.</em>
          </h1>
          <p className="hero-description">
            Staff and faculty members enter the Officer Candidate School through direct School Commandant appointment —
            never through cadet admissions or entrance examinations. Validate your single-use Gmail invitation, confirm
            your identity, and activate your institutional office access.
          </p>
        </div>

        <section className="login-card invite-card">
          <div className="card-topline">
            <span>STAFF ONBOARDING VERIFICATION</span>
            <span className="lock-icon">
              <Icon name="shield" />
            </span>
          </div>

          <ol className="s5-step-grid" aria-label="Onboarding progress">
            <li className={`s5-step-item${step === 1 ? " is-active" : " is-done"}`}>
              <span>1.</span> Validate Token
            </li>
            <li className={`s5-step-item${step === 2 ? " is-active" : step > 2 ? " is-done" : ""}`}>
              <span>2.</span> Identity & Account
            </li>
            <li className={`s5-step-item${step === 3 ? " is-active" : ""}`}>
              <span>3.</span> Activated
            </li>
          </ol>

          {step === 1 && (
            <>
              <p className="form-kicker">STEP 1 · INVITATION VALIDATION</p>
              <h2>Validate your appointment link.</h2>
              <p className="form-subtitle">
                Paste the single-use invitation token from your official PMC OCS Gmail notice.
              </p>
              <form onSubmit={handleValidateSubmit}>
                <label htmlFor="invite-token">INVITATION TOKEN</label>
                <input
                  id="invite-token"
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder="Paste your secure invitation token"
                  required
                  minLength={32}
                />
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="submit-button" type="submit" disabled={validating}>
                  {validating ? "Validating invitation…" : "Verify appointment details"} <Icon name="arrow" />
                </button>
              </form>
            </>
          )}

          {step === 2 && preview && (
            <>
              <p className="form-kicker">STEP 2 · REVIEW APPOINTMENT & VERIFY IDENTITY</p>
              <h2>Confirm your official appointment.</h2>

              <div className="s5-meta-grid" style={{ marginBottom: 14 }}>
                <div className="s5-meta-item">
                  <span>Official Position</span>
                  <strong>{preview.officialPositionTitle}</strong>
                </div>
                <div className="s5-meta-item">
                  <span>Assigned Office</span>
                  <strong>{preview.officeName}</strong>
                </div>
                <div className="s5-meta-item">
                  <span>Approved Gmail</span>
                  <strong>{preview.maskedEmail}</strong>
                </div>
                <div className="s5-meta-item">
                  <span>Classification</span>
                  <strong>{pretty(preview.appointmentClassification ?? "INITIAL")}</strong>
                </div>
              </div>

              <div className="s5-mode-switch" role="group" aria-label="Account onboarding mode">
                <button
                  type="button"
                  className={`s5-mode-btn${mode === "CREATE_ACCOUNT" ? " is-selected" : ""}`}
                  onClick={() => setMode("CREATE_ACCOUNT")}
                >
                  Create New Account
                </button>
                <button
                  type="button"
                  className={`s5-mode-btn${mode === "LINK_EXISTING" ? " is-selected" : ""}`}
                  onClick={() => setMode("LINK_EXISTING")}
                >
                  Link Existing Account
                </button>
              </div>

              {preview.existingAccountDetected && (
                <p className="bento-inline-status" style={{ marginBottom: 12 }}>
                  An active OCS account already matches {preview.maskedEmail}. Verify your current password below to securely link this appointment.
                </p>
              )}

              <form onSubmit={handleCompleteOnboarding}>
                <label htmlFor="confirmed-email">CONFIRM APPROVED GMAIL ADDRESS</label>
                <input
                  id="confirmed-email"
                  type="email"
                  value={confirmedEmail}
                  onChange={(e) => setConfirmedEmail(e.target.value)}
                  placeholder="Enter the exact Gmail address that received this invitation"
                  required
                />

                <label htmlFor="display-name">OFFICIAL DISPLAY NAME</label>
                <input
                  id="display-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Name displayed in the institutional portal"
                  required={mode === "CREATE_ACCOUNT"}
                  minLength={2}
                  maxLength={120}
                />

                <label htmlFor="roblox-username">ROBLOX USERNAME (OPTIONAL)</label>
                <input
                  id="roblox-username"
                  value={robloxUsername}
                  onChange={(e) => setRobloxUsername(e.target.value)}
                  placeholder="Optional roleplay username"
                  maxLength={64}
                />

                {mode === "CREATE_ACCOUNT" ? (
                  <>
                    <label htmlFor="new-password">CREATE STRONG PASSWORD</label>
                    <input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 12 characters"
                      required
                      minLength={12}
                      maxLength={128}
                    />
                  </>
                ) : (
                  <>
                    <label htmlFor="existing-password">VERIFY EXISTING ACCOUNT PASSWORD</label>
                    <input
                      id="existing-password"
                      type="password"
                      autoComplete="current-password"
                      value={existingPassword}
                      onChange={(e) => setExistingPassword(e.target.value)}
                      placeholder="Current OCS account password (required to prevent account takeover)"
                      required
                    />
                  </>
                )}

                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}

                <button className="submit-button" type="submit" disabled={busy}>
                  {busy
                    ? "Activating appointment…"
                    : mode === "LINK_EXISTING"
                      ? "Verify & link institutional account"
                      : "Create account & activate appointment"}{" "}
                  <Icon name="arrow" />
                </button>
              </form>
            </>
          )}

          {step === 3 && completed && (
            <>
              <p className="form-kicker">STEP 3 · APPOINTMENT ACTIVATED</p>
              <h2>Welcome to the OCS Staff.</h2>
              <p className="form-success" role="status">
                Your {completed.mode === "LINK_EXISTING" ? "existing account has been securely linked" : "new staff account has been created"} and your institutional personnel record is now ACTIVE.
              </p>

              <div className="s5-meta-grid" style={{ margin: "14px 0" }}>
                <div className="s5-meta-item">
                  <span>Account Identity</span>
                  <strong>{completed.user.displayName}</strong>
                </div>
                <div className="s5-meta-item">
                  <span>Verified Gmail</span>
                  <strong>{completed.user.email ?? "Verified"}</strong>
                </div>
                {completed.officialPosition && (
                  <div className="s5-meta-item">
                    <span>Activated Position</span>
                    <strong>{completed.officialPosition.officialTitle}</strong>
                  </div>
                )}
                <div className="s5-meta-item">
                  <span>Assigned Dashboard</span>
                  <strong>{targetDashboardPath}</strong>
                </div>
              </div>

              <div className="bento-action-row">
                <Link className="submit-button" href={`/login?next=${encodeURIComponent(targetDashboardPath)}`}>
                  Sign in to your office dashboard <Icon name="arrow" />
                </Link>
              </div>
            </>
          )}

          <div className="card-foot">
            <span>SINGLE-USE HASHED TOKEN</span>
            <span>COMMANDANT APPROVED</span>
          </div>
        </section>
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>DIRECT STAFF APPOINTMENT PORTAL</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
