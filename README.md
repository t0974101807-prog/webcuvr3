<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/318bd8b3-e2fd-4fbe-9eaa-460933984da7

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Server-side Firestore access

Backend Firestore synchronization and system audit routes use the Firebase Admin SDK with Application Default Credentials. For local development, configure ADC for the Firebase project in `firebase-applet-config.json`; in hosted environments, attach a dedicated service account with the `Cloud Datastore User` (`roles/datastore.user`) role. Admin SDK requests bypass Firestore Security Rules, so keep this identity server-only and continue enforcing access through the authenticated API routes. Do not commit service-account keys.

To run the app against staging while retaining the existing local SQLite database, set `FIRESTORE_STAGING_PROJECT_ID` and `FIRESTORE_STAGING_DATABASE_ID` to the staging target, authenticate ADC as a staging-only service identity, and set `SQLITE_DB_PATH` to the absolute path of the intended local database (for example, the repository's `lawfirm.db`). Both staging variables are required together. If the confirmed staging project ID is also the app's configured primary project, additionally set `FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true`; this explicit opt-in is required in both the app and read-only verifier. Never set it unless the project has been independently confirmed as staging. Staging configuration cannot be combined with the Emulator. The app imports Firestore data into SQLite at startup and sends supported local changes back to the selected Firestore database. Back up the SQLite database before first startup because startup sync can replace local table contents. Never use production credentials for this workflow.

Initial synchronization imports Firestore data transactionally into SQLite and preserves local rows if a table import fails. It does not upload local rows when a Firestore collection is empty by default. For an intentional one-time migration to a verified empty Firestore database, set `FIRESTORE_INITIAL_LOCAL_UPLOAD=true` on the server; this uploads all local rows in each empty synchronized collection, so verify the project/database target and take a backup first, then unset the variable.

API traffic remains unavailable until initial synchronization and legacy migration finish. If Firestore is unavailable or synchronization fails, the service falls back to SQLite and reports `degraded` through `/health` and `/health/ready`. A legacy migration that completes with record mismatches is reported as `degraded`; an unexpected migration exception blocks API traffic and readiness reports `failed`. Health endpoints expose status categories only, not raw backend error details.

The approved ERP policy limits Head of Department, Manager, Prosecutor, Lawyer, and Legal Associate roles to assigned records. Head of Department, Manager, and Prosecutor no longer have global ERP edit rights; their existing assigned-record edit permission is retained. Lawyer and Legal Associate also retain their existing assigned-record edit permission.

Run `npm run test:firestore-rules` to start the local Firestore Emulator and verify access rules plus Admin SDK, SQLite import, outbox, and realtime synchronization. This uses an isolated demo project and temporary SQLite files; it requires Java but no Firebase credentials and does not access production.

In the staging runtime, set `FIRESTORE_STAGING_PROJECT_ID` and `FIRESTORE_STAGING_DATABASE_ID`, configure Application Default Credentials for the staging service identity, and run `npm run verify:firestore-staging`. The read-only check refuses to run against the Emulator or the Firebase project configured as the app's primary project; it verifies a Firestore document read without writing or displaying credential material. The app itself uses the same staging variables to route its Firestore reads and writes.
