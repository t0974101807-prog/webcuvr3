# Payroll payslips and references

## Saved payslips

Saved monthly payrolls are snapshots. Reading a payroll no longer replaces its saved
salary, allowances, bonus, insurance, tax, or net pay with current profile/evaluation
values. HR changes a snapshot by explicitly saving the payroll again. Rows not yet
recorded remain virtual estimates and cannot be exported or emailed as payslips.

The payroll view can export one saved payslip or a multi-page PDF for the current
month and filters. PDFs render in the browser to preserve Vietnamese text and use the
values returned for the saved payroll record. The detail view also displays stored
insurance and tax values rather than recalculating a bracket breakdown that is not
stored in the record.

Email delivery is manual and finance-permission protected. The server looks up the
employee's registered email address and composes the email from the saved payroll
record (it does not accept payroll values or attachments from the client). Configure
a shared Mail Center account as the system default, or use the existing
`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and optional
`SMTP_FROM` environment settings as a fallback. Mail Center credentials require
`AI_SECRETS_ENCRYPTION_KEY`. Tests must not send email to real recipients.

## Gross–Net estimator

The estimator is informational, does not persist data, and reuses the payroll
calculation assumptions already in the application. It is not authoritative legal or
tax guidance. Confirm applicable rates and deductions against current official
Vietnamese regulations before making payroll decisions.

## External reference catalog

The UI catalog links to the community projects supplied for review. It does not import
their source code. Repository maturity, jurisdiction, security, and license terms are
not guaranteed; verify them before adoption. In particular, third-party calculators
are references only and do not replace the application's payroll engine or official
legal sources.
