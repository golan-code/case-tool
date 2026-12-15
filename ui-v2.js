/* =====================================================================
   "יער לילה" — the new design, admin-only trial (stage 1 of 4).
   index.html loads this file only when <html data-ui="v2">, which only the admin's switch sets.
   Same cases, same data, same app code: this file only builds the new chrome around it
   (top bar, step header with its ring, fixed bottom bar, the cases list) and reads the data
   through window.caseApp. It never writes a case.
   ===================================================================== */
(function(){
"use strict";
if (!window.isV2 || !window.isV2()) return;

const $ = s => document.querySelector(s);
const root = document.documentElement;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const STEPS = ["פרטים כלליים","מטרות הטיפול","סימנים ותסמינים","תרופות ותוספים","דפוסי חיים","יסודות","בדיקות מעבדה","סיום ו-PDF"];
const LET = ["א","ב","ג","ד","ה","ו","ז","ח"];
const N = STEPS.length;
const has = s => s != null && String(s).trim() !== "";

/* ---------- a progress ring: the share of the circle, and what is written in it ---------- */
function ring(size, stroke, share, inner, label){
  const r = (size - stroke) / 2 - 1, c = 2 * Math.PI * r, d = Math.max(0, Math.min(1, share)) * c;
  return `<span class="v2-ring" role="img" aria-label="${esc(label)}" style="width:${size}px;height:${size}px">
    <svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle class="bg" cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke-width="${stroke}"/>${d > 0 ? `<circle class="fg" cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${d.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size/2} ${size/2})"/>` : ""}</svg>
    <span class="t" aria-hidden="true">${inner}</span></span>`;
}

/* ---------- which view is on: <html data-view="home|edit|preview"> ---------- */
function syncView(){
  const v = ["home","edit","preview"].find(id => { const el = document.getElementById(id); return el && el.classList.contains("on"); }) || "home";
  if (root.dataset.view !== v) root.dataset.view = v;
}
["home","edit","preview"].forEach(id => new MutationObserver(syncView).observe(document.getElementById(id), {attributes:true, attributeFilter:["class"]}));
syncView();

/* ---------- top bar ---------- */
const hdrHome = $("#hdrHome");
if (hdrHome) hdrHome.textContent = "→ התיקים";
const more = $("#hdrMore");
if (more) more.hidden = false;   // only the admin ever has the new design on

/* ---------- which steps of a case are filled (the same idea as the ✓ marks of the step bar, read from the data) ---------- */
const any = v => v == null ? false : typeof v === "string" ? v.trim() !== "" : typeof v === "number" ? true
  : Array.isArray(v) ? v.some(any) : typeof v === "object" ? Object.values(v).some(any) : false;
const EL_KEYS = ["p_air","p_fire","p_water","p_earth"];
function stepsFilled(c){
  const g = c.general || {};
  const gen = Object.keys(g).some(k => !EL_KEYS.includes(k) && !/^el_/.test(k) && any(g[k])) || any(c.story) || (c.mainPhotos || []).some(p => p && p.src);
  const f = [
    gen,
    any(c.goals),
    any(c.systems),
    any(c.meds),
    any(c.diet) || any(c.life) || any(c.dietNotes),
    EL_KEYS.some(k => any(g[k])),
    any(c.labs)
  ];
  // the last step ("סיום") counts once every step before it is filled; lab tests are optional
  const ready = f.slice(0, 6).every(Boolean);
  return {count: f.filter(Boolean).length + (ready ? 1 : 0), ready};
}

/* ---------- backup state, from the fields the app already keeps (updated / backedUp) ---------- */
const DAY = 864e5;
function when(t){
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString("he-IL", {hour:"2-digit", minute:"2-digit"});
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / DAY);
  if (days === 0) return "היום, " + hm;
  if (days === 1) return "אתמול, " + hm;
  if (days === 2) return "לפני יומיים";
  if (days < 7) return `לפני ${days} ימים`;
  return d.toLocaleDateString("he-IL", {day:"numeric", month:"numeric", year:"numeric"});
}
function backup(c){
  if (!c.backedUp) return {cls:"", b:"לגבות", s:"אין גיבוי"};
  if (c.updated > c.backedUp + 5000) return {cls:"", b:"לגבות שוב", s:"שונה מאז"};
  return {cls:"ok", b:"✓ מגובה", s:when(c.backedUp)};
}
const DL = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>`;

/* ---------- the cases screen ---------- */
const home = $("#home"), list = $("#caseList");
const head = document.createElement("div");
head.className = "v2-hhead";
head.innerHTML = `<h2>התיקים</h2><p class="v2-count" id="v2Count"></p>
  <label class="v2-search"><span class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">חיפוש תיק</span>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="color:var(--faint)"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
    <input type="search" id="v2Find" placeholder="חיפוש לפי גיל, מגורים או תאריך" autocomplete="off" enterkeyhint="search"></label>`;
home.insertBefore(head, list);
// "X תיקים צריכים גיבוי · גיבוי של כולם": one locked file with every case in it
const bkAll = document.createElement("div");
bkAll.className = "v2-bkall"; bkAll.hidden = true;
bkAll.innerHTML = `<div class="t"><b id="v2BkN"></b><span>הם שמורים רק בדפדפן הזה</span></div>
  <button type="button" id="v2BkAll">${DL}<span>גיבוי של כולם</span></button>`;
const bkOk = document.createElement("p");
bkOk.className = "v2-bkok"; bkOk.hidden = true; bkOk.textContent = "✓ כל התיקים מגובים";
head.querySelector(".v2-search").before(bkAll, bkOk);
const lkTitle = $("#lkTitle"), lkTitle0 = lkTitle ? lkTitle.textContent : "";
function backupCases(cases){
  if (!cases.length || !window.caseApp || !window.caseApp.backup) return;
  if (lkTitle) lkTitle.textContent = cases.length > 1 ? `נעילת קובץ ${cases.length} התיקים בסיסמה` : lkTitle0;
  window.caseApp.backup(cases);
}
// the title goes back to the usual one when the lock window closes
new MutationObserver(() => { if ($("#lockBox").hidden && lkTitle) lkTitle.textContent = lkTitle0; }).observe($("#lockBox"), {attributes:true, attributeFilter:["hidden"]});
$("#v2BkAll").addEventListener("click", async () => { let all = []; try{ all = await window.caseApp.DB.all(); }catch(e){} backupCases(all); });
// "לגבות" on a row saves that case's file straight away, without opening it
async function rowBackup(e){
  const b = e.target.closest && e.target.closest(".v2-bkbtn"); if (!b) return;
  if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault(); e.stopPropagation();
  let c = null; try{ c = await window.caseApp.DB.get(b.dataset.bk); }catch(x){}
  if (c) backupCases([c]);
}
list.addEventListener("click", rowBackup, true);
list.addEventListener("keydown", rowBackup, true);
const noHit = document.createElement("p");
noHit.className = "v2-nohit"; noHit.hidden = true; noHit.textContent = "לא נמצא תיק כזה.";
list.after(noHit);
const foot = document.createElement("div");
foot.className = "v2-hfoot";
foot.innerHTML = `<div class="row"><button type="button" class="v2-main" id="v2New">+ תיק חדש</button>
  <button type="button" class="v2-round gold" id="v2Open" aria-label="פתיחת קובץ תיק" title="פתיחת קובץ תיק"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button></div>
  <p>© כל הזכויות שמורות לגולן גבריאל פניכל</p>`;
document.body.appendChild(foot);
// the same buttons as before, so a new case and opening a file work exactly as they did
$("#v2New").addEventListener("click", () => $("#newCase").click());
$("#v2Open").addEventListener("click", () => $("#importBtn").click());

const find = $("#v2Find");
function filter(){
  const q = find.value.trim().toLowerCase();
  let shown = 0;
  list.querySelectorAll(".swipe").forEach(b => {
    const hit = !q || b.textContent.toLowerCase().includes(q);
    b.hidden = !hit; if (hit) shown++;
  });
  const tip = list.querySelector(".home-tip"); if (tip) tip.hidden = !!q;
  noHit.hidden = !q || shown > 0 || !list.querySelector(".swipe");
}
find.addEventListener("input", filter);

let dressing = 0;
async function dressList(){
  const rows = [...list.querySelectorAll(".swipe[data-id]")].filter(b => !b.dataset.v2);
  const n = list.querySelectorAll(".swipe[data-id]").length;
  $("#v2Count").textContent = n === 1 ? "תיק אחד" : n + " תיקים";
  head.querySelector(".v2-search").hidden = n < 2;
  if (!rows.length || !window.caseApp) return filter();
  const my = ++dressing;
  let cases = [];
  try{ cases = await window.caseApp.DB.all(); }catch(e){}
  if (my !== dressing) return;
  const byId = new Map(cases.map(c => [c.id, c]));
  const need = cases.filter(c => backup(c).cls !== "ok").length;
  bkAll.hidden = !need; bkOk.hidden = !!need || !cases.length;
  $("#v2BkN").textContent = need === 1 ? "תיק אחד צריך גיבוי" : `${need} תיקים צריכים גיבוי`;
  for (const box of rows){
    const c = byId.get(box.dataset.id), row = box.querySelector(".case-row");
    if (!c || !row || box.dataset.v2) continue;
    box.dataset.v2 = "1";
    const p = stepsFilled(c), bk = backup(c);
    const nm = row.querySelector(".nm"), dt = row.querySelector(".dt");
    const txt = document.createElement("span"); txt.className = "v2-txt";
    if (nm) txt.appendChild(nm); if (dt) txt.appendChild(dt);
    const label = p.ready ? "כל השלבים מולאו" : `מולאו ${p.count} מתוך ${N} שלבים`;
    row.insertAdjacentHTML("afterbegin", ring(52, 3, p.ready ? 1 : p.count / N, p.ready ? "✓" : `${p.count}/${N}`, label));
    row.appendChild(txt);
    row.insertAdjacentHTML("beforeend", bk.cls === "ok"
      ? `<span class="v2-bk ok"><b>${esc(bk.b)}</b><span>${esc(bk.s)}</span></span>`
      : `<span class="v2-bk v2-bkbtn" role="button" tabindex="0" data-bk="${esc(c.id)}" aria-label="${esc(bk.b)}: ${esc(bk.s)}"><b>${DL}${esc(bk.b)}</b><span>${esc(bk.s)}</span></span>`);
  }
  filter();
}
new MutationObserver(dressList).observe(list, {childList:true});
dressList();

/* ---------- editor: step header + fixed bottom bar ---------- */
const ed = $("#edit");
function curStep(){
  const b = ed.querySelector(".st-btn[aria-current='step']");
  return b ? +b.dataset.step : 0;
}
let lastSig = "";
function syncSteps(){
  const st = ed.querySelector(".stepper");
  if (!st) return;
  let hb = st.querySelector(".v2-step");
  if (!hb){
    hb = document.createElement("button");
    hb.type = "button"; hb.className = "v2-step"; hb.setAttribute("aria-haspopup", "dialog");
    st.appendChild(hb);
    hb.addEventListener("click", openSteps);
  }
  const i = curStep();
  const nav = ed.querySelector(".step-nav");
  const sig = i + "|" + !!nav;
  if (sig !== lastSig || !hb.firstChild){
    lastSig = sig;
    hb.setAttribute("aria-label", `רשימת השלבים, שלב ${i + 1} מתוך ${N}: ${STEPS[i]}`);
    hb.innerHTML = ring(72, 3, (i + 1) / N, `${i + 1}<small>/${N}</small>`, "") +
      `<span class="tx"><span class="k">שלב ${LET[i]}׳</span><span class="nm">${esc(STEPS[i])}</span><span class="nx">${i < N - 1 ? "הבא בתור: " + esc(STEPS[i + 1]) : "השלב האחרון: שמירה והפקת המסמך"}</span></span>`;
  }
  if (nav){
    const prev = nav.querySelector("[data-st=prev]"), next = nav.querySelector("[data-st=next]");
    if (prev && prev.textContent !== "→"){ prev.textContent = "→"; prev.setAttribute("aria-label", "לשלב הקודם"); }
    if (next && i < N - 1){
      const t = `המשך · ${STEPS[i + 1]} ←`;
      if (next.textContent !== t) next.textContent = t;
    }
    let pdf = nav.querySelector(".v2-pdf"), save = nav.querySelector(".v2-save");
    if (!pdf){
      save = document.createElement("button");
      save.type = "button"; save.className = "btn v2-save"; save.textContent = "שמירת קובץ תיק";
      save.addEventListener("click", () => { const b = ed.querySelector("[data-act=export]"); if (b) b.click(); });
      pdf = document.createElement("button");
      pdf.type = "button"; pdf.className = "btn v2-pdf"; pdf.textContent = "הפקת PDF ←";
      pdf.addEventListener("click", () => { const b = ed.querySelector("[data-act=preview]"); if (b) b.click(); });
      nav.append(save, pdf);
    }
    const last = i === N - 1;
    if (pdf.hidden !== !last){ pdf.hidden = !last; save.hidden = !last; }
    if (nav.classList.contains("v2-last") !== last) nav.classList.toggle("v2-last", last);
  }
  dressForm(i);
}

/* =====================================================================
   stage 2: the eight steps. Same fields and the same saving; only how they look.
   ===================================================================== */
const HINTS = ["מי המטופל, במשפט או שניים", "לפי סדר חשיבות", "מקובצים לפי מערכת", "כל מה שנלקח באופן קבוע",
  "יום רגיל, מהבוקר עד הלילה", "כמה מכל יסוד. הגלגל נסגר ב־100%.", "לא חובה. אפשר לצרף צילום או PDF כמו שהם.", ""];
const secs = () => [...ed.querySelectorAll(":scope > section.card")];
function dressForm(i){
  const st = ed.querySelector(".stepper"); if (!st) return;
  // the line under the step header
  let hint = ed.querySelector(":scope > .v2-hint");
  if (!hint){ hint = document.createElement("p"); hint.className = "v2-hint"; st.after(hint); }
  let t = HINTS[i];
  if (i === N - 1){
    const left = [...ed.querySelectorAll(".finish .sum .s-st.no")].length;
    t = left ? (left === 1 ? "נשאר שלב אחד למלא. לחיצה על שורה מחזירה אליו." : `נשארו ${left} שלבים למלא. לחיצה על שורה מחזירה לשלב.`) : "הכל מולא. אפשר להפיק.";
  }
  if (hint.textContent !== t) hint.textContent = t;
  const ss = secs();
  // ב: goals numbered 01, 02, 03
  ed.querySelectorAll(".goal-row .num").forEach(n => { const v = String(n.textContent).trim(); if (/^\d$/.test(v)) n.textContent = v.padStart(2, "0"); });
  // the step list marks "filled" from text fields only, so the elements (chosen with buttons) never counted; here they do
  elementsDone();
  // ו: the elements wheel
  if (ss[5] && !ss[5].querySelector(".v2-wheel")){
    const w = document.createElement("div"); w.className = "v2-wheel";
    const anchor = ss[5].querySelector(".elems-ed"); if (anchor) anchor.before(w); else ss[5].appendChild(w);
    drawWheel(w);
  }
  // ז: a range bar under each test with a value and a range
  ed.querySelectorAll(".lab-row").forEach(labBar);
  // ח: "בס״ד" moves to "מה ייכנס למסמך" in the last step
  const fin = ed.querySelector(".finish"), bsd = ed.querySelector(":scope > .card:not(section)");
  if (fin && bsd && !bsd.classList.contains("finish")){
    let box = fin.querySelector(".v2-doc");
    if (!box){ box = document.createElement("div"); box.className = "v2-doc"; box.innerHTML = `<h3 class="v2-k">מה ייכנס למסמך</h3>`; fin.appendChild(box); }
    box.appendChild(bsd); bsd.classList.remove("st-hide"); bsd.classList.add("v2-bsd");
  }
}

function elementsDone(){
  const on = (window.caseApp && window.caseApp.elements ? window.caseApp.elements() : []).some(e => e[2] > 0);
  const b = ed.querySelector('.st-btn[data-step="5"]'); if (b && b.classList.contains("done") !== on) b.classList.toggle("done", on);
  const s = ed.querySelectorAll(".finish .sum .s-st")[5];
  if (s && on && !s.classList.contains("ok")){ s.className = "s-st ok"; s.textContent = "✓ מולא"; }
}
/* ---------- the elements wheel: four parts by the percentages, the total in the middle, −/+ by 5 ---------- */
const EL_COL = {p_air:"var(--el-air)", p_fire:"var(--el-fire)", p_water:"var(--el-water)", p_earth:"var(--el-earth)"};
const r1 = n => Math.round(n * 10) / 10;
function drawWheel(w){
  const els = window.caseApp && window.caseApp.elements ? window.caseApp.elements() : [];
  if (!els.length) return;
  const tot = els.reduce((a, e) => a + e[2], 0);
  const R = 80, C = 2 * Math.PI * R, scale = Math.max(100, tot);
  let at = 0;
  const arcs = els.filter(e => e[2] > 0).map(([k,, v]) => {
    const len = v / scale * C, gap = els.filter(e => e[2] > 0).length > 1 ? 3 : 0;
    const a = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${EL_COL[k]}" stroke-width="34" stroke-dasharray="${Math.max(0, len - gap).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-at).toFixed(2)}"/>`;
    at += len; return a;
  }).join("");
  const msg = tot === 100 ? `<span class="ok">הגלגל סגור ✓</span>` : tot < 100 ? `<span class="no">חסרים ${r1(100 - tot)}%</span>` : `<span class="no">עודף ${r1(tot - 100)}%</span>`;
  w.innerHTML = `<div class="v2-donut" role="img" aria-label="יסודות: ${els.map(e => e[1] + " " + r1(e[2]) + "%").join(", ")}. סה״כ ${r1(tot)}%">
      <svg aria-hidden="true" viewBox="0 0 200 200"><circle class="rim" cx="100" cy="100" r="99" fill="none" stroke-width="1"/><circle class="track" cx="100" cy="100" r="${R}" fill="none" stroke-width="34"/><g transform="rotate(-90 100 100)">${arcs}</g><circle class="rim" cx="100" cy="100" r="60" fill="none" stroke-width="1"/></svg>
      <span class="mid"><b>${r1(tot)}%</b>${msg}</span></div>
    <div class="v2-els">${els.map(([k, name, v]) => `<div class="v2-el"><div class="top"><span class="nm"><i style="background:${EL_COL[k]}"></i>${name}</span><button type="button" class="pc" data-pick="${k}" aria-label="${name}: ${v ? r1(v) + "%" : "לא נבחר"}. לחיצה לבחירה מלוח">${v ? r1(v) : "—"}<small>%</small></button></div>
      <div class="pm"><button type="button" data-el="${k}" data-d="-5" aria-label="${name} פחות 5%"${v <= 0 ? " disabled" : ""}>−</button><button type="button" data-el="${k}" data-d="5" aria-label="${name} עוד 5%"${v >= 100 ? " disabled" : ""}>+</button></div></div>`).join("")}</div>`;
}
ed.addEventListener("click", e => {
  const b = e.target.closest(".v2-wheel [data-el]"); if (!b) return;
  const el = (window.caseApp.elements() || []).find(x => x[0] === b.dataset.el); if (!el) return;
  const v = Math.max(0, Math.min(100, Math.round((el[2] + +b.dataset.d) * 10) / 10));
  window.caseApp.setElement(el[0], v ? String(v) : "");
  const w = b.closest(".v2-wheel"), k = b.dataset.el, d = b.dataset.d;
  drawWheel(w); elementsDone();
  const again = w.querySelector(`[data-el="${k}"][data-d="${d}"]`); if (again && !again.disabled) again.focus();
});

/* the number on each element card opens a board 0, 5 … 100: one tap picks. The number that closes the wheel at 100 is marked. */
const pick = document.createElement("div");
pick.className = "modal v2-sheet v2-pick"; pick.id = "v2Pick"; pick.hidden = true;
pick.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="v2PickT">
  <div class="modal-head"><h2 id="v2PickT"></h2><button type="button" class="ic" data-pclose title="סגירה" aria-label="סגירה">✕</button></div>
  <p class="v2-pick-hint" id="v2PickH"></p><div class="v2-pick-grid" id="v2PickG"></div></div>`;
document.body.appendChild(pick);
let pickKey = null, pickFrom = null;
function closePick(){ pick.hidden = true; if (pickFrom && document.contains(pickFrom)) pickFrom.focus(); pickKey = pickFrom = null; }
pick.addEventListener("click", e => {
  if (e.target === pick || e.target.closest("[data-pclose]")) return closePick();
  const b = e.target.closest("[data-v]"); if (!b || !pickKey) return;
  const v = +b.dataset.v, k = pickKey;
  window.caseApp.setElement(k, v ? String(v) : "");
  const w = ed.querySelector(".v2-wheel"); if (w) drawWheel(w); elementsDone();
  pickFrom = w && w.querySelector(`[data-pick="${k}"]`); closePick();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !pick.hidden) closePick(); });
ed.addEventListener("click", e => {
  const b = e.target.closest(".v2-wheel [data-pick]"); if (!b) return;
  const els = window.caseApp.elements() || [], el = els.find(x => x[0] === b.dataset.pick); if (!el) return;
  const rest = r1(100 - els.reduce((a, x) => a + (x[0] === el[0] ? 0 : x[2]), 0));
  pickKey = el[0]; pickFrom = b;
  $("#v2PickT").innerHTML = `<i style="background:${EL_COL[el[0]]}"></i>${esc(el[1])}`;
  $("#v2PickH").textContent = rest >= 0 && rest <= 100 && rest % 5 === 0
    ? (rest ? `לחיצה אחת על מספר. ${rest}% סוגר את הגלגל ל־100%.` : "לחיצה אחת על מספר. שאר היסודות כבר סוגרים ל־100%, אז 0 סוגר.")
    : rest < 0 ? `לחיצה אחת על מספר. שאר היסודות כבר מעל 100% (עודף ${r1(-rest)}%).` : "לחיצה אחת על מספר.";
  $("#v2PickG").innerHTML = Array.from({length:21}, (_, i) => i * 5).map(x =>
    `<button type="button" data-v="${x}" class="${x === rest ? "cl" : ""}${x === el[2] && x ? " cur" : ""}"${x === el[2] && x ? ' aria-current="true"' : ""} aria-label="${x}%${x === rest ? ", סוגר ל־100" : ""}">${x}</button>`).join("");
  pick.hidden = false;
  const f = pick.querySelector(".cur") || pick.querySelector(".cl") || pick.querySelector("[data-v]"); if (f) f.focus();
});

/* ---------- lab tests: value against the normal range ---------- */
function labBar(row){
  if (!window.caseApp || !window.caseApp.labRange) return;
  const f = [...row.querySelectorAll("input")].map(x => x.value);
  const [name, value, unit, range] = f;
  const rg = window.caseApp.labRange(name, unit, range), v = window.caseApp.labNum(value);
  let bar = row.nextElementSibling && row.nextElementSibling.classList.contains("v2-lab") ? row.nextElementSibling : null;
  if (!rg || isNaN(v) || (rg.lo == null && rg.hi == null)){ if (bar) bar.remove(); return; }
  if (!bar){ bar = document.createElement("div"); bar.className = "v2-lab"; row.after(bar); }
  const lo = rg.lo != null ? rg.lo : 0, hi = rg.hi != null ? rg.hi : lo * 2 || 1, span = (hi - lo) || 1;
  const min = lo - span / 2, max = hi + span / 2, at = x => Math.max(0, Math.min(100, (x - min) / (max - min) * 100));
  const st = rg.lo != null && v < rg.lo ? "low" : rg.hi != null && v > rg.hi ? "high" : "ok";
  const word = {low:"נמוך", high:"גבוה", ok:"תקין"}[st];
  const txt = rg.lo != null && rg.hi != null ? `${rg.lo}–${rg.hi}` : rg.lo != null ? `מעל ${rg.lo}` : `עד ${rg.hi}`;
  bar.className = "v2-lab " + st;
  bar.innerHTML = `<span class="w"><i></i>${word}</span><span class="r">טווח תקין <bdi dir="ltr">${txt}</bdi>${has(range) ? "" : " (טווח רגיל)"}</span>
    <span class="track" aria-hidden="true"><span class="ok" style="left:${at(rg.lo != null ? rg.lo : min)}%;right:${100 - at(rg.hi != null ? rg.hi : max)}%"></span><span class="mk" style="left:${at(v)}%"></span></span>`;
}
ed.addEventListener("input", e => { const r = e.target.closest(".lab-row"); if (r) labBar(r); });
ed.addEventListener("input", () => { elementsDone(); if (curStep() === N - 1) dressForm(N - 1); });
// the app rebuilds the form on its own; follow it: new form -> new header, step change -> new texts
new MutationObserver(syncSteps).observe(ed, {childList:true});
new MutationObserver(syncSteps).observe(ed, {subtree:true, attributes:true, attributeFilter:["aria-current","hidden"]});

/* ---------- the steps list (opens from the step header) ---------- */
const sheet = document.createElement("div");
sheet.className = "modal v2-sheet"; sheet.id = "v2Steps"; sheet.hidden = true;
sheet.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="v2StepsT">
  <div class="modal-head"><h2 id="v2StepsT">שלבי התיק</h2><button type="button" class="ic" data-close="v2Steps" title="סגירה" aria-label="סגירה">✕</button></div>
  <ol class="v2-steps" id="v2StepsList"></ol></div>`;
document.body.appendChild(sheet);
sheet.addEventListener("click", e => { if (e.target === sheet) sheet.hidden = true; });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) sheet.hidden = true; });
function openSteps(){
  const i = curStep();
  $("#v2StepsList").innerHTML = STEPS.map((n, k) => {
    const done = !!ed.querySelector(`.st-btn.done[data-step="${k}"]`);
    const s = k === i ? "כאן עכשיו" : done ? "✓" : "";
    return `<li><button type="button" data-go="${k}" class="${done ? "ok" : ""}"${k === i ? ' aria-current="step"' : ""}><span class="n">${String(k + 1).padStart(2, "0")}</span><span class="t">${esc(n)}</span><span class="s"${s === "✓" ? ' aria-label="מולא"' : ""}>${s}</span></button></li>`;
  }).join("");
  sheet.hidden = false;
  const c = sheet.querySelector("[aria-current]"); if (c) c.focus();
}
$("#v2StepsList").addEventListener("click", e => {
  const b = e.target.closest("[data-go]"); if (!b) return;
  sheet.hidden = true;
  const t = ed.querySelector(`.st-btn[data-step="${b.dataset.go}"]`);
  if (t) t.click();
});

