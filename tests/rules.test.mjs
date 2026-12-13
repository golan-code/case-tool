// Checks the security rules against the local Firebase emulators (nothing touches the real project).
// Run from the repo root:  npx firebase-tools emulators:exec --only firestore,storage "node tests/rules.test.mjs"
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, addDoc, updateDoc, collection, getDocs, serverTimestamp, writeBatch, Timestamp, deleteField } from "firebase/firestore";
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

// ---------- personal links (herbs-app flow, with a list of devices per user) ----------
const ADMIN = { email: "golangabrielf@gmail.com", email_verified: true, firebase: { sign_in_provider: "google.com" } };
const inFuture = (ms = 864e5) => Timestamp.fromMillis(Date.now() + ms);
const ago = (ms) => Timestamp.fromMillis(Date.now() - ms);
const invite = (extra = {}) => ({ name: "דנה", days: 14, createdAt: Timestamp.now(), expiresAt: inFuture(), locked: false, devices: {}, maxDevices: 2, lastSeen: null, email: "dana@gmail.com", ...extra });
async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const c of ["invites", "devices", "bindings"]) for (const d of (await getDocs(collection(db, c))).docs) await deleteDoc(d.ref);
    await setDoc(doc(db, "invites/FREE1"), invite());
    await setDoc(doc(db, "invites/LOCKED"), invite({ locked: true }));
    await setDoc(doc(db, "invites/OLD"), invite({ expiresAt: ago(1000) }));
    // one device registered an hour ago: one free place left
    await setDoc(doc(db, "invites/ONE"), invite({ devices: { dev1: { info: "Mac · Chrome", at: ago(36e5) } } }));
    // full: two devices registered an hour ago
    await setDoc(doc(db, "invites/FULL"), invite({ devices: { dev1: { info: "Mac · Chrome", at: ago(36e5) }, dev3: { info: "iPhone · Safari", at: ago(36e5) } } }));
    await setDoc(doc(db, "devices/dev1"), { code: "FULL", at: Timestamp.now() });
    await setDoc(doc(db, "devices/dev3"), { code: "FULL", at: Timestamp.now() });
    // full, but one device registered a minute ago (free move window)
    await setDoc(doc(db, "invites/FRESH"), invite({ devices: { dev1: { info: "Mac · Chrome", at: ago(36e5) }, dev2: { info: "iPhone · Safari", at: ago(6e4) } } }));
    // old format: a single deviceUid
    await setDoc(doc(db, "invites/LEGACY"), (({ devices, ...r }) => ({ ...r, deviceUid: "leg", claimedAt: ago(36e5) }))(invite()));
    await setDoc(doc(db, "devices/leg"), { code: "LEGACY", at: Timestamp.now() });
    await setDoc(doc(db, "invites/NOMAIL"), invite({ email: null }));
    for (const u of ["u1", "u2", "other", "dev2b", "a", "b", "pend", "dev1", "dev3"]) await setDoc(doc(db, "bindings", u), { email: "dana@gmail.com", at: Timestamp.now() });
    await setDoc(doc(db, "bindings/david"), { email: "david@gmail.com", at: Timestamp.now() });
  });
}
const anonDev = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();
const googleAs = (email, uid = "g-" + email) => env.authenticatedContext(uid, { email, email_verified: true, firebase: { sign_in_provider: "google.com" } }).firestore();
const adminDb = () => env.authenticatedContext("admin", ADMIN).firestore();
const gate = (db) => getDoc(doc(db, "gate/check"));
const entry = (info = "iPhone · Safari") => ({ info, at: serverTimestamp() });
// adds this device to the list (or, with from, moves the place of a device registered in the last 30 minutes)
const add = (db, uid, code, { from, info, extra } = {}) => {
  const b = writeBatch(db), upd = { [`devices.${uid}`]: entry(info), lastSeen: serverTimestamp(), ...(extra || {}) };
  if (from) { upd[`devices.${from}`] = deleteField(); upd.movedFrom = from; }
  b.update(doc(db, "invites", code), upd);
  b.set(doc(db, "devices", uid), { code, at: serverTimestamp() });
  return b.commit();
};

