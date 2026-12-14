# Database Design

The initial relational model will be introduced after the application modules and policy inputs are reviewed.

Expected domains include:
- Accounts, roles, permissions, and sessions
- Applicants and applications
- Examination invitations, attempts, question bank, and answers
- Interviews, evaluations, and selection decisions
- Cadets, batches, phases, subjects, and class sessions
- Attendance, assessments, grades, and progression approvals
- Disciplinary cases, evidence metadata, responses, decisions, and appeals
- Notifications, documents, audit events, and settings

Do not create production migrations from illustrative policy assumptions. The first Prisma schema should use approved requirements and explicit relations, constraints, and indexes.
