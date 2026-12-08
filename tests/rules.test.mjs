// Checks the security rules against the local Firebase emulators (nothing touches the real project).
// Run from the repo root:  npx firebase-tools emulators:exec --only firestore,storage "node tests/rules.test.mjs"
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, addDoc, updateDoc, collection, getDocs, serverTimestamp, writeBatch, Timestamp } from "firebase/firestore";
import { ref, uploadString, getBytes } from "firebase/storage";

const env = await initializeTestEnvironment({
  projectId: "demo-case-tool",
  firestore: { rules: readFileSync("firestore.rules", "utf8") },
  storage: { rules: readFileSync("storage.rules", "utf8") },
});
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "allowed/ok@example.com"), { note: "approved" });
  await setDoc(doc(ctx.firestore(), "logins/old"), { email: "ok@example.com" });
  await uploadString(ref(ctx.storage(), "x.txt"), "secret");
});

const pw = (email) => ({ email, firebase: { sign_in_provider: "password" } });
const anon = env.unauthenticatedContext().firestore();
const approved = env.authenticatedContext("u1", pw("OK@example.com")).firestore();
const stranger = env.authenticatedContext("u2", pw("stranger@example.com")).firestore();
const google = env.authenticatedContext("u3", { email: "ok@example.com", firebase: { sign_in_provider: "google.com" } }).firestore();
const anonymousAuth = env.authenticatedContext("u4", { firebase: { sign_in_provider: "anonymous" } }).firestore();
const login = (email) => ({ email, name: "", at: serverTimestamp(), device: "מחשב" });

let n = 0;
async function check(name, p) { await p; n++; console.log("ok -", name); }

// not signed in: nothing
await check("signed out: cannot read allowlist", assertFails(getDoc(doc(anon, "allowed/ok@example.com"))));
await check("signed out: cannot list allowlist", assertFails(getDocs(collection(anon, "allowed"))));
await check("signed out: cannot add self to allowlist", assertFails(setDoc(doc(anon, "allowed/me@example.com"), {})));
await check("signed out: cannot write log", assertFails(addDoc(collection(anon, "logins"), login("ok@example.com"))));
await check("signed out: cannot read log", assertFails(getDocs(collection(anon, "logins"))));
await check("signed out: cannot write other collections", assertFails(setDoc(doc(anon, "cases/1"), { a: 1 })));

// signed in but not approved: nothing except learning that they are not approved
await check("stranger: own allowlist check returns 'not there'", assertSucceeds(getDoc(doc(stranger, "allowed/stranger@example.com"))));
await check("stranger: cannot read someone else's entry", assertFails(getDoc(doc(stranger, "allowed/ok@example.com"))));
await check("stranger: cannot list allowlist", assertFails(getDocs(collection(stranger, "allowed"))));
await check("stranger: cannot add self to allowlist", assertFails(setDoc(doc(stranger, "allowed/stranger@example.com"), {})));
await check("stranger: cannot write log", assertFails(addDoc(collection(stranger, "logins"), login("stranger@example.com"))));
await check("stranger: cannot read log", assertFails(getDoc(doc(stranger, "logins/old"))));
await check("stranger: cannot write other collections", assertFails(setDoc(doc(stranger, "cases/1"), { a: 1 })));

// approved email, but signed in with Google or anonymously: refused
await check("google session: cannot read allowlist", assertFails(getDoc(doc(google, "allowed/ok@example.com"))));
await check("google session: cannot write log", assertFails(addDoc(collection(google, "logins"), login("ok@example.com"))));
await check("anonymous session: refused", assertFails(getDoc(doc(anonymousAuth, "allowed/ok@example.com"))));

// approved user: only what the app needs
const mine = await getDoc(doc(approved, "allowed/ok@example.com"));
assert.equal(mine.exists(), true); n++; console.log("ok - approved: own allowlist entry is found");
await check("approved: can log own entry", assertSucceeds(addDoc(collection(approved, "logins"), login("ok@example.com"))));
await check("approved: cannot log as someone else", assertFails(addDoc(collection(approved, "logins"), login("other@example.com"))));
await check("approved: cannot add extra fields to log", assertFails(addDoc(collection(approved, "logins"), { ...login("ok@example.com"), x: 1 })));
await check("approved: cannot read log", assertFails(getDoc(doc(approved, "logins/old"))));
await check("approved: cannot change allowlist", assertFails(setDoc(doc(approved, "allowed/friend@example.com"), {})));
await check("approved: cannot remove from allowlist", assertFails(deleteDoc(doc(approved, "allowed/ok@example.com"))));
await check("approved: cannot list allowlist", assertFails(getDocs(collection(approved, "allowed"))));
await check("approved: cannot write other collections", assertFails(setDoc(doc(approved, "cases/1"), { a: 1 })));

