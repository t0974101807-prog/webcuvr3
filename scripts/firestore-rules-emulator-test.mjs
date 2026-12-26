import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

const projectId = "demo-anh-duong-rbac";
const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const emulatorAddress = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const emulatorUrl = new URL(`http://${emulatorAddress}`);
if (!["127.0.0.1", "localhost", "[::1]", "::1"].includes(emulatorUrl.hostname) || !emulatorUrl.port) {
  throw new Error("FIRESTORE_EMULATOR_HOST must specify a loopback host and explicit port.");
}
const testEnv = await initializeTestEnvironment({
  projectId,
  firestore: {
    host: emulatorUrl.hostname.replace(/^\[|\]$/g, ""),
    port: Number(emulatorUrl.port),
    rules
  }
});

const user = (uid, role, additionalClaims = {}) => testEnv.authenticatedContext(uid, {
  role,
  accountType: "INTERNAL",
  ...additionalClaims
}).firestore();

try {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await setDoc(doc(firestore, "cases/assigned-case"), { id: "assigned-case", mainAssignee: "consultant.one" });
    await setDoc(doc(firestore, "cases/unassigned-case"), { id: "unassigned-case", mainAssignee: "someone.else" });
    await setDoc(doc(firestore, "cases/manager-assigned-case"), { id: "manager-assigned-case", mainAssignee: "manager.one" });
    await setDoc(doc(firestore, "cases/lawyer-assigned-case"), { id: "lawyer-assigned-case", mainAssignee: "lawyer.one" });
    await setDoc(doc(firestore, "payments/test-payment"), { id: "test-payment" });
    await setDoc(doc(firestore, "ai_providers/test-provider"), { id: "test-provider" });
    await setDoc(doc(firestore, "news/test-news"), { id: "test-news" });
    await setDoc(doc(firestore, "unknown_collection/test-doc"), { id: "test-doc" });
  });

  const anonymous = testEnv.unauthenticatedContext().firestore();
  const admin = user("admin-user", "admin");
  const director = user("director-user", "director");
  const deputyDirector = user("deputy-user", "deputyDirector");
  const accountant = user("accountant-user", "accountant");
  const manager = user("manager-user", "manager");
  const managerAssignee = user("manager-assignee", "manager", { username: "manager.one" });
  const lawyerAssignee = user("lawyer-assignee", "lawyer", { username: "lawyer.one" });
  const controller = user("controller-user", "controller");
  const consultant = user("consultant-user", "consultant", { username: "consultant.one" });
  const otherConsultant = user("other-consultant", "consultant", { username: "consultant.two" });
  const uploader = user("uploader-user", "uploader", { username: "uploader.one" });
  const editor = user("editor-user", "editor");

  await assertFails(getDoc(doc(anonymous, "cases/assigned-case")));
  await assertSucceeds(getDoc(doc(admin, "cases/assigned-case")));
  await assertSucceeds(getDoc(doc(consultant, "cases/assigned-case")));
  await assertFails(getDoc(doc(otherConsultant, "cases/assigned-case")));
  await assertFails(setDoc(doc(consultant, "cases/assigned-case"), { id: "assigned-case" }));
  await assertFails(setDoc(doc(uploader, "cases/assigned-case"), { id: "assigned-case" }));
  await assertSucceeds(getDoc(doc(managerAssignee, "cases/manager-assigned-case")));
  await assertFails(getDoc(doc(managerAssignee, "cases/unassigned-case")));
  await assertSucceeds(setDoc(doc(managerAssignee, "cases/manager-assigned-case"), {
    id: "manager-assigned-case",
    mainAssignee: "manager.one",
    status: "updated"
  }));
  await assertFails(setDoc(doc(managerAssignee, "cases/unassigned-case"), {
    id: "unassigned-case",
    mainAssignee: "someone.else",
    status: "updated"
  }));
  await assertSucceeds(getDoc(doc(lawyerAssignee, "cases/lawyer-assigned-case")));
  await assertFails(getDoc(doc(lawyerAssignee, "cases/unassigned-case")));

  await assertSucceeds(getDoc(doc(accountant, "payments/test-payment")));
  await assertFails(getDoc(doc(manager, "payments/test-payment")));
  await assertFails(getDoc(doc(deputyDirector, "payments/test-payment")));

  await assertSucceeds(getDoc(doc(director, "ai_providers/test-provider")));
  await assertFails(getDoc(doc(accountant, "ai_providers/test-provider")));
  await assertFails(getDoc(doc(controller, "ai_providers/test-provider")));

  await assertSucceeds(setDoc(doc(editor, "news/test-news"), { id: "test-news", title: "Updated" }));
  await assertFails(setDoc(doc(consultant, "news/test-news"), { id: "test-news", title: "Updated" }));
  await assertFails(getDoc(doc(admin, "unknown_collection/test-doc")));

  console.log("Firestore rules emulator checks passed (anonymous, assigned ERP, assigned edits, finance, AI admin, CMS, deny-by-default).");
} finally {
  await testEnv.cleanup();
}
