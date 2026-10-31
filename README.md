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
2. Run the app:
   `npm run dev`

The local development command uses the canonical URL `http://localhost:3000`
(requests to `127.0.0.1:3000` are redirected there so browser session cookies
stay on one host) and stores its SQLite database and private first-run
credentials under the ignored `.local-data/` directory. The first run prints
the `admin` password once; subsequent runs reuse the same database and
password. Keep `.local-data/` if you want to retain local accounts and data.
This local profile disables AI, Firestore synchronization, and MQTT by
default. It binds to loopback and is not reachable from other devices on the
LAN; use the approved deployment profile with a fixed DNS/IP, TLS, CORS, and
network controls for multi-device access.

To preview a production frontend on Vite's default `http://127.0.0.1:4173`,
keep the local API running with `npm run dev`, then build and preview the
frontend in a separate terminal:

```sh
npx vite build --outDir /tmp/anh-duong-law-preview
npx vite preview --outDir /tmp/anh-duong-law-preview --host 127.0.0.1 --port 4173 --strictPort
```

The preview proxies API, uploads, health checks, and Socket.IO traffic to the
local API on port 3000. Login state is stored per browser origin, so signing in
on `127.0.0.1:4173` is separate from signing in on `localhost:3000`.

## Firestore validation

Run `npm run test:firestore-rules` to check Firestore Security Rules and the SQLite synchronization integration against the local Firestore Emulator. The integration test uses a temporary SQLite directory and a demo project ID; it requires Java and does not use production credentials.

For staging, set both `FIRESTORE_STAGING_PROJECT_ID` and `FIRESTORE_STAGING_DATABASE_ID` and authenticate Application Default Credentials as a staging-only service identity. The app refuses partial staging configuration and refuses to target the configured primary project unless `FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true` is explicitly set after independent confirmation. Staging configuration cannot be combined with `FIRESTORE_EMULATOR_HOST`. Run `npm run verify:firestore-staging` for a read-only connectivity check. Never use production credentials for staging validation.

## Repository Guides

- [Production release gate](RELEASE_CHECKLIST.md) — verified checks and blocked staging/production requirements.
- [VPS CI/CD deployment](docs/VPS-CI-CD.md) — GHCR publishing, protected deployment environments, secret configuration, and staging acceptance.
- [SQLite deployment](docs/SQLITE-DEPLOYMENT.md) — single-writer deployment, persistence, backups, and restore rehearsal.
- [Developer tooling](docs/DEVELOPER_TOOLING.md) — code review, security audit, project skills, and monitoring.
- [Release management and data analysis](docs/RELEASE-MANAGEMENT-AND-DATA-ANALYSIS.md) — protected administrator deploy flow and browser-local CSV/XLSX chart/FFT limitations.
- [Case assignment](docs/CASE-ASSIGNMENT.md) — fair round-robin assignment of selected cases to lawyers and legal specialists.
- [Case receipt](docs/CASE-RECEIPT.md) — create, edit, print, and export an A4 client receipt after a legal-service contract is signed.
- [Company culture](docs/COMPANY-CULTURE.md) — administrator-managed public company principles and culture page.
- [Beszel monitoring setup](docs/BESZEL_MONITORING.md) — optional local/host monitoring deployment.
- [LAN topology monitoring](docs/LAN-TOPOLOGY-MONITORING.md) — configure read-only SNMP device polling and local setup.
- [AI ecosystem integration fit](docs/AI-ECOSYSTEM-INTEGRATION.md) — integration boundaries and delivery safeguards.
