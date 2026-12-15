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
  if (!c.backedUp) return {cls:"", b:"אין גיבוי", s:"לא נשמר קובץ"};
  if (c.updated > c.backedUp + 5000) return {cls:"", b:"שונה מאז", s:"גובה " + when(c.backedUp)};
  return {cls:"ok", b:"✓ מגובה", s:when(c.backedUp)};
}

/* ---------- the cases screen ---------- */
const home = $("#home"), list = $("#caseList");
const head = document.createElement("div");
head.className = "v2-hhead";
head.innerHTML = `<h2>התיקים</h2><p class="v2-count" id="v2Count"></p>
  <label class="v2-search"><span class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">חיפוש תיק</span>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="color:var(--faint)"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
    <input type="search" id="v2Find" placeholder="חיפוש לפי גיל, מגורים או תאריך" autocomplete="off" enterkeyhint="search"></label>`;
home.insertBefore(head, list);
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
    row.insertAdjacentHTML("beforeend", `<span class="v2-bk ${bk.cls}"><b>${esc(bk.b)}</b><span>${esc(bk.s)}</span></span>`);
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
    let pdf = nav.querySelector(".v2-pdf");
    if (!pdf){
      pdf = document.createElement("button");
      pdf.type = "button"; pdf.className = "btn v2-pdf"; pdf.textContent = "תצוגה מקדימה ו-PDF ←";
      pdf.addEventListener("click", () => { const b = ed.querySelector("[data-act=preview]"); if (b) b.click(); });
      nav.appendChild(pdf);
    }
    if (pdf.hidden !== (i !== N - 1)) pdf.hidden = i !== N - 1;
  }
}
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

/* ---------- day / night: the app's own mode switch now writes night|day while this design is on ---------- */
if (window.caseTheme) window.caseTheme.set(window.caseTheme.get());
})();
