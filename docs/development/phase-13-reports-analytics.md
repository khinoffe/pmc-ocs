# Phase 13 — Reports and Analytics

## Delivered in this increment
- Permission-protected command overview metrics.
- Recruitment cycle and application-status reporting.
- Academic program, subject, grade-entry, and average-score metrics.
- Restricted discipline case, severity, and appeal summaries.
- Logistics inventory totals, reorder alerts, and movement summaries.
- Department personnel distribution.
- CSV exports for each report suite.
- Print-friendly dashboard layout; browser print supports Save as PDF.
- Granular report permissions for recruitment, academics, discipline, logistics, and personnel.

## Access control
- `reports.read`: high-level academy overview.
- `reports.recruitment.read`: recruitment and admissions reports.
- `reports.academics.read`: academic performance reports.
- `reports.discipline.read`: restricted disciplinary analytics.
- `reports.logistics.read`: logistics and inventory reports.
- `reports.personnel.read`: staff and department performance.

The API applies permission checks on report data and export endpoints. Run the role/permission seed after deployment to provision the new permissions.

## Validation still required
- Run Prisma generation/validation and API/web typechecks and builds.
- Run unit and integration tests.
- Verify each role sees only its permitted report suites.
- Verify CSV downloads and browser Print / Save PDF on desktop and mobile.
- Confirm report totals against known seeded records before production use.
