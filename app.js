/* Pocket — app 100 % iPhone (PWA). Enregistre, transcrit (Groq) et résume (Claude) depuis le téléphone. */
import * as E from "./engine.js";
import { Orb } from "./orb.js";

const SEG_MS = 20 * 60 * 1000;     // un fichier autonome toutes les 20 min (< 25 Mo pour Groq)
const SAVE_EVERY_MS = 10 * 1000;   // sauvegarde locale du morceau en cours
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(Math.floor(n)).padStart(2, "0");
const clock = sec => { sec = Math.max(0, Math.floor(sec || 0)); const h = sec / 3600 | 0;
  return h ? `${h}:${pad(sec % 3600 / 60)}:${pad(sec % 60)}` : `${pad(sec / 60)}:${pad(sec % 60)}`; };
const short = sec => { sec = Math.max(0, Math.floor(sec || 0)); const h = sec / 3600 | 0, m = sec % 3600 / 60 | 0;
  return h ? `${h} h ${pad(m)}` : m ? `${m} min` : `${sec} s`; };
const hmsToSec = t => (t || "0").split(":").map(Number).reduce((a, b) => a * 60 + b, 0);
const genId = E.newId;

/* ------------------------------------------------------------------ */
/* Icônes (trait, 24 px)                                               */
/* ------------------------------------------------------------------ */
const P = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".6"/><circle cx="4" cy="12" r=".6"/><circle cx="4" cy="18" r=".6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.4-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z"/>',
  resume: '<path d="M8 5.5v13l10-6.5z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>',
  more: '<circle cx="5" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="19" cy="12" r=".9"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevDown: '<path d="M6 9l6 6 6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  upload: '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  arrowUp: '<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3 3 3 0 0 0 3-3V7a3 3 0 0 0-3-3z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3 3 3 0 0 1-3-3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2a4.6 4.6 0 0 1 5 4.8"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M9 9v11"/>',
  alert: '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/>',
  notes: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3"/>',
};
const icon = (name, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ""}</svg>`;
function hydrateIcons(root = document) { $$("[data-i]", root).forEach(el => { el.insertAdjacentHTML("afterbegin", icon(el.dataset.i, el.classList.contains("s") ? "s" : "")); el.removeAttribute("data-i"); }); }

/* Avatar d'un enregistrement : une petite onde propre à chacun */
function waveAvatar(id, status, cls = "") {
  let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const bars = Array.from({ length: 5 }, (_, i) => { h = Math.imul(h ^ (h >>> 13), 1274126177); const v = ((h >>> 0) % 100) / 100;
    const ht = [.35, .65, 1, .65, .35][i] * (0.55 + v * 0.45) * 20; return `<rect x="${3 + i * 4.2}" y="${12 - ht / 2}" width="2.4" height="${ht}" rx="1.2"/>`; }).join("");
  const kind = STATUS[status]?.[1];
  const badge = status === "local" ? `<span class="badge"><span class="spin"></span></span>`
    : kind === "work" ? `<span class="badge"><span class="spin"></span></span>`
    : kind === "error" ? `<span class="badge err">${icon("alert")}</span>`
    : kind === "done" ? `<span class="badge ok">${icon("check")}</span>` : "";
  return `<span class="ava ${cls}"><svg viewBox="0 0 24 24" fill="#f5f5f7">${bars}</svg>${badge}</span>`;
}

function showBug(where, e) {
  const msg = `${where} : ${e?.name || ""} ${e?.message || e}`.trim();
  console.error(msg, e); toast(msg, 9000);
}
window.addEventListener("error", e => showBug("Bug", e.error || e.message));
window.addEventListener("unhandledrejection", e => showBug("Bug", e.reason));

function toast(msg, ms = 2400) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false; t.style.animation = "none"; t.offsetHeight; t.style.animation = "";
  clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms);
}

/* ------------------------------------------------------------------ */
/* Feuilles du bas                                                      */
/* ------------------------------------------------------------------ */
const Sheet = {
  open(html, { modal = true, onClose } = {}) {
    this.close(true);
    const root = $("#sheet-root");
    root.innerHTML = (modal ? `<div class="backdrop"></div>` : "") + `<div class="sheet ${modal ? "modal" : ""}"><div class="grab"></div>${html}</div>`;
    hydrateIcons(root);
    this.onClose = onClose; this.modal = modal;
    $(".backdrop", root)?.addEventListener("click", () => this.close());
    $$("[data-close]", root).forEach(b => b.addEventListener("click", e => { e.stopPropagation(); this.close(); }));
    return $(".sheet", root);
  },
  close(silent) {
    const root = $("#sheet-root"); if (!root.innerHTML) return;
    root.innerHTML = ""; const cb = this.onClose; this.onClose = null;
    if (!silent && cb) cb();
  },
  get el() { return $("#sheet-root .sheet"); },
};

/* ------------------------------------------------------------------ */
/* Modèles de compte rendu                                              */
/* ------------------------------------------------------------------ */
let TEMPLATES = E.TEMPLATES;
let currentTpl = localStorage.getItem("pocket.tpl") || "auto";
const tplById = id => TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
function renderTplButton() { $("#tpl-name").textContent = tplById(currentTpl).label; }

function pickTemplate(selected, title, onPick) {
  const sheet = Sheet.open(`<div class="sheet-head"><div><b>${esc(title)}</b><small>Le format du compte rendu écrit par Claude</small></div><button class="x" data-close data-i="x"></button></div>
    <div style="margin-top:10px">${TEMPLATES.map(t => `<button class="opt" data-id="${t.id}"><div><b>${esc(t.label)}</b><small>${esc(t.description)}</small></div>${t.id === selected ? icon("check", "ok") : ""}</button>`).join("")}</div>`);
  $$(".opt", sheet).forEach(b => b.onclick = () => { Sheet.close(true); onPick(b.dataset.id); });
}
$("#btn-tpl").onclick = () => pickTemplate(currentTpl, "Modèle", id => { currentTpl = id; localStorage.setItem("pocket.tpl", id); renderTplButton(); });

/* ------------------------------------------------------------------ */
/* Enregistreur                                                         */
/* ------------------------------------------------------------------ */
const Rec = {
  stream: null, mr: null, mime: "", id: null, n: 0, chunks: [],
  t0: 0, pausedAcc: 0, pauseAt: 0, state: "idle", marks: [],
  rotateTimer: null, saveTimer: null, raf: null, audioCtx: null, analyser: null, wakeLock: null,

  elapsed() {
    if (this.state === "idle") return 0;
    const now = this.state === "paused" || this.state === "interrupted" ? this.pauseAt : performance.now();
    return now - this.t0 - this.pausedAcc;
  },
  pickMime() {
    for (const m of ["audio/mp4", "audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/webm"])
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
    return "";
  },
  async getStream() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    this.stream.getAudioTracks().forEach(t => t.addEventListener("ended", () => this.onInterrupted()));
    try {
      this.audioCtx = this.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (this.audioCtx.state === "suspended") this.audioCtx.resume();
      this.analyser = this.audioCtx.createAnalyser(); this.analyser.fftSize = 512;
      this.audioCtx.createMediaStreamSource(this.stream).connect(this.analyser);
    } catch (e) { this.analyser = null; }
  },
  async start() {
    if (this.state !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia) return toast("Micro indisponible : ouvre Pocket via son adresse https", 4000);
    if (!window.MediaRecorder) return toast("Cet iPhone ne permet pas d'enregistrer depuis une app web (iOS 14.3 minimum).", 6000);
    try { await this.getStream(); } catch (e) { return toast("Accès au micro refusé : Réglages → Safari → Micro → Autoriser", 6000); }
    try {
      this.mime = this.pickMime();
      this.id = genId(); this.n = 0; this.marks = [];
      this.t0 = performance.now(); this.pausedAcc = 0; this.state = "recording";
      this.startSegment();                       // d'abord le micro : c'est ce qui compte
      UI.recording(); UI.loop(); this.keepAwake();
      this.rotateTimer = setInterval(() => this.state === "recording" && this.rotate(), SEG_MS);
      this.saveTimer = setInterval(() => this.savePartial(), SAVE_EVERY_MS);
      await E.createRecording(this.id, { title: $("#rec-title").value.trim(), template: currentTpl,
        language: E.Settings.language, created: E.localIso(), source: "app" });
    } catch (e) {
      clearInterval(this.rotateTimer); clearInterval(this.saveTimer);
      try { if (this.mr && this.mr.state !== "inactive") this.mr.stop(); } catch (_) {}
      this.stream?.getTracks().forEach(t => t.stop());
      this.state = "idle"; this.mr = null; UI.recording();
      showBug("Démarrage impossible", e);
    }
  },
  startSegment() {
    const tries = [{ audioBitsPerSecond: 48000, ...(this.mime ? { mimeType: this.mime } : {}) },
      this.mime ? { mimeType: this.mime } : {}, {}];
    let mr = null, lastErr = null;
    for (const opts of tries) { try { mr = new MediaRecorder(this.stream, opts); break; } catch (e) { lastErr = e; } }
    if (!mr) throw lastErr;
    const n = this.n, chunks = [];
    mr._offset = Math.round(this.elapsed());
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr._done = new Promise(res => mr.onstop = async () => { if (chunks.length) await this.saveSeg(n, chunks, false, mr._offset); res(); });
    mr.onerror = () => this.onInterrupted();
    try { mr.start(1000); } catch (e) { mr.start(); }
    this.mr = mr; this.chunks = chunks;
  },
  async saveSeg(n, chunks, partial, offset) {
    const type = (chunks[0]?.type || this.mime || "audio/mp4").split(";")[0];
    await E.saveSegment(this.id, n, new Blob(chunks, { type }), offset, partial);
  },
  savePartial() { if (this.mr && this.chunks.length && this.state !== "idle") this.saveSeg(this.n, this.chunks.slice(), true, this.mr._offset); },
  async rotate() {
    const old = this.mr; this.n += 1;
    this.startSegment();          // le nouveau démarre avant l'arrêt de l'ancien : pas de trou
    old.stop(); await old._done;
  },
  pause() { if (this.state !== "recording") return; this.mr.pause(); this.state = "paused"; this.pauseAt = performance.now(); UI.recording(); },
  resume() { if (this.state !== "paused") return; this.mr.resume(); this.pausedAcc += performance.now() - this.pauseAt; this.state = "recording"; UI.recording(); },
  mark() {
    if (this.state === "idle") return;
    this.marks.push(Math.round(this.elapsed()));
    $("#mark-count").textContent = this.marks.length;
    navigator.vibrate?.(30); toast(`Moment marqué · ${clock(this.elapsed() / 1000)}`, 1300);
  },
  onInterrupted() {
    if (this.state !== "recording" && this.state !== "paused") return;
    this.pauseAt = performance.now(); this.state = "interrupted";
    try { if (this.mr && this.mr.state !== "inactive") this.mr.stop(); } catch (e) {}
    UI.recording();
  },
  async resumeAfterInterrupt() {
    try { await this.getStream(); } catch (e) { return toast("Micro indisponible"); }
    if (this.mr) await this.mr._done;
    this.pausedAcc += performance.now() - this.pauseAt;
    this.marks.push(Math.round(this.elapsed()));  // la coupure devient un repère
    this.n += 1; this.state = "recording"; this.startSegment(); this.keepAwake(); UI.recording();
  },
  async stop() {
    if (this.state === "idle" || this.state === "stopping") return;
    if (this.state === "paused") this.resume();
    const wasInterrupted = this.state === "interrupted";
    const duration = Math.round(this.elapsed());
    this.state = "stopping"; UI.recording();
    clearInterval(this.rotateTimer); clearInterval(this.saveTimer);
    if (!wasInterrupted && this.mr && this.mr.state !== "inactive") this.mr.stop();
    if (this.mr) await this.mr._done;
    this.stream?.getTracks().forEach(t => t.stop());
    const title = $("#rec-title").value.trim();
    await E.finishRecording(this.id, { duration_ms: duration, marks: this.marks, template: currentTpl, ...(title ? { title } : {}) });
    this.releaseWake();
    const id = this.id;
    this.state = "idle"; this.mr = null;
    $("#rec-title").value = ""; $("#mark-count").textContent = "";
    UI.recording(); UI.exitPocket();
    Progress.show(id, { title, duration_ms: duration, status: "queued" });
  },
  async keepAwake() { try { if ("wakeLock" in navigator) this.wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {} },
  releaseWake() { try { this.wakeLock?.release(); } catch (e) {} this.wakeLock = null; },
};

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Rec.state === "recording") {
    Rec.keepAwake();
    if (Rec.stream && Rec.stream.getAudioTracks().some(t => t.readyState === "ended")) Rec.onInterrupted();
  }
});

/* ------------------------------------------------------------------ */
/* Feuille de progression : la phrase se révèle étape par étape        */
/* ------------------------------------------------------------------ */
const STATUS = {
  recording: ["Enregistrement", "work"], queued: ["En attente", "work"],
  transcribing: ["Transcription", "work"], summarizing: ["Résumé", "work"], done: ["Prêt", "done"], error: ["Erreur", "error"],
};
function stepsDone(meta) {
  return { recording: 1, queued: 1, transcribing: 1, summarizing: 2, done: 4, error: -1 }[meta.status] ?? 1;
}
function revealSentence(meta, done) {
  const parts = [
    `${short((meta.duration_ms || 0) / 1000)} captées,`,
    "transcrites mot à mot,",
    "résumées par Claude,",
    "prêtes pour Notes.",
  ];
  return parts.map((p, i) => {
    const pend = i >= done ? " pending" : "";
    const words = p.split(" ").map(w => `<span class="w${pend}">${esc(w)}</span>`).join(" ");
    return `${words}<svg class="i ck${pend}" viewBox="0 0 24 24">${P.check}</svg>`;
  }).join(" ");
}
const Progress = {
  id: null, _t: null,
  show(id, meta) {
    this.id = id;
    const sheet = Sheet.open(`<div class="sheet-head"><img src="icon-192.png" alt=""><div><b id="pg-title"></b><small id="pg-step"></small></div><button class="x" data-close data-i="x"></button></div>
      <p class="reveal" id="pg-text"></p><div class="sheet-foot" id="pg-foot"></div>`, { modal: false, onClose: () => { this.id = null; clearTimeout(this._t); } });
    this.render(meta, true);
    sheet.addEventListener("click", async e => {
      if (e.target.closest("[data-open]")) { Sheet.close(); openDetail(id); }
      if (e.target.closest("[data-notes]")) shareToNotes(await E.get(id));
    });
  },
  render(meta, first) {
    if (!Sheet.el || !$("#pg-text")) return;
    const done = stepsDone(meta);
    $("#pg-title").textContent = meta.title || "Nouvel enregistrement";
    if (meta.status === "error") {
      $("#pg-step").textContent = "Interrompu";
      $("#pg-text").innerHTML = `<span class="w">${esc(meta.error || "Une erreur est survenue.")}</span>`;
      $("#pg-text").style.fontSize = "19px";
      $("#pg-foot").innerHTML = `<button class="btn" id="pg-retry">Réessayer</button>`;
      $("#pg-retry").onclick = async () => { await E.retry(this.id); this.refresh(this.id); };
      return;
    }
    $("#pg-text").style.fontSize = "";
    $("#pg-step").textContent = done >= 4 ? "Terminé" : meta.error ? meta.error : `Étape ${Math.min(done + 1, 4)} sur 4`;
    const el = $("#pg-text");
    if (first || !el.children.length) el.innerHTML = revealSentence(meta, first ? 0 : done);
    // on laisse le navigateur peindre l'état flou, puis on révèle → transition visible
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const fresh = document.createElement("p"); fresh.innerHTML = revealSentence(meta, done);
      const nw = $$(".w, .ck", fresh), ow = $$(".w, .ck", el);
      ow.forEach((o, i) => { const n = nw[i]; if (!n) return; o.classList.toggle("pending", n.classList.contains("pending")); if (o.classList.contains("w")) o.textContent = n.textContent;
        o.style.transitionDelay = `${(i % 8) * 45}ms`; });
    }));
    $("#pg-foot").innerHTML = done >= 4 ? `<button class="btn ghost" data-notes>Notes</button><button class="btn" data-open>Voir le compte rendu</button>` : "";
    clearTimeout(this._t);
    if (done < 4 && this.id) this._t = setTimeout(() => this.refresh(this.id), 2000);
  },
  async refresh(id) {
    if (id !== this.id) return;
    const r = await E.get(id); if (r) this.render(r.meta);
  },
};

/* ------------------------------------------------------------------ */
/* Écran Enregistrer                                                    */
/* ------------------------------------------------------------------ */
const UI = {
  view: "record",
  recording() {
    const s = Rec.state, on = s !== "idle";
    $("#btn-rec").classList.toggle("on", on);
    $("#btn-rec").setAttribute("aria-label", on ? "Arrêter" : "Enregistrer");
    $("#controls").hidden = !on;
    $("#btn-tpl").style.visibility = on ? "hidden" : "";
    $("#pause-ico").innerHTML = icon(s === "paused" ? "resume" : "pause");
    $("#pause-lbl").textContent = s === "paused" ? "Reprendre" : "Pause";
    $("#btn-pause").onclick = () => s === "interrupted" ? Rec.resumeAfterInterrupt() : s === "paused" ? Rec.resume() : Rec.pause();
    if (s === "interrupted") { $("#pause-ico").innerHTML = icon("resume"); $("#pause-lbl").textContent = "Reprendre"; }
    const sub = { recording: `<span class="live"></span>${esc(tplById(currentTpl).label)}`, paused: "En pause",
      interrupted: "Coupé par iOS — ce qui précède est sauvegardé", stopping: "Finalisation…" }[s];
    $("#rec-sub").innerHTML = sub || "Touchez pour enregistrer";
    if (!on) $("#timer").textContent = "00:00";
    // l'orbe suit l'état : écoute, pause, flash puis repli à l'arrêt
    const os = { recording: "recording", paused: "paused", interrupted: "paused", stopping: "stopping" }[s] || "idle";
    clearTimeout(UI._orbT);
    if (os === "idle" && orb.state === "stopping") UI._orbT = setTimeout(() => orb.setState("idle"), 900);
    else orb.setState(os);
  },
  loop() {
    clearInterval(UI._clock); cancelAnimationFrame(Rec.raf);
    const tickClock = () => {
      if (Rec.state === "idle") return clearInterval(UI._clock);
      const t = clock(Rec.elapsed() / 1000);
      $("#timer").textContent = t; $("#pocket-timer").textContent = t;
    };
    UI._clock = setInterval(tickClock, 250); tickClock();
    const tickLevel = () => {
      if (Rec.state === "idle") return;
      try { drawWave(); } catch (e) {}
      Rec.raf = requestAnimationFrame(tickLevel);
    };
    tickLevel();
  },
  async queue() {
    const items = await E.list(), waiting = items.filter(i => STATUS[i.status]?.[1] === "work").length;
    $("#queue-status").textContent = !E.Settings.ready ? "Ajoute tes clés Groq et Claude dans les réglages pour commencer."
      : waiting ? `${waiting} enregistrement${waiting > 1 ? "s" : ""} en cours de traitement · garde Pocket ouvert` : "";
  },
  enterPocket() { $("#pocket-mode").hidden = false; },
  exitPocket() { $("#pocket-mode").hidden = true; },
};

const orb = new Orb($("#orb"));
function drawWave() {
  let v = 0;
  if (Rec.analyser && Rec.state === "recording") {
    const d = new Uint8Array(Rec.analyser.fftSize); Rec.analyser.getByteTimeDomainData(d);
    let sum = 0; for (const x of d) sum += (x - 128) ** 2; v = Math.min(1, Math.sqrt(sum / d.length) / 30);
  }
  orb.setLevel(v);
}

$("#btn-rec").onclick = () => Rec.state === "idle" ? Rec.start() : Rec.stop();
$("#btn-mark").onclick = () => Rec.mark();
$("#pocket-mark").onclick = e => { e.stopPropagation(); Rec.mark(); };
$("#btn-pocket").onclick = () => UI.enterPocket();
let lastTap = 0;
$("#pocket-mode").addEventListener("click", () => { const n = Date.now(); if (n - lastTap < 400) UI.exitPocket(); lastTap = n; });

/* Récents (rangée d'avatars) */
const Recents = {
  async load() {
    const all = (await E.list()).slice(0, 12);
    $("#recents-wrap").hidden = !all.length;
    $("#recents").innerHTML = all.map(i => `<button class="recent" data-id="${esc(i.id)}" ${i.status === "local" ? "data-local" : ""}>${waveAvatar(i.id, i.status)}<span>${esc(i.title || "Sans titre")}</span></button>`).join("");
  },
};
$("#recents").addEventListener("click", e => { const b = e.target.closest(".recent"); if (b) openDetail(b.dataset.id); });

/* ------------------------------------------------------------------ */
/* Bibliothèque                                                         */
/* ------------------------------------------------------------------ */
function dayLabel(d) {
  const t = new Date(); t.setHours(0, 0, 0, 0); const x = new Date(d); x.setHours(0, 0, 0, 0);
  const diff = Math.round((t - x) / 864e5);
  if (diff === 0) return "Aujourd'hui"; if (diff === 1) return "Hier";
  return new Date(d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}
const Library = {
  items: [],
  async load() {
    this.items = await E.list();
    this.render(this.items);
  },
  render(items) {
    const q = $("#search").value.trim().toLowerCase();
    const list = q ? items.filter(i => [i.title, i.resume_court, ...(i.mots_cles || [])].join(" ").toLowerCase().includes(q)) : items;
    if (!list.length) { $("#lib-list").innerHTML = `<p class="empty">${q ? "Aucun résultat" : "Rien pour l'instant.<br>Ton premier enregistrement apparaîtra ici."}</p>`; return; }
    let html = "", last = "";
    for (const i of list) {
      const day = i.created ? dayLabel(i.created) : "";
      if (day !== last) { html += `<div class="label">${esc(day.charAt(0).toUpperCase() + day.slice(1))}</div>`; last = day; }
      const time = i.created ? new Date(i.created).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
      const st = STATUS[i.status] || ["", ""];
      const meta = [time, i.duration_ms ? short(i.duration_ms / 1000) : "", st[1] === "done" ? tplById(i.template).label : st[0]].filter(Boolean).join(" · ");
      const sub = i.status === "error" ? (i.error || "") : i.resume_court;
      html += `<button class="item" data-id="${esc(i.id)}" ${i.status === "local" ? "data-local" : ""}>${waveAvatar(i.id, i.status, "sm")}
        <div class="body"><b>${esc(i.title)}</b><div class="meta">${esc(meta)}</div>${sub ? `<p>${esc(sub)}</p>` : ""}</div></button>`;
    }
    $("#lib-list").innerHTML = html;
  },
};
$("#search").addEventListener("input", () => Library.load());
$("#lib-list").addEventListener("click", e => { const c = e.target.closest(".item"); if (c) openDetail(c.dataset.id); });
$("#import-file").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const id = await E.importFile(f, { template: currentTpl, language: E.Settings.language });
    Library.load(); const r = await E.get(id); Progress.show(id, r.meta);
  } catch (err) { toast("Import impossible : " + err.message, 4000); }
  e.target.value = "";
});

/* ------------------------------------------------------------------ */
/* Détail                                                               */
/* ------------------------------------------------------------------ */
let D = null;
async function openDetail(id, keepTab) {
  D = await E.get(id); if (!D) return toast("Enregistrement introuvable");
  if (UI.view !== "detail") go("detail");
  const m = D.meta, s = D.summary || {};
  $("#d-title").textContent = m.title || s.titre || "Sans titre";
  const d = new Date(m.created);
  $("#d-meta").textContent = [d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    short(m.duration_ms / 1000), tplById(s.modele || m.template).label].join(" · ");
  Player.load(D);
  const kind = STATUS[m.status]?.[1];
  $("#d-status").innerHTML = kind === "work"
    ? `<div class="status-card"><span class="spin"></span><span class="grow">${m.error ? esc(m.error) : STATUS[m.status][0] + " en cours sur ton iPhone. Garde Pocket ouvert un instant."}</span></div>`
    : m.status === "error" ? `<div class="status-card">${icon("alert")}<span class="grow">${esc(m.error || "Erreur")}</span><button class="btn" id="btn-retry">Réessayer</button></div>`
    : m.error ? `<div class="status-card"><span class="grow muted">${esc(m.error)}</span></div>` : "";
  $("#btn-retry")?.addEventListener("click", async () => { await E.retry(id); openDetail(id, true); });
  renderSummary(); renderTranscript(); renderMindmap(); renderQA();
  if (!keepTab) showTab("summary");
  clearTimeout(openDetail._t);
  if (kind === "work") openDetail._t = setTimeout(() => UI.view === "detail" && D?.meta.id === id && openDetail(id, true), 2500);
}

/* Lecteur audio : enchaîne les morceaux stockés sur le téléphone */
const Player = {
  a: $("#audio"), rates: [1, 1.25, 1.5, 2], ri: 0, list: [], cur: 0, id: null,
  async load(r) {
    $("#player").hidden = !r.has_audio;
    if (this.id === r.meta.id && this.list.length) return this.update();
    this.list.forEach(x => URL.revokeObjectURL(x.url));
    this.id = r.meta.id; this.list = r.has_audio ? await E.playlist(r.meta.id) : []; this.cur = 0;
    if (!this.list.length) { this.a.removeAttribute("src"); return; }
    this.a.src = this.list[0].url; this.a.playbackRate = this.rates[this.ri]; this.update();
  },
  total() { return (D?.meta.duration_ms || 0) / 1000 || this.a.duration || 0; },
  time() { return (this.list[this.cur]?.offset || 0) + (this.a.currentTime || 0); },
  update() {
    const dur = this.total(), t = this.time();
    $("#fill").style.width = dur ? `${Math.min(100, (t / dur) * 100)}%` : "0";
    $("#t-cur").textContent = clock(t); $("#t-dur").textContent = clock(dur);
    $("#btn-play").innerHTML = this.a.paused ? `<svg class="i" viewBox="0 0 24 24" style="margin-left:2px">${P.play}</svg>`
      : `<svg class="i" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>`;
    const marks = (D?.meta.marks || []);
    if (dur && $$(".scrub .mark").length !== marks.length) {
      $$(".scrub .mark").forEach(x => x.remove());
      marks.forEach(ms => $("#scrub").insertAdjacentHTML("beforeend", `<span class="mark" style="left:${Math.min(99.5, ms / 10 / dur)}%"></span>`));
    }
    $$(".tseg").forEach(el => el.classList.toggle("now", !this.a.paused && t >= +el.dataset.start && t < +el.dataset.end));
  },
  async goTo(sec, play) {
    if (!this.list.length) return toast("Audio pas encore prêt");
    let i = 0; for (let k = 0; k < this.list.length; k++) if (this.list[k].offset <= sec) i = k;
    const local = Math.max(0, sec - this.list[i].offset);
    if (i !== this.cur || !this.a.src) {
      this.cur = i; this.a.src = this.list[i].url; this.a.playbackRate = this.rates[this.ri];
      await new Promise(res => this.a.addEventListener("loadedmetadata", res, { once: true }));
    }
    this.a.currentTime = local; if (play) this.a.play(); this.update();
  },
  seek(sec, play = true) { this.goTo(Math.max(0, sec - 1), play); },
  next() {
    if (this.cur + 1 >= this.list.length) return;
    this.cur++; this.a.src = this.list[this.cur].url; this.a.playbackRate = this.rates[this.ri]; this.a.play();
  },
};
["timeupdate", "play", "pause", "loadedmetadata"].forEach(ev => Player.a.addEventListener(ev, () => Player.update()));
Player.a.addEventListener("ended", () => Player.next());
$("#btn-play").onclick = () => Player.a.paused ? Player.a.play() : Player.a.pause();
$("#btn-speed").onclick = () => { Player.ri = (Player.ri + 1) % Player.rates.length; Player.a.playbackRate = Player.rates[Player.ri];
  $("#btn-speed").textContent = `${Player.rates[Player.ri]}×`.replace(".", ","); };
(() => {
  const s = $("#scrub"); let drag = false;
  const at = e => { const r = s.getBoundingClientRect(); const dur = Player.total();
    if (dur) Player.goTo(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur, !Player.a.paused); };
  s.addEventListener("pointerdown", e => { drag = true; s.setPointerCapture(e.pointerId); at(e); });
  s.addEventListener("pointermove", e => drag && at(e));
  s.addEventListener("pointerup", () => drag = false);
})();

function md(src) {
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<i>$2</i>")
    .replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g, '<button class="tl t-link" data-t="$1">$1</button>');
  let out = "", list = null;
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const raw of String(src || "").split("\n")) {
    const line = raw.trimEnd(); let m;
    if (!line.trim()) { close(); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)/))) { close(); const n = Math.min(4, m[1].length + 1); out += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = line.match(/^\s*[-*]\s+\[( |x)\]\s+(.*)/i))) { if (list !== "ul") { close(); out += "<ul>"; list = "ul"; } out += `<li>${inline(m[2])}</li>`; }
    else if ((m = line.match(/^\s*[-*•]\s+(.*)/))) { if (list !== "ul") { close(); out += "<ul>"; list = "ul"; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== "ol") { close(); out += "<ol>"; list = "ol"; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^>\s?(.*)/))) { close(); out += `<blockquote>${inline(m[1])}</blockquote>`; }
    else { close(); out += `<p>${inline(line)}</p>`; }
  }
  close(); return out;
}
const section = (title, html) => html ? `<div class="label">${title}</div>${html}` : "";
const lines = arr => arr?.length ? `<ul class="lines">${arr.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "";

function renderSummary() {
  const s = D.summary, el = $("#tab-summary");
  if (!s) { el.innerHTML = `<p class="empty">Le compte rendu apparaîtra ici dès que Claude l'aura écrit.</p>`; return; }
  const key = "pocket.done." + D.meta.id, done = JSON.parse(localStorage.getItem(key) || "[]");
  const actions = (s.actions || []).map((a, i) => `<button class="todo ${done.includes(i) ? "done" : ""}" data-i="${i}"><span class="c">${icon("check")}</span>
      <span>${esc(a.quoi)}${a.qui || a.echeance ? `<small>${esc([a.qui, a.echeance].filter(Boolean).join(" · "))}</small>` : ""}</span></button>`).join("");
  const moments = (s.moments_marques || []).map(m => `<li><button class="tl t-link" data-t="${esc(m.t)}">${esc(m.t)}</button>${esc(m.resume)}</li>`).join("");
  const quotes = (s.citations || []).map(c => `<li><button class="tl t-link" data-t="${esc(c.t)}">${esc(c.t)}</button>« ${esc(c.texte)} »</li>`).join("");
  el.innerHTML = `<p class="lead">${esc(s.resume_court)}</p>` +
    section("Actions", actions) +
    section("Décisions", lines(s.decisions)) +
    section("Moments marqués", moments && `<ul class="lines">${moments}</ul>`) +
    `<div class="md">${md(s.compte_rendu_md)}</div>` +
    section("Questions ouvertes", lines(s.questions_ouvertes)) +
    section("Citations", quotes && `<ul class="lines">${quotes}</ul>`) +
    section("Mots-clés", s.mots_cles?.length ? `<p class="kw">${esc(s.mots_cles.join(" · "))}</p>` : "");
  $$(".todo", el).forEach(b => b.onclick = () => {
    const set = new Set(JSON.parse(localStorage.getItem(key) || "[]")), i = +b.dataset.i;
    set.has(i) ? set.delete(i) : set.add(i); localStorage.setItem(key, JSON.stringify([...set]));
    b.classList.toggle("done", set.has(i)); navigator.vibrate?.(10);
  });
}
document.addEventListener("click", e => { const b = e.target.closest(".t-link"); if (b) Player.seek(hmsToSec(b.dataset.t)); });

function speakerName(lab) { return D.meta.speakers?.[lab] || `Intervenant ${lab}`; }
function renderTranscript() {
  const tr = D.transcript, el = $("#tr-list");
  if (!tr) { el.innerHTML = `<p class="empty">Transcription en cours…</p>`; return; }
  const q = $("#tr-search").value.trim().toLowerCase();
  const marks = (D.meta.marks || []).map(m => m / 1000);
  const hl = t => { const e = esc(t); if (!q) return e; return e.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), x => `<mark>${x}</mark>`); };
  let prev = null;
  el.innerHTML = tr.segments.filter(s => !q || s.text.toLowerCase().includes(q)).map(s => {
    const flag = marks.some(m => m >= s.start - 2 && m <= s.end + 2) ? `${icon("flag", "s flag")} ` : "";
    const who = s.speaker && s.speaker !== prev ? `<button class="who" data-spk="${esc(s.speaker)}">${esc(speakerName(s.speaker))}</button>` : "";
    prev = s.speaker;
    return `<div class="tseg" data-start="${s.start}" data-end="${s.end}"><button class="t" data-sec="${s.start}">${clock(s.start)}</button><div class="txt">${who}${flag}${hl(s.text)}</div></div>`;
  }).join("") || `<p class="empty">Aucun passage ne correspond</p>`;
}
$("#tr-search").addEventListener("input", renderTranscript);
$("#tr-list").addEventListener("click", async e => {
  const t = e.target.closest(".t"); if (t) return Player.seek(+t.dataset.sec);
  const w = e.target.closest(".who"); if (!w) return;
  const lab = w.dataset.spk, name = prompt(`Qui est « ${speakerName(lab)} » ?`, D.meta.speakers?.[lab] || "");
  if (name === null) return;
  const speakers = { ...(D.meta.speakers || {}), [lab]: name.trim() };
  if (!name.trim()) delete speakers[lab];
  D.meta = await E.setSpeakers(D.meta.id, speakers); renderTranscript();
  toast("Nom enregistré");
});

