<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/318bd8b3-e2fd-4fbe-9eaa-460933984da7

## Run Locally

**Prerequisites:**  Node.js

For the document registry's uploaded DOCX-to-PDF export, install LibreOffice on the server so `soffice` is available (or set `LIBREOFFICE_PATH`). Production deployments must also set `DOCUMENT_REGISTRY_VERIFY_BASE_URL` to the public ERP origin so the PDF verification QR points to the authenticated registry endpoint.

The document registry editor previews authored content with selectable font size, paper size, orientation, and margins. It can download preview DOCX/PDF files before registration; registered documents can download the authored Word/PDF, and uploaded source DOCX/PDF files remain separately available. New numbers use `<sequence>/<year>/<document-type>-ADL` (for example, `0001/2026/BBGHI-ADL`); ADL stands for Ánh Dương Law. Saving a document refreshes the list. Cancelled entries retain their number and audit history, and are hidden from the default list. Authorized staff can open an entry to request an edit or apply an approved edit; staff with cancellation permission can cancel it with a required reason.

1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Firestore validation

Run `npm run test:firestore-rules` to check Firestore Security Rules and the SQLite synchronization integration against the local Firestore Emulator. The integration test uses a temporary SQLite directory and a demo project ID; it requires Java and does not use production credentials.

For staging, set both `FIRESTORE_STAGING_PROJECT_ID` and `FIRESTORE_STAGING_DATABASE_ID` and authenticate Application Default Credentials as a staging-only service identity. The app refuses partial staging configuration and refuses to target the configured primary project unless `FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true` is explicitly set after independent confirmation. Staging configuration cannot be combined with `FIRESTORE_EMULATOR_HOST`. Run `npm run verify:firestore-staging` for a read-only connectivity check. Never use production credentials for staging validation.

## Repository Guides

- [Production release gate](RELEASE_CHECKLIST.md) — verified checks and blocked staging/production requirements.
- [VPS CI/CD deployment](docs/VPS-CI-CD.md) — GHCR publishing, protected deployment environments, secret configuration, and staging acceptance.
- [SQLite deployment](docs/SQLITE-DEPLOYMENT.md) — single-writer deployment, persistence, backups, and restore rehearsal.
- [Developer tooling](docs/DEVELOPER_TOOLING.md) — code review, security audit, project skills, and monitoring.
- [Beszel monitoring setup](docs/BESZEL_MONITORING.md) — optional local/host monitoring deployment.
- [LAN topology monitoring](docs/LAN-TOPOLOGY-MONITORING.md) — configure read-only SNMP device polling and local setup.
- [AI ecosystem integration fit](docs/AI-ECOSYSTEM-INTEGRATION.md) — integration boundaries and delivery safeguards.
