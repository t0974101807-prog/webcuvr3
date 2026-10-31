import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import firebaseConfig from "../firebase-applet-config.json";

const stagingProjectId = process.env.FIRESTORE_STAGING_PROJECT_ID?.trim();
const stagingDatabaseId = process.env.FIRESTORE_STAGING_DATABASE_ID?.trim();

if (process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error("Staging verification refuses to run against a Firestore Emulator.");
}
if (!stagingProjectId || !stagingDatabaseId) {
  throw new Error("Set FIRESTORE_STAGING_PROJECT_ID and FIRESTORE_STAGING_DATABASE_ID in the staging environment.");
}
if (stagingProjectId === firebaseConfig.projectId && process.env.FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT !== "true") {
  throw new Error("The staging project matches the app's primary project. Set FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true only after confirming this project is staging.");
}

const appName = "anh-duong-staging-verification";
const app = getApps().find((registeredApp) => registeredApp.name === appName) ?? initializeApp({
  credential: applicationDefault(),
  projectId: stagingProjectId
}, appName);
const firestore = getFirestore(app, stagingDatabaseId);

try {
  await firestore.doc("__system_health__/staging-connectivity").get();
  console.log("Firestore staging verification passed: ADC authenticated and read access confirmed.");
  console.log(`Verified staging project "${stagingProjectId}" and database "${stagingDatabaseId}".`);
} catch (error) {
  console.error("Firestore staging verification failed. Confirm ADC and grant the staging service identity Firestore data access.");
  throw error;
} finally {
  await firestore.terminate();
  await app.delete();
}