function renderMindmap() {
  const mm = D.summary?.carte_mentale, el = $("#tab-mindmap");
  if (!mm) { el.innerHTML = `<p class="empty">La carte apparaîtra avec le compte rendu.</p>`; return; }
  const node = (n, lvl) => { const kids = (n.enfants || []).filter(Boolean);
    return `<li><span class="n${Math.min(lvl, 2)}">${esc(n.titre)}</span>${kids.length ? `<ul>${kids.map(k => node(k, lvl + 1)).join("")}</ul>` : ""}</li>`; };
  el.innerHTML = `<div class="mm"><div class="mm-root">${esc(mm.titre)}</div><ul>${(mm.enfants || []).map(k => node(k, 1)).join("")}</ul></div>`;
}

function chatHTML(qa) { return qa.map(x => `<div class="q">${esc(x.q)}</div><div class="a md">${md(x.a)}</div>`).join(""); }
const SUGGEST = ["Quelles sont les prochaines étapes ?", "Rédige un mail de suivi", "Quels chiffres ont été cités ?", "Qu'est-ce qui a été décidé ?"];
function renderQA() {
  $("#qa-list").innerHTML = chatHTML(D.qa || []);
  $("#qa-suggest").innerHTML = (D.qa || []).length ? "" : SUGGEST.map(s => `<button type="button">${s}</button>`).join("");
}
async function askFlow(listEl, suggestEl, q, call) {
  suggestEl.innerHTML = "";
  listEl.insertAdjacentHTML("beforeend", `<div class="q">${esc(q)}</div><div class="a muted" data-wait><span class="spin"></span>&nbsp; Claude réfléchit…</div>`);
  const w = $("[data-wait]", listEl);
  try { const r = await call(); w.classList.remove("muted"); w.classList.add("md"); w.innerHTML = md(r.answer); w.removeAttribute("data-wait"); return r; }
  catch (err) { w.textContent = "Erreur : " + err.message; w.removeAttribute("data-wait"); }
}
$("#qa-suggest").addEventListener("click", e => { if (e.target.tagName === "BUTTON") { $("#qa-input").value = e.target.textContent; $("#qa-form").requestSubmit(); } });
$("#qa-form").addEventListener("submit", async e => {
  e.preventDefault(); const q = $("#qa-input").value.trim(); if (!q || !D) return; $("#qa-input").value = "";
  const r = await askFlow($("#qa-list"), $("#qa-suggest"), q, async () => ({ answer: await E.ask(D.meta.id, q) }));
  if (r) D.qa = [...(D.qa || []), { q, a: r.answer }];
});

