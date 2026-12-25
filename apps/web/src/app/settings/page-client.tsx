"use client";
import Link from "next/link";
import { DASHBOARD_REGISTRY, INSTITUTIONAL_OFFICE_NAMES } from "@pmc-ocs/shared";
import { Icon } from "../../components/icon";
import { useSession } from "../../components/session-context";

export default function SettingsPageClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" id="profile" aria-label="Account settings header">
        <article className="bento-welcome-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> ACCOUNT PROFILE & GOVERNANCE SETTINGS
          </div>
          <h1>
            Identity & <em>Access Profile.</em>
          </h1>
          <p className="hero-description">
            PMC Officer Candidate School keeps your account identity, system roles, official organizational position,
            office assignment, and individual system permissions strictly separated and enforced by the backend API.
          </p>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="Authorized dashboards">
          <span className="form-kicker">AUTHORIZED DASHBOARDS</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{signedIn?.dashboards.length ?? 0}</strong>
              <span>Unlocked dashboards</span>
            </div>
            <div className="bento-stat-row">
              <strong>{signedIn?.permissions.length ?? 0}</strong>
              <span>Effective permissions</span>
            </div>
          </div>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/notifications">Notification settings <Icon name="bell" /></Link>
          </div>
        </aside>
      </section>

      <section className="bento-grid" aria-label="Five institutional authorization layers">
        <article className="bento-panel bento-span-lg">
          <span className="form-kicker">1. ACCOUNT IDENTITY</span>
          <h3>{signedIn?.displayName ?? "Authenticated Member"}</h3>
          <ul className="bento-count-list">
            <li><span>Email</span><strong>{signedIn?.email || "—"}</strong></li>
            <li><span>Roblox Username</span><strong>{signedIn?.robloxUsername ? `@${signedIn.robloxUsername}` : "—"}</strong></li>
            <li><span>Acting OIC Status</span><strong>{signedIn?.isActingOic ? "Active OIC Delegation" : "Standard"}</strong></li>
          </ul>
        </article>

        <article className="bento-panel bento-span-lg">
          <span className="form-kicker">2 & 3. SYSTEM ROLES & OFFICIAL POSITION</span>
          <h3>{signedIn?.position?.officialTitle ?? "No Official Organizational Position"}</h3>
          <ul className="bento-count-list">
            <li><span>Official Position</span><strong>{signedIn?.position?.officialTitle ?? "Unassigned"}</strong></li>
            <li><span>Office Assignment</span><strong>{signedIn?.officeCode ? INSTITUTIONAL_OFFICE_NAMES[signedIn.officeCode] : "None / Candidate"}</strong></li>
            <li><span>System Roles</span><strong>{signedIn?.roles.map((r) => r.replaceAll("_", " ")).join(", ") || "—"}</strong></li>
          </ul>
        </article>

        <article className="bento-panel bento-span-lg">
          <span className="form-kicker">4. AUTHORIZED DASHBOARDS</span>
          <h3>Available Institutional Workspaces</h3>
          <div className="bento-list-stack">
            {(signedIn?.dashboards ?? []).map((id) => {
              const desc = DASHBOARD_REGISTRY[id];
              return (
                <Link key={id} href={desc.route} className="bento-record-row">
                  <div>
                    <strong>{desc.label}</strong>
                    <small>{desc.description}</small>
                  </div>
                  <Icon name="arrow" />
                </Link>
              );
            })}
          </div>
        </article>

        <article className="bento-panel bento-span-lg">
          <span className="form-kicker">5. EFFECTIVE SYSTEM PERMISSIONS</span>
          <h3>Backend-Enforced Grants</h3>
          {signedIn && signedIn.permissions.length > 0 ? (
            <div className="bento-tag-cloud">
              {signedIn.permissions.map((perm) => (
                <span key={perm} className="status-pill">{perm}</span>
              ))}
            </div>
          ) : (
            <p className="bento-empty-note">Self-service candidate access only (isolated to your personal records).</p>
          )}
          {signedIn && signedIn.deniedPermissions.length > 0 && (
            <p className="bento-empty-note">
              Individual restrictions active: {signedIn.deniedPermissions.join(", ")}
            </p>
          )}
        </article>
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>ACCOUNT SETTINGS</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