// ---------- personal links (same flow as the herbs app) ----------
const ADMIN = { email: "golangabrielf@gmail.com", email_verified: true, firebase: { sign_in_provider: "google.com" } };
const inFuture = (ms = 864e5) => Timestamp.fromMillis(Date.now() + ms);
const invite = (extra = {}) => ({ name: "דנה", days: 14, createdAt: Timestamp.now(), expiresAt: inFuture(), locked: false, deviceUid: null, claimedAt: null, lastSeen: null, email: "dana@gmail.com", ...extra });
async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const c of ["invites", "devices", "bindings"]) for (const d of (await getDocs(collection(db, c))).docs) await deleteDoc(d.ref);
    await setDoc(doc(db, "invites/FREE1"), invite());
    await setDoc(doc(db, "invites/LOCKED"), invite({ locked: true }));
    await setDoc(doc(db, "invites/OLD"), invite({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) }));
    await setDoc(doc(db, "invites/TAKEN"), invite({ deviceUid: "dev1", claimedAt: Timestamp.fromMillis(Date.now() - 36e5) }));
    await setDoc(doc(db, "devices/dev1"), { code: "TAKEN", at: Timestamp.now() });
    await setDoc(doc(db, "invites/FRESH"), invite({ deviceUid: "dev2", claimedAt: Timestamp.fromMillis(Date.now() - 6e4) }));
    await setDoc(doc(db, "invites/NOMAIL"), invite({ email: null }));
    for (const u of ["u1", "other", "dev2b", "a", "b", "c", "pend"]) await setDoc(doc(db, "bindings", u), { email: "dana@gmail.com", at: Timestamp.now() });
    await setDoc(doc(db, "bindings/david"), { email: "david@gmail.com", at: Timestamp.now() });
  });
}
const anonDev = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();
const googleAs = (email, uid = "g-" + email) => env.authenticatedContext(uid, { email, email_verified: true, firebase: { sign_in_provider: "google.com" } }).firestore();
const adminDb = () => env.authenticatedContext("admin", ADMIN).firestore();
const gate = (db) => getDoc(doc(db, "gate/check"));
const claim = (db, uid, code, fresh = true, info = "iPhone · Safari") => {
  const b = writeBatch(db);
  b.update(doc(db, "invites", code), fresh ? { deviceUid: uid, claimedAt: serverTimestamp(), lastSeen: serverTimestamp(), deviceInfo: info }
    : { deviceUid: uid, lastSeen: serverTimestamp(), deviceInfo: info });
  b.set(doc(db, "devices", uid), { code, at: serverTimestamp() });
  return b.commit();
};

