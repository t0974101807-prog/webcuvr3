import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import {
  CollectionReference,
  DocumentReference,
  Firestore,
  Query,
  getFirestore
} from "firebase-admin/firestore";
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
if (stagingProjectId === firebaseConfig.projectId && process.env.FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT !== "true") {
  throw new Error("The staging project matches the app's primary project. Set FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true only after confirming this project is staging.");
}

const appName = "anh-duong-server";
const app = getApps().find((registeredApp) => registeredApp.name === appName) ?? initializeApp({
  credential: applicationDefault(),
  projectId: stagingProjectId || process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || firebaseConfig.projectId
}, appName);

export const firestoreDb: Firestore = stagingDatabaseId
  ? getFirestore(app, stagingDatabaseId)
  : firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

type QueryConstraint =
  | { type: "limit"; count: number }
  | { type: "orderBy"; field: string; direction: "asc" | "desc" };

export function collection(database: Firestore, path: string): CollectionReference {
  return database.collection(path);
}

export function doc(database: Firestore, collectionPath: string, documentId: string): DocumentReference {
  return database.collection(collectionPath).doc(documentId);
}

export function query(reference: Query, ...constraints: QueryConstraint[]): Query {
  return constraints.reduce((result, constraint) => {
    if (constraint.type === "limit") return result.limit(constraint.count);
    return result.orderBy(constraint.field, constraint.direction);
  }, reference);
}

export function limit(count: number): QueryConstraint {
  return { type: "limit", count };
}

export function orderBy(field: string, direction: "asc" | "desc" = "asc"): QueryConstraint {
  return { type: "orderBy", field, direction };
}

export function getDocs(reference: Query | CollectionReference) {
  return reference.get();
}

export function getDoc(reference: DocumentReference) {
  return reference.get();
}

export function setDoc(reference: DocumentReference, value: Record<string, unknown>) {
  return reference.set(value);
}

export function deleteDoc(reference: DocumentReference) {
  return reference.delete();
}

export function onSnapshot(
  reference: Query | CollectionReference,
  onNext: (snapshot: FirebaseFirestore.QuerySnapshot) => void,
  onError?: (error: Error) => void
) {
  return reference.onSnapshot(onNext, onError);
}
