import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import firebaseConfig from "../firebase-applet-config.json";

const stagingProjectId = process.env.FIRESTORE_STAGING_PROJECT_ID?.trim();
const stagingDatabaseId = process.env.FIRESTORE_STAGING_DATABASE_ID?.trim();
const stagingConfigured = Boolean(stagingProjectId || stagingDatabaseId);
if (stagingConfigured && (!stagingProjectId || !stagingDatabaseId)) {
  throw new Error("Both FIRESTORE_STAGING_PROJECT_ID and FIRESTORE_STAGING_DATABASE_ID are required to target staging.");
}
if (stagingConfigured && process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error("Staging Firestore configuration cannot be combined with FIRESTORE_EMULATOR_HOST.");
}
if (
  stagingProjectId === firebaseConfig.projectId
  && process.env.FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT !== "true"
) {
  throw new Error("The staging project matches the app's primary project. Set FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true only after confirming this project is staging.");
}

const projectId = stagingProjectId
  || process.env.GOOGLE_CLOUD_PROJECT
  || process.env.GCLOUD_PROJECT
  || process.env.GCP_PROJECT
  || firebaseConfig.projectId;
const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
const localAdcPath = path.join(os.homedir(), ".config", "gcloud", "application_default_credentials.json");
const hasWorkloadIdentity = Boolean(process.env.K_SERVICE || process.env.KUBERNETES_SERVICE_HOST);
const hasCredentials = credentialPath
  ? process.env.APP_MODE !== "simulation" && fs.existsSync(path.resolve(credentialPath))
  : process.env.APP_MODE !== "simulation" && (hasWorkloadIdentity || fs.existsSync(localAdcPath) || Boolean(process.env.FIRESTORE_EMULATOR_HOST));

let firestore: Firestore | null = null;
let unavailableReason: string | null = null;

if (hasCredentials) {
  try {
    const app = getApps().find(candidate => candidate.name === "legal-os-admin") || initializeApp({
      credential: applicationDefault(),
      projectId,
    }, "legal-os-admin");
    const databaseId = stagingDatabaseId || firebaseConfig.firestoreDatabaseId;
    firestore = databaseId
      ? getFirestore(app, databaseId)
      : getFirestore(app);
  } catch {
    unavailableReason = "Firebase Admin initialization failed; configure Application Default Credentials.";
    console.error(`[Firestore Admin] ${unavailableReason}`);
  }
} else {
  unavailableReason = process.env.APP_MODE === "simulation"
    ? "Firebase Admin is disabled in simulation mode; simulated state remains local."
    : "Firebase Admin credentials are not configured; SQLite remains the active data store.";
  console.warn(`[Firestore Admin] ${unavailableReason}`);
}

export function getAdminFirestore(): Firestore | null {
  return firestore;
}

export function getAdminFirestoreStatus() {
  return {
    available: Boolean(firestore),
    unavailableReason,
  };
}
