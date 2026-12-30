// Firebase와 주고받는 부분만 모아둔 파일
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, EmailAuthProvider, reauthenticateWithCredential, deleteUser } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { getFirestore, doc, collection, query, where, orderBy, limit, onSnapshot, getDocs, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction, serverTimestamp, deleteField } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { getMessaging, getToken, deleteToken, isSupported } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-messaging.js";
import { firebaseConfig, vapidKey } from "./firebase-config.js";

export const ready = !!firebaseConfig.apiKey;
let app, auth, db, user = null, admin = false, subs = [], cb = {};
const now = () => serverTimestamp();
const ms = d => { const o = { ...d }; for (const k in o) if (typeof o[k]?.toMillis === "function") o[k] = o[k].toMillis(); return o; };
const rows = s => s.docs.map(d => ({ ...ms(d.data({ serverTimestamps: "estimate" })), id: d.id }));
const R = id => doc(db, "requests", id), L = id => doc(db, "listings", id), O = id => doc(db, "orders", id), U = id => doc(db, "users", id);

function watch(q, name) { subs.push(onSnapshot(q, s => cb.data(name, rows(s)), e => cb.error(e))); }
function stop() { subs.forEach(f => f()); subs = []; }

export function start(callbacks) {
  cb = callbacks;
  app = initializeApp(firebaseConfig);
  auth = getAuth(app); auth.languageCode = "ko"; db = getFirestore(app);
  let seq = 0;
  onAuthStateChanged(auth, async u => {
    const n = ++seq; stop(); user = u; admin = false; let profile = null;
    if (u) try {
      const [p, a] = await Promise.all([getDoc(U(u.uid)), getDoc(doc(db, "admins", u.uid))]);
      if (n !== seq) return;
      profile = p.exists() ? p.data() : null; admin = a.exists();
    } catch (e) { if (n !== seq) return; cb.error(e); }
    cb.user(u ? { uid: u.uid, email: u.email, admin } : null, profile);
    if (admin) {
      watch(query(collection(db, "requests"), orderBy("at", "desc"), limit(500)), "requests");
      watch(collection(db, "listings"), "listings");
      watch(collection(db, "orders"), "orders");
    } else {
      watch(query(collection(db, "listings"), where("status", "in", ["on", "held"]), limit(300)), "listings");
      if (u) {
        watch(query(collection(db, "requests"), where("uid", "==", u.uid)), "requests");
        watch(query(collection(db, "orders"), where("uid", "==", u.uid)), "orders");
      }
    }
  });
}

export async function signup(email, pw, p) { const c = await createUserWithEmailAndPassword(auth, email, pw); user = c.user; await saveProfile(p); }
export const login = (email, pw) => signInWithEmailAndPassword(auth, email, pw);
export const logout = () => signOut(auth);
export const reset = email => sendPasswordResetEmail(auth, email);
export const saveProfile = p => setDoc(U(user.uid), { name: p.name, tel: p.tel, bank: p.bank, agreedAt: p.agreedAt || now() });
export async function leave(pw) {
  await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pw));
  for (const d of (await getDocs(collection(U(user.uid), "tokens"))).docs) await deleteDoc(doc(U(user.uid), "tokens", d.id));
  await deleteDoc(U(user.uid)); await deleteUser(auth.currentUser);
}
export async function submit(x, photos) {
  const r = doc(collection(db, "requests")), b = writeBatch(db);
  b.set(r, { ...x, uid: user.uid, status: "wait", at: now(), picked: false, paid: false });
  photos.forEach((p, i) => b.set(doc(r, "photos", String(i)), p));
  await b.commit(); return r.id;
}
export async function photos(id) { return (await getDocs(collection(R(id), "photos"))).docs.map(d => ({ n: d.id, ...d.data() })).sort((a, b) => a.n - b.n); }
export async function accept(x, f) {
  const b = writeBatch(db);
  b.update(R(x.id), { ...f, status: "live", done: now() }); b.update(L(x.id), { status: "on", okAt: now() });
  await b.commit();
}
export const decline = x => updateDoc(R(x.id), { status: "dec", decAt: now() });
export async function order(x, who, tel) {
  const b = writeBatch(db);
  b.set(O(x.id), { uid: user.uid, who, tel, title: x.name, price: x.price, state: "new", at: now() }); b.update(L(x.id), { status: "held" });
  await b.commit();
}
// ---- 휴대폰 알림: 이 기기의 알림 주소를 내 회원 정보 아래에 저장
export const pushOk = () => isSupported().catch(() => false);
export async function pushOn(reg) {
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw { code: "moya/push" };
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))), id = [...h].map(b => b.toString(16).padStart(2, "0")).join("");
  await setDoc(doc(U(user.uid), "tokens", id), { token, at: now() });
  return id;
}
export async function pushOff(id) { if (user && id) await deleteDoc(doc(U(user.uid), "tokens", id)); await deleteToken(getMessaging(app)).catch(() => {}); }
// ---- 관리자
const step = (x, want, fn) => runTransaction(db, async t => {
  const s = await t.get(R(x.id)); if (!s.exists() || !want.includes(s.data().status)) throw { code: "moya/changed" }; fn(t, s.data());
});
export const approve = (x, price) => step(x, ["wait"], (t, d) => {
  t.update(R(x.id), { status: "offer", buy: price, offerAt: now() });
  t.set(L(x.id), { name: d.name, cat: d.cat, desc: d.desc, w: d.w, thumb: d.thumb, price, status: "off", okAt: now() });
});
export const reject = x => step(x, ["wait"], t => t.update(R(x.id), { status: "no", noAt: now() }));
export const redo = x => step(x, ["offer", "dec", "no"], t => { t.update(R(x.id), { status: "wait", buy: deleteField(), offerAt: deleteField(), noAt: deleteField(), decAt: deleteField() }); t.delete(L(x.id)); });
export const price = (x, n) => updateDoc(L(x.id), { price: n });
export const picked = (x, on) => updateDoc(R(x.id), on ? { picked: true, door: "" } : { picked: false });
export const paid = x => updateDoc(R(x.id), { paid: true });
export const sent = x => step(x, ["live"], (t, d) => { if (d.sent) throw { code: "moya/changed" }; t.update(R(x.id), { sent: now() }); });
export const down = x => updateDoc(L(x.id), { status: "down" });
export async function sold(x) { const b = writeBatch(db); b.update(L(x.id), { status: "sold" }); if (x.buyer) b.update(O(x.id), { state: "done" }); await b.commit(); }
export async function back(x) { const b = writeBatch(db); b.update(L(x.id), { status: "on" }); if (x.buyer) b.delete(O(x.id)); await b.commit(); }