await seed();
await check("link: signed out cannot pass the gate", assertFails(gate(anon)));
await check("link: anonymous device without a code cannot pass the gate", assertFails(gate(anonDev("x"))));
await check("link: old password account cannot pass the new gate", assertFails(gate(approved)));
await check("link: first device with Gmail proof registers", assertSucceeds(add(anonDev("u1"), "u1", "FREE1")));
await check("link: ...and passes the gate", assertSucceeds(gate(anonDev("u1"))));
await check("link: second device registers too (limit 2)", assertSucceeds(add(anonDev("u2"), "u2", "FREE1", { info: "Mac · Chrome" })));
await check("link: ...and passes the gate", assertSucceeds(gate(anonDev("u2"))));
await check("link: first device still works", assertSucceeds(gate(anonDev("u1"))));
await check("link: third device is refused when the list is full", assertFails(add(anonDev("other"), "other", "FREE1")));
await check("link: third device can ask for approval", assertSucceeds(updateDoc(doc(anonDev("other"), "invites/FREE1"), { pendingUid: "other", pendingAt: serverTimestamp(), pendingInfo: "Android · Chrome" })));
await check("link: ...but does not pass the gate", assertFails(gate(anonDev("other"))));
await seed();
await check("link: no Gmail proof cannot register", assertFails(add(anonDev("nobind"), "nobind", "FREE1")));
await check("link: proof of another Gmail cannot register", assertFails(add(anonDev("david"), "david", "FREE1")));
await check("link: code without Gmail cannot be used", assertFails(add(anonDev("u1"), "u1", "NOMAIL")));
await check("link: device description is limited in size", assertFails(add(anonDev("u1"), "u1", "FREE1", { info: "x".repeat(200) })));
await check("link: cannot add another device's entry", assertFails(updateDoc(doc(anonDev("u1"), "invites/FREE1"), { "devices.zzz": entry(), lastSeen: serverTimestamp() })));
await check("link: cannot raise its own limit", assertFails(add(anonDev("u1"), "u1", "FULL", { extra: { maxDevices: 5 } })));
await check("link: one free place left is used", assertSucceeds(add(anonDev("u1"), "u1", "ONE")));
await check("link: full list, no move from an old device", assertFails(add(anonDev("other"), "other", "FULL", { from: "dev1" })));
await check("link: full list, move from a device of the last 30 min (Safari → home screen)", assertSucceeds(add(anonDev("dev2b"), "dev2b", "FRESH", { from: "dev2" })));
await check("link: ...new place passes the gate", assertSucceeds(gate(anonDev("dev2b"))));
await check("link: ...the replaced device does not", assertFails(gate(anonDev("dev2"))));
await check("link: move must not keep the old device", assertFails(add(anonDev("a"), "a", "FULL", { extra: { movedFrom: "dev3" } })));
await check("request: not in someone else's name", assertFails(updateDoc(doc(anonDev("other"), "invites/FULL"), { pendingUid: "someone", pendingAt: serverTimestamp(), pendingInfo: "x" })));
await check("request: not without the right Gmail proof", assertFails(updateDoc(doc(anonDev("david"), "invites/FULL"), { pendingUid: "david", pendingAt: serverTimestamp(), pendingInfo: "x" })));
await check("device leaves the list by itself (sign out and wipe)", assertSucceeds(updateDoc(doc(anonDev("dev3"), "invites/FULL"), { "devices.dev3": deleteField() })));
await check("device cannot remove another device", assertFails(updateDoc(doc(anonDev("dev1"), "invites/FULL"), { "devices.dev3": deleteField() })));
await seed();
await check("proof: only with the real signed-in Google email", assertSucceeds(setDoc(doc(googleAs("dana@gmail.com"), "bindings/newdev"), { email: "dana@gmail.com", at: serverTimestamp() })));
await check("proof: another Google account cannot write it", assertFails(setDoc(doc(googleAs("david@gmail.com"), "bindings/newdev2"), { email: "dana@gmail.com", at: serverTimestamp() })));
await check("proof: an anonymous device cannot write it", assertFails(setDoc(doc(anonDev("newdev3"), "bindings/newdev3"), { email: "dana@gmail.com", at: serverTimestamp() })));
await check("wrong Gmail attempt is logged, in its own name only", assertSucceeds(updateDoc(doc(googleAs("david@gmail.com"), "invites/FULL"), { wrongEmail: "david@gmail.com", wrongAt: serverTimestamp() })));
await check("wrong Gmail attempt cannot fake the email", assertFails(updateDoc(doc(googleAs("david@gmail.com"), "invites/FULL"), { wrongEmail: "x@gmail.com", wrongAt: serverTimestamp() })));
await check("wrong Gmail attempt cannot change other fields", assertFails(updateDoc(doc(googleAs("david@gmail.com"), "invites/FULL"), { wrongEmail: "david@gmail.com", wrongAt: serverTimestamp(), locked: true })));
await check("device updates last entry only", assertSucceeds(updateDoc(doc(anonDev("dev1"), "invites/FULL"), { lastSeen: serverTimestamp() })));
await check("device cannot extend itself", assertFails(updateDoc(doc(anonDev("dev1"), "invites/FULL"), { expiresAt: inFuture(1e10) })));
await check("device cannot change its Gmail", assertFails(updateDoc(doc(anonDev("dev1"), "invites/FULL"), { email: "evil@gmail.com" })));
await check("device cannot change the limit", assertFails(updateDoc(doc(anonDev("dev1"), "invites/FULL"), { maxDevices: 9 })));
await check("device cannot create a code", assertFails(setDoc(doc(anonDev("dev1"), "invites/MINE"), invite())));
await check("device cannot list codes", assertFails(getDocs(collection(anonDev("dev1"), "invites"))));
await check("device cannot delete a code", assertFails(deleteDoc(doc(anonDev("dev1"), "invites/FULL"))));
await check("device cannot point itself at someone's code", assertFails(setDoc(doc(anonDev("evil"), "devices/evil"), { code: "FULL", at: serverTimestamp() })));
await check("locked code cannot be used", assertFails(add(anonDev("a"), "a", "LOCKED")));
await check("expired code cannot be used", assertFails(add(anonDev("b"), "b", "OLD")));
await check("old single-device format still passes the gate", assertSucceeds(gate(anonDev("leg"))));
await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "invites/FULL"), { locked: true }));
await check("locked after registering: gate closed", assertFails(gate(anonDev("dev1"))));
await check("locked after registering: can still read own code (to show the message)", assertSucceeds(getDoc(doc(anonDev("dev1"), "invites/FULL"))));
await seed();
await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "invites/FULL"), { expiresAt: ago(1) }));
await check("expired after registering: gate closed", assertFails(gate(anonDev("dev1"))));
await seed();
{
  const adm = adminDb(), b = writeBatch(adm);
  b.update(doc(adm, "invites/FULL"), { "devices.pend": { info: "Android", at: serverTimestamp() }, "devices.dev3": deleteField(), pendingUid: null, pendingAt: null, pendingInfo: null });
  b.set(doc(adm, "devices/pend"), { code: "FULL", at: serverTimestamp() });
  await check("admin approves a new device in place of another", assertSucceeds(b.commit()));
  await check("approved device passes the gate", assertSucceeds(gate(anonDev("pend"))));
  await check("removed device loses access", assertFails(gate(anonDev("dev3"))));
  await check("other device keeps access", assertSucceeds(gate(anonDev("dev1"))));
}
await check("admin: raises the limit for one user", assertSucceeds(updateDoc(doc(adminDb(), "invites/FULL"), { maxDevices: 3 })));
await check("link: with limit 3 a third device registers", assertSucceeds(add(anonDev("u1"), "u1", "FULL")));
await check("admin: passes the gate", assertSucceeds(gate(adminDb())));
await check("admin: lists codes", assertSucceeds(getDocs(collection(adminDb(), "invites"))));
await check("admin: creates a code", assertSucceeds(setDoc(doc(adminDb(), "invites/NEW"), invite())));
await check("admin: changes a code", assertSucceeds(updateDoc(doc(adminDb(), "invites/NEW"), { locked: true, devices: {}, email: "new@gmail.com" })));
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