/* ---------- the other windows open from the bottom, like the steps list ---------- */
["modeBox", "infoBox", "lockBox", "unlockBox"].forEach(id => { const m = document.getElementById(id); if (m) m.classList.add("v2-sheet"); });

// display mode: round pictures instead of the emoji, the chosen one gets a gold frame (the main script marks aria-pressed)
const MODE_ICO = {
  light: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>`,
  dark: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>`,
  auto: ""
};
document.querySelectorAll("#modeBox .mode-opt").forEach(b => {
  const i = b.querySelector(".ico"); if (!i) return;
  i.className = "ico v2-mico " + b.dataset.mode; i.innerHTML = MODE_ICO[b.dataset.mode] || "";
});
{ const h = document.querySelector("#modeBox .hint"); if (h) h.textContent = "הבחירה נשמרת בדפדפן הזה. המסמך המודפס וה־PDF תמיד בהירים."; }

// add to home screen: one device at a time, picked with a two-way switch
const infoBody = $("#infoBody");
function dressInstall(){
  const devs = [...infoBody.querySelectorAll(":scope > details.hlp-dev")];
  if (devs.length !== 2 || infoBody.querySelector(".v2-seg")) return;
  const isIos = d => /אייפון/.test(d.querySelector("summary").textContent);
  const ios = devs.find(isIos), droid = devs.find(d => !isIos(d));
  const warn = infoBody.querySelector(":scope > .ff-warn");
  const seg = document.createElement("div");
  seg.className = "v2-seg"; seg.setAttribute("role", "tablist");
  seg.innerHTML = `<button type="button" role="tab" data-dev="ios">אייפון</button><button type="button" role="tab" data-dev="android">אנדרואיד</button>`;
  infoBody.insertBefore(seg, devs[0]);
  const pickDev = k => {
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.dev === k ? "true" : "false"));
    ios.hidden = k !== "ios"; droid.hidden = k !== "android"; ios.open = droid.open = true;
    if (warn) warn.hidden = k !== "ios";
  };
  seg.addEventListener("click", e => { const b = e.target.closest("[data-dev]"); if (b) pickDev(b.dataset.dev); });
  pickDev(/Android/i.test(navigator.userAgent) ? "android" : "ios");
  infoBody.classList.add("v2-install");
}
new MutationObserver(() => { if (infoBody.querySelector(".v2-seg")) return; infoBody.classList.remove("v2-install"); dressInstall(); }).observe(infoBody, {childList:true});
{ const m = $("#modeBox"); m.addEventListener("click", e => { if (e.target === m) m.hidden = true; }); }