await seed();
await check("link: signed out cannot pass the gate", assertFails(gate(anon)));
await check("link: anonymous device without a code cannot pass the gate", assertFails(gate(anonDev("x"))));
await check("link: old password account cannot pass the new gate", assertFails(gate(approved)));
await check("link: device with Gmail proof claims a free code", assertSucceeds(claim(anonDev("u1"), "u1", "FREE1")));
await check("link: ...and then passes the gate", assertSucceeds(gate(anonDev("u1"))));
await seed();
await check("link: no Gmail proof cannot claim", assertFails(claim(anonDev("nobind"), "nobind", "FREE1")));
await check("link: proof of another Gmail cannot claim", assertFails(claim(anonDev("david"), "david", "FREE1")));
await check("link: code without Gmail cannot be claimed", assertFails(claim(anonDev("u1"), "u1", "NOMAIL")));
await check("link: device description is limited in size", assertFails(claim(anonDev("u1"), "u1", "FREE1", true, "x".repeat(200))));
await check("proof: only with the real signed-in Google email", assertSucceeds(setDoc(doc(googleAs("dana@gmail.com"), "bindings/newdev"), { email: "dana@gmail.com", at: serverTimestamp() })));
await check("proof: another Google account cannot write it", assertFails(setDoc(doc(googleAs("david@gmail.com"), "bindings/newdev2"), { email: "dana@gmail.com", at: serverTimestamp() })));
await check("proof: an anonymous device cannot write it", assertFails(setDoc(doc(anonDev("newdev3"), "bindings/newdev3"), { email: "dana@gmail.com", at: serverTimestamp() })));
await check("second device after 30 min: cannot claim", assertFails(claim(anonDev("other"), "other", "TAKEN")));
await check("second device after 30 min: cannot move", assertFails(claim(anonDev("other"), "other", "TAKEN", false)));
await check("second device: can ask for approval", assertSucceeds(updateDoc(doc(anonDev("other"), "invites/TAKEN"), { pendingUid: "other", pendingAt: serverTimestamp(), pendingInfo: "Android · Chrome" })));
await check("second device: still no gate", assertFails(gate(anonDev("other"))));
await check("first device keeps working", assertSucceeds(gate(anonDev("dev1"))));
await check("request: not in someone else's name", assertFails(updateDoc(doc(anonDev("other"), "invites/TAKEN"), { pendingUid: "someone", pendingAt: serverTimestamp(), pendingInfo: "x" })));
await check("request: not without the right Gmail proof", assertFails(updateDoc(doc(anonDev("david"), "invites/TAKEN"), { pendingUid: "david", pendingAt: serverTimestamp(), pendingInfo: "x" })));
await check("within 30 min: free move with Gmail proof", assertSucceeds(claim(anonDev("dev2b"), "dev2b", "FRESH", false)));
await check("within 30 min: not with another Gmail", assertFails(claim(anonDev("david"), "david", "FRESH", false)));
await check("wrong Gmail attempt is logged, in its own name only", assertSucceeds(updateDoc(doc(googleAs("david@gmail.com"), "invites/TAKEN"), { wrongEmail: "david@gmail.com", wrongAt: serverTimestamp() })));
await check("wrong Gmail attempt cannot fake the email", assertFails(updateDoc(doc(googleAs("david@gmail.com"), "invites/TAKEN"), { wrongEmail: "x@gmail.com", wrongAt: serverTimestamp() })));
await check("wrong Gmail attempt cannot unlock or change other fields", assertFails(updateDoc(doc(googleAs("david@gmail.com"), "invites/TAKEN"), { wrongEmail: "david@gmail.com", wrongAt: serverTimestamp(), locked: true })));
await check("device updates last entry only", assertSucceeds(updateDoc(doc(anonDev("dev1"), "invites/TAKEN"), { lastSeen: serverTimestamp() })));
await check("device cannot extend itself", assertFails(updateDoc(doc(anonDev("dev1"), "invites/TAKEN"), { expiresAt: inFuture(1e10) })));
await check("device cannot change its Gmail", assertFails(updateDoc(doc(anonDev("dev1"), "invites/TAKEN"), { email: "evil@gmail.com" })));
await check("device cannot create a code or list codes", assertFails(setDoc(doc(anonDev("dev1"), "invites/MINE"), invite())));
await check("device cannot list codes", assertFails(getDocs(collection(anonDev("dev1"), "invites"))));
await check("device cannot delete a code", assertFails(deleteDoc(doc(anonDev("dev1"), "invites/TAKEN"))));
await check("device cannot point itself at someone's code", assertFails(setDoc(doc(anonDev("evil"), "devices/evil"), { code: "TAKEN", at: serverTimestamp() })));
await check("locked code cannot be claimed", assertFails(claim(anonDev("a"), "a", "LOCKED")));
await check("expired code cannot be claimed", assertFails(claim(anonDev("b"), "b", "OLD")));
await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "invites/TAKEN"), { locked: true }));
await check("locked after claim: gate closed", assertFails(gate(anonDev("dev1"))));
await check("locked after claim: can still read own code (to show the message)", assertSucceeds(getDoc(doc(anonDev("dev1"), "invites/TAKEN"))));
await seed();
await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "invites/TAKEN"), { expiresAt: Timestamp.fromMillis(Date.now() - 1) }));
await check("expired after claim: gate closed", assertFails(gate(anonDev("dev1"))));
await seed();
{
  const adm = adminDb(), b = writeBatch(adm);
  b.update(doc(adm, "invites/TAKEN"), { deviceUid: "pend", deviceInfo: "Android", pendingUid: null, pendingAt: null, pendingInfo: null });
  b.set(doc(adm, "devices/pend"), { code: "TAKEN", at: serverTimestamp() });
  await check("admin approves a new device", assertSucceeds(b.commit()));
  await check("approved device passes the gate", assertSucceeds(gate(anonDev("pend"))));
  await check("previous device loses access", assertFails(gate(anonDev("dev1"))));
}
await check("admin: passes the gate", assertSucceeds(gate(adminDb())));
await check("admin: lists codes", assertSucceeds(getDocs(collection(adminDb(), "invites"))));
await check("admin: creates a code", assertSucceeds(setDoc(doc(adminDb(), "invites/NEW"), invite())));
await check("admin: changes a code", assertSucceeds(updateDoc(doc(adminDb(), "invites/NEW"), { locked: true, deviceUid: null, email: "new@gmail.com" })));
await check("admin: deletes a code", assertSucceeds(deleteDoc(doc(adminDb(), "invites/NEW"))));
await check("another Google account is not admin", assertFails(getDocs(collection(googleAs("someone@gmail.com"), "invites"))));
await check("admin email with a password is not admin", assertFails(getDocs(collection(env.authenticatedContext("p", { ...ADMIN, firebase: { sign_in_provider: "password" } }).firestore(), "invites"))));
await check("admin email not verified is not admin", assertFails(getDocs(collection(env.authenticatedContext("q", { ...ADMIN, email_verified: false }).firestore(), "invites"))));

// storage: closed to everyone
const sAnon = env.unauthenticatedContext().storage(), sOk = env.authenticatedContext("u1", pw("ok@example.com")).storage();
await check("storage: signed out cannot read", assertFails(getBytes(ref(sAnon, "x.txt"))));
await check("storage: signed out cannot upload", assertFails(uploadString(ref(sAnon, "y.txt"), "a")));
await check("storage: approved cannot read", assertFails(getBytes(ref(sOk, "x.txt"))));
await check("storage: approved cannot upload", assertFails(uploadString(ref(sOk, "y.txt"), "a")));

await env.cleanup();
console.log(`\nall ${n} checks passed`);
