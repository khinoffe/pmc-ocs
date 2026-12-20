# COR automation

## Enrollment behavior
When an accepted application is enrolled through `POST /api/v1/cadets/enroll`, the API creates the cadet record and a COR certificate in the same database transaction. The certificate snapshots the first active phase and its active subjects from the academic program whose code matches the application's program or course code. The snapshot preserves the issued document even if the live curriculum changes later.

The seed process creates these programs with six phases each: BMS, BML, BNS, MMS, MML, MNS, DMS, DML, and DNS. Subject records are intentionally maintained by Academics/Registrar staff; do not invent a curriculum. Add the phase subjects before enrolling candidates if the issued COR must list a complete academic load.

## Cadet access
- `GET /api/v1/cadets/me/cor` returns the authenticated cadet's latest active COR.
- `/candidate/cor` displays the COR and supports browser Print / Save as PDF.
- `GET /api/v1/cor/verify/:code` is public and returns a limited verification record.
- `/cor/verify` accepts a scanned/typed Code 39 value; `/cor/verify/:code` displays its verification result.

The Code 39 barcode encodes the certificate verification code. A scanner returns that code; enter it at the public verification page to check the live registry status.

## Email configuration
Configure the API environment:
- `RESEND_API_KEY`
- `MAIL_FROM`
- `WEB_URL` (preferred) or `APP_URL`, set to the public website origin

After enrollment, the API sends a confirmation email with Cadet ID, program, course, phase, and an authenticated COR link. The COR can be printed or saved as an A4 PDF from the cadet portal. This version links to the COR; it does not attach a PDF binary to the email. If delivery fails, enrollment and COR issuance remain committed, the API response reports `emailSent: false`, and an audit event records the delivery failure.

## Operational checks
1. Run Prisma migrations and the seed script.
2. Create the real subject catalog for each program phase.
3. Confirm the cadet account has a deliverable email address.
4. Confirm `WEB_URL`, `MAIL_FROM`, and `RESEND_API_KEY` are configured.
5. Enroll a test accepted applicant.
6. Confirm a certificate is created, email is received, COR page loads, print output is A4, and barcode lookup returns VALID.
7. Revoke or deactivate a cadet only through the authorized status workflow; public verification reflects the cadet's active status.