/* ---------- PDF view: "חזרה לעריכה" on top, and the two actions in a bar at the bottom ---------- */
const pv = $("#preview"), pbar = pv && pv.querySelector(".preview-bar");
if (pbar){
  const top = document.createElement("div");
  top.className = "v2-ptop";
  top.innerHTML = `<button type="button" class="v2-back" id="v2PvBack">→ חזרה לעריכה</button><span>תצוגה מקדימה</span>`;
  pbar.before(top);
  $("#v2PvBack").addEventListener("click", () => $("#backToEdit").click());
  const pf = document.createElement("div");
  pf.className = "v2-pfoot";
  pf.innerHTML = `<div class="row"><button type="button" class="v2-ghost" id="v2PvSave">שמירת קובץ</button></div>`;
  document.body.appendChild(pf);
  const print = $("#doPrint");
  print.classList.add("v2-main");
  print.innerHTML = `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg><span>שיתוף / שמירה כ־PDF</span>`;
  pf.querySelector(".row").prepend(print);
  // the same locked case file as "שמירת קובץ תיק" in the editor
  $("#v2PvSave").addEventListener("click", () => { if (window.caseApp && window.caseApp.backup) window.caseApp.backup(); });
}

/* ---------- day / night: the app's own mode switch now writes night|day while this design is on ---------- */
if (window.caseTheme) window.caseTheme.set(window.caseTheme.get());
})();
