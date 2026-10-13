import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import firebaseConfig from "../firebase-applet-config.json";

const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || firebaseConfig.projectId;
const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
const localAdcPath = path.join(os.homedir(), ".config", "gcloud", "application_default_credentials.json");
const hasWorkloadIdentity = Boolean(process.env.K_SERVICE || process.env.KUBERNETES_SERVICE_HOST);
const hasCredentials = credentialPath
  ? fs.existsSync(path.resolve(credentialPath))
  : hasWorkloadIdentity || fs.existsSync(localAdcPath);

let firestore: Firestore | null = null;
let unavailableReason: string | null = null;

if (hasCredentials) {
  try {
    const app = getApps().find(candidate => candidate.name === "legal-os-admin") || initializeApp({
      credential: applicationDefault(),
      projectId,
    }, "legal-os-admin");
    firestore = firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch {
    unavailableReason = "Firebase Admin initialization failed; configure Application Default Credentials.";
    console.error(`[Firestore Admin] ${unavailableReason}`);
  }
} else {
  unavailableReason = "Firebase Admin credentials are not configured; SQLite remains the active data store.";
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