$$("#d-tabs button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
function showTab(name) {
  $$("#d-tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
  $$("#view-detail .tab").forEach(t => t.classList.toggle("on", t.id === "tab-" + name));
}
$("#d-title").onclick = async () => {
  const t = prompt("Titre", $("#d-title").textContent); if (!t?.trim()) return;
  D.meta = await E.setTitle(D.meta.id, t.trim()); $("#d-title").textContent = t.trim();
};
async function shareToNotes(rec) {
  if (!rec?.summary) return toast("Pas encore de compte rendu");
  const text = E.notesText(rec);
  if (navigator.share) { try { await navigator.share({ title: rec.meta.title || rec.summary.titre, text }); } catch (e) {} }
  else { await navigator.clipboard.writeText(text); toast("Copié · colle-le dans Notes"); }
}
$("#btn-share").onclick = () => shareToNotes(D);
$("#btn-more").onclick = () => {
  const sheet = Sheet.open(`<div class="sheet-head"><div><b>${esc($("#d-title").textContent)}</b><small>${esc($("#d-meta").textContent)}</small></div><button class="x" data-close data-i="x"></button></div>
    <div style="margin-top:8px">
      <button class="opt" data-a="tpl">${icon("layout")}<div><b>Changer de modèle</b><small>Actuel : ${esc(tplById(D.summary?.modele || D.meta.template).label)}</small></div></button>
      <button class="opt" data-a="regen">${icon("refresh")}<div><b>Réécrire le compte rendu</b><small>Avec les noms d'intervenants à jour</small></div></button>
      <button class="opt" data-a="copy">${icon("copy")}<div><b>Copier le compte rendu</b></div></button>
      <button class="opt" data-a="voices">${icon("people")}<div><b>Séparer les voix</b><small>Claude retrouve qui parle, puis réécrit le compte rendu</small></div></button>
      <button class="opt" data-a="notes">${icon("notes")}<div><b>Envoyer dans Notes</b><small>Partager → Notes : compte rendu et transcription</small></div></button>
      <button class="opt danger" data-a="del">${icon("trash")}<div><b>Supprimer</b></div></button>
    </div>`);
  sheet.addEventListener("click", async e => {
    const a = e.target.closest(".opt")?.dataset.a; if (!a) return;
    const id = D.meta.id;
    if (a === "tpl") return pickTemplate(D.summary?.modele || D.meta.template, "Changer de modèle", async t => {
      await E.regenerate(id, t); toast("Claude réécrit le compte rendu"); openDetail(id, true); });
    Sheet.close(true);
    if (a === "voices") { await E.resplitVoices(id); toast("Claude sépare les voix"); openDetail(id, true); }
    if (a === "regen") { await E.regenerate(id, D.summary?.modele || D.meta.template); toast("Claude réécrit le compte rendu"); openDetail(id, true); }
    if (a === "copy") { const s = D.summary; if (!s) return toast("Pas encore de compte rendu");
      const acts = (s.actions || []).map(x => `- [ ] ${x.quoi}${x.qui ? ` (${x.qui})` : ""}`).join("\n");
      await navigator.clipboard.writeText(`# ${$("#d-title").textContent}\n\n${s.resume_court}\n\n${s.compte_rendu_md}\n\n${acts ? "## Actions\n" + acts : ""}`); toast("Copié"); }
    if (a === "notes") shareToNotes(D);
    if (a === "del") { if (!confirm("Supprimer cet enregistrement (audio, texte, compte rendu) de ton iPhone ? Ce qui a été envoyé dans Notes reste.")) return;
      await E.remove(id); toast("Supprimé"); go("library"); }
  });
};
$("#btn-back").onclick = () => go(UI.prev || "library");

/* ------------------------------------------------------------------ */
/* Demander à toute la bibliothèque                                     */
/* ------------------------------------------------------------------ */
const LIB_SUGGEST = ["Qu'est-ce que je dois faire cette semaine ?", "Résume mes cours du mois", "Quelles idées ai-je notées récemment ?"];
$("#lib-suggest").innerHTML = LIB_SUGGEST.map(s => `<button type="button">${s}</button>`).join("");
$("#lib-suggest").addEventListener("click", e => { if (e.target.tagName === "BUTTON") { $("#lib-qa-input").value = e.target.textContent; $("#lib-qa-form").requestSubmit(); } });
$("#lib-qa-form").addEventListener("submit", async e => {
  e.preventDefault(); const q = $("#lib-qa-input").value.trim(); if (!q) return; $("#lib-qa-input").value = "";
  askFlow($("#lib-qa"), $("#lib-suggest"), q, async () => ({ answer: await E.askLibrary(q) }));
});

/* ------------------------------------------------------------------ */
/* Navigation, réglages                                                 */
/* ------------------------------------------------------------------ */
function go(view) {
  if (view === "detail") UI.prev = UI.view === "detail" ? UI.prev : UI.view;
  UI.view = view;
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + view));
  $$(".dock button").forEach(b => b.classList.toggle("on", b.dataset.view === view || (view === "detail" && b.dataset.view === (UI.prev || "library"))));
  if (view === "library") Library.load();
  if (view === "record") Recents.load();
  if (view !== "detail") Player.a.pause();
  window.scrollTo(0, 0);
}
$$(".dock button").forEach(b => b.onclick = () => go(b.dataset.view));

