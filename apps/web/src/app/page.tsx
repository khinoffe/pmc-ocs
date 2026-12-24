import { APPLICATION_STATUSES, PLATFORM_NAME } from "@pmc-ocs/shared";

const PLANNED_MODULES = [
  "Identity and access",
  "Public content",
  "Recruitment and applications",
  "Applicant screening and examination",
  "Interviews and selection board",
  "Cadet registry and COR",
  "Training batches, phases, subjects, and sessions",
  "Attendance",
  "Assessments and question bank",
  "Gradebook and evaluation",
  "Disciplinary cases",
  "Notifications",
  "Reports and analytics",
  "Audit and platform settings"
] as const;

const IMPLEMENTATION_PRINCIPLES = [
  "Use Roblox User ID as the stable platform identifier; usernames can change.",
  "Collect only information needed for the roleplay workflow. Do not collect real-world sensitive personal data.",
  "Enforce permissions on the server/API, not only by hiding UI controls.",
  "Keep examination timing and scoring decisions server-controlled.",
  "Preserve audit history for important admissions, registration, grading, and disciplinary decisions.",
  "Treat allegations as unproven until the authorized review process is complete.",
  "Do not claim that browser fullscreen or tab-switch detection can prevent cheating completely.",
  "Organization-specific rules, curriculum, grades, and admission standards require approval from authorized leadership."
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <header className="border-b border-slate-200 pb-8">
        <p className="text-sm font-medium text-slate-600">
          Phase 1 — System Foundation and Architecture
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {PLATFORM_NAME}
        </h1>
        <p className="mt-4 max-w-3xl text-base text-slate-700">
          A web-based management platform concept for a Roblox military roleplay
          Officer Candidate School (OCS). This deployment renders the Phase 1
          repository baseline and shared contracts from{" "}
          <code className="rounded bg-slate-200 px-1.5 py-0.5 text-sm">
            @pmc-ocs/shared
          </code>
          .
        </p>
        <aside className="mt-6 border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <strong>Unofficial project notice:</strong> This is a
          community/roleplay software project. It is not an official Philippine
          government, Armed Forces of the Philippines, or Philippine Marine
          Corps system unless separately authorized by the relevant
          organization.
        </aside>
      </header>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900">
          Shared Application Status Contract
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Exported directly from <code>packages/shared/src/index.ts</code> (
          {APPLICATION_STATUSES.length} statuses).
        </p>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {APPLICATION_STATUSES.map((status) => (
            <li
              key={status}
              className="rounded border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800"
            >
              {status}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 grid gap-8 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Proposed API Module Boundaries
          </h2>
          <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
            {PLANNED_MODULES.map((moduleName) => (
              <li key={moduleName}>{moduleName}</li>
            ))}
          </ol>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Implementation Principles
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-700">
            {IMPLEMENTATION_PRINCIPLES.map((principle) => (
              <li key={principle}>{principle}</li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="mt-12 border-t border-slate-200 pt-6 text-sm text-slate-600">
        <p>
          Authentication, live admission workflows, database migrations, and the
          NestJS API are intentionally not implemented in Phase 1. See{" "}
          <code>docs/architecture/overview.md</code> and{" "}
          <code>docs/release/phase-20-integration-readiness.md</code> in the
          repository for documented scope and release gates.
        </p>
      </footer>
    </main>
  );
}
