# CRM pipeline

The internal CRM tracks prospective legal clients separately from client accounts and ERP cases.

## Workflow

Leads move through `new`, `contacted`, `consultation`, `proposal`, `won`, and `lost`. Each lead has a responsible staff member, contact and service-interest details, notes, and an optional next follow-up time. Calls, emails, meetings, proposals, notes, and follow-ups are kept in an append-only activity timeline.

CRM does not provision customer login accounts or create legal cases. Users with `viewAllRecords` permission (and administrators) can link a lead to an existing customer account or ERP record; the link is stored on the lead and its stage becomes `won`.

## Access and API

All `/api/crm` routes require an authenticated internal account. Staff can list and manage their own leads. Roles with `viewAllRecords` can access the full pipeline and link existing entities. External customer and partner accounts are denied.

- `GET /api/crm/leads?q=&stage=` — search the visible pipeline
- `POST /api/crm/leads` — create a lead assigned to the current user
- `GET /api/crm/leads/:id` — read a lead and its recent activity
- `PATCH /api/crm/leads/:id` — update lead details or stage
- `POST /api/crm/leads/:id/activities` — append an interaction or follow-up
- `POST /api/crm/leads/:id/convert` — link an existing client or ERP case

Lead and activity data is stored in the local SQLite database. It is not synchronized to Firestore.