function openSettings(first) {
  const S = E.Settings, lang = S.language;
  const sheet = Sheet.open(`<div class="sheet-head"><img src="icon-192.png" alt=""><div><b>${first ? "Bienvenue dans Pocket" : "Réglages"}</b><small>Tout reste sur ton iPhone · version 4</small></div><button class="x" data-close data-i="x"></button></div>
    ${first ? `<p class="note" style="text-align:left;margin-top:14px">Pocket a besoin de deux clés : Groq pour transcrire (gratuit) et Claude pour les comptes rendus (payé à l'usage). Elles restent sur ce téléphone.</p>` : ""}
    <div class="label">Clé Groq · transcription</div>
    <label class="search"><span data-i="key" class="s"></span><input id="k-groq" type="password" placeholder="gsk_…" autocomplete="off" value="${esc(S.groqKey)}"></label>
    <p class="note" style="text-align:left;margin-top:6px">console.groq.com/keys → Create API Key</p>
    <div class="label">Clé Claude · comptes rendus</div>
    <label class="search"><span data-i="key" class="s"></span><input id="k-claude" type="password" placeholder="sk-ant-api…" autocomplete="off" value="${esc(S.claudeKey)}"></label>
    <p class="note" style="text-align:left;margin-top:6px">console.anthropic.com → API Keys, avec un peu de crédit dans Billing</p>
    <div class="label">Modèle Claude</div>
    <div>${E.MODELS.map(m => `<button class="opt" data-model="${m.id}"><div><b>${m.label}</b><small>${m.note}</small></div>${m.id === S.model ? icon("check", "ok") : ""}</button>`).join("")}</div>
    <div class="label">Langue parlée</div>
    <div class="seg" id="lang-seg" style="margin-top:0">${[["fr", "Français"], ["en", "Anglais"], ["auto", "Détection"]].map(([v, l]) => `<button data-v="${v}" class="${v === lang ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="label">Qui es-tu ? (aide Claude, reste sur l'iPhone)</div>
    <label class="search"><input id="k-profile" placeholder="Ex. : Prénom, étudiant en école de commerce" value="${esc(S.profile)}"></label>
    <div class="label">Mots à bien reconnaître</div>
    <label class="search"><input id="k-vocab" placeholder="Noms, écoles, marques…" value="${esc(S.vocabulary)}"></label>
    <div class="sheet-foot"><button class="btn ghost" id="k-test">Tester</button><button class="btn" id="k-save">Enregistrer</button></div>
    <p class="note" id="k-result" style="text-align:left"></p>
    ${window.matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "" : `<p class="note" style="text-align:left">Pour l'installer : Partager → Sur l'écran d'accueil.</p>`}`);
  $$("#lang-seg button", sheet).forEach(b => b.onclick = () => { S.set("lang", b.dataset.v); $$("#lang-seg button", sheet).forEach(x => x.classList.toggle("on", x === b)); });
  $$("[data-model]", sheet).forEach(b => b.onclick = () => {
    S.set("model", b.dataset.model);
    $$("[data-model]", sheet).forEach(x => { x.querySelector(".ok")?.remove(); if (x === b) x.insertAdjacentHTML("beforeend", icon("check", "ok")); });
  });
  const save = () => {
    const clean = v => v.trim().replace(/\s+/g, "");
    const once = v => v.length % 2 === 0 && v.slice(0, v.length / 2) === v.slice(v.length / 2) ? v.slice(0, v.length / 2) : v;  // collée deux fois
    S.set("groqKey", once(clean($("#k-groq").value)));
    S.set("claudeKey", once(clean($("#k-claude").value)));
    S.set("vocab", $("#k-vocab").value.trim());
    S.set("profile", $("#k-profile").value.trim());
    UI.queue(); E.kick();
  };
  $("#k-save").onclick = () => { save(); Sheet.close(); toast(E.Settings.ready ? "Réglages enregistrés" : "Il manque une clé"); };
  $("#k-test").onclick = async () => {
    save(); $("#k-result").innerHTML = `<span class="spin"></span>&nbsp; Test en cours…`;
    const r = await E.testKeys();
    const line = (ok, name, msg) => `<span style="color:${ok ? "var(--green)" : "var(--red)"}">${ok ? "✓" : "✕"} ${name} : ${esc(msg)}</span>`;
    $("#k-result").innerHTML = line(r.groq, "Groq", r.groqMsg) + "<br>" + line(r.claude, "Claude", r.claudeMsg);
  };
}
$("#btn-settings").onclick = () => openSettings(false);

/* Démarrage */
E.onChange(id => {
  UI.queue();
  if (UI.view === "record") Recents.load();
  if (UI.view === "library") Library.load();
  if (Progress.id === id) Progress.refresh(id);
});

(async function init() {
  hydrateIcons();
  renderTplButton(); drawWave();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  await E.recoverStale(null);
  UI.queue(); Recents.load(); E.kick();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if (!E.Settings.ready) openSettings(true);
})();
