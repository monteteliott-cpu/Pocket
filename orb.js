/* Pocket — l'orbe : une membrane nacrée qui respire, écoute et se replie.
   Canvas 2D pur (pas de WebGL) pour rester léger sur iPhone.
   États : idle · recording · paused · stopping */

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

// Quelques nappes superposées : chacune est une boucle déformée, légèrement décalée.
// Leur superposition en mode additif donne l'effet de ruban nacré qui se tord.
const LAYERS = [
  { rot: 0.0, sc: 1.00, spd: 1.00, ph: 0.0, w: 2.2 },
  { rot: 0.35, sc: 0.95, spd: 0.85, ph: 0.9, w: 1.3 },
  { rot: -0.4, sc: 0.90, spd: 1.15, ph: 2.2, w: 1.0 },
];
// Harmoniques de la déformation (k = nombre de lobes)
const HARM = [
  { k: 2, a: 0.11, w: 0.45 },
  { k: 3, a: 0.045, w: -0.7 },
  { k: 4, a: 0.018, w: 1.05 },
];
const STATES = {
  //            taille  déform.  vitesse  éclat  couleur(0 gris → 1 nacré)
  idle:      { size: 0.62, morph: 0.55, speed: 0.35, glow: 0.45, sat: 0.85 },
  recording: { size: 0.86, morph: 1.00, speed: 1.00, glow: 0.95, sat: 1.00 },
  paused:    { size: 0.68, morph: 0.25, speed: 0.12, glow: 0.28, sat: 0.25 },
  stopping:  { size: 0.04, morph: 0.10, speed: 1.60, glow: 1.60, sat: 1.00 },
};

export class Orb {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext("2d");
    this.t = Math.random() * 100; this.last = 0; this.level = 0; this.lvl = 0;
    this.cur = { ...STATES.idle }; this.target = STATES.idle; this.state = "idle";
    this.flash = 0; this.running = false; this.dpr = 1;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => document.hidden ? this.stop() : this.start());
    this.start();
  }
  resize() {
    const r = this.c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr; this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr);
  }
  setState(s) {
    if (!STATES[s] || s === this.state) return;
    if (s === "stopping") this.flash = 1;
    this.state = s; this.target = STATES[s];
  }
  /** niveau sonore 0..1 (micro) */
  setLevel(v) { this.level = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame(n => this.frame(n)); }
  stop() { this.running = false; }

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    // transitions douces entre états
    const k = 1 - Math.exp(-dt * (this.state === "stopping" ? 7 : 3.2));
    for (const key in this.cur) this.cur[key] = lerp(this.cur[key], this.target[key], k);
    this.lvl = lerp(this.lvl, this.level, 1 - Math.exp(-dt * 12));
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.t += dt * this.cur.speed * (1 + this.lvl * 1.8);
    if (this.c.width !== Math.round(this.c.getBoundingClientRect().width * this.dpr)) this.resize();
    try { this.draw(); } catch (e) { if (!this._warned) { this._warned = true; console.warn("orbe :", e); } }
    requestAnimationFrame(n => this.frame(n));
  }

  shape(layer, R, steps = 72) {
    const { t } = this, m = this.cur.morph * (1 + this.lvl * 1.4);
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * TAU;
      let r = 1;
      for (const h of HARM) r += h.a * m * Math.sin(h.k * th + t * h.w * layer.spd + layer.ph + h.k);
      // pincement qui donne l'aspect de goutte / ruban qui se tord
      r *= 1 + 0.10 * m * Math.sin(th * 1 + t * 0.4 + layer.ph) * Math.cos(t * 0.27 + layer.rot);
      const a = th + layer.rot + t * 0.12 * layer.spd;
      pts.push([Math.cos(a) * r * R * layer.sc, Math.sin(a) * r * R * layer.sc * (0.92 + 0.08 * Math.sin(t * 0.5 + layer.ph))]);
    }
    return pts;
  }

  path(ctx, pts) {
    // courbe lissée (Catmull-Rom → Bézier)
    const n = pts.length;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (i === 0) ctx.moveTo(p1[0], p1[1]);
      ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    ctx.closePath();
  }

  draw() {
    const { ctx, dpr, cur, t } = this, W = this.w, H = this.h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const R = Math.min(W, H) * 0.34 * cur.size * (1 + this.lvl * 0.10);
    if (!(R >= 0.5) || W < 8 || H < 8) return;
    const glow = cur.glow + this.flash * 1.2 + this.lvl * 0.4;
    const sat = cur.sat;
    // palette nacrée, désaturée en pause
    const mix = (c) => c.map((v, i) => Math.round(lerp(150 + i * 4, v, sat)));
    const teal = mix([94, 242, 198]), mint = mix([196, 255, 236]), pink = mix([245, 163, 224]), violet = mix([150, 140, 255]);
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

    ctx.save();
    ctx.translate(W / 2, H / 2);

    // halo
    const edge = Math.min(W, H) / 2 - 2;   // le halo s'éteint avant le bord du canvas
    const halo = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, Math.min(R * 2.1, edge));
    halo.addColorStop(0, rgba(teal, 0.18 * glow));
    halo.addColorStop(0.5, rgba(teal, 0.06 * glow));
    halo.addColorStop(1, rgba(teal, 0));
    ctx.fillStyle = halo; ctx.fillRect(-W / 2, -H / 2, W, H);

    ctx.globalCompositeOperation = "lighter";
    // corps : remplissage gélatineux
    const body = this.shape(LAYERS[0], R);
    const fill = ctx.createRadialGradient(-R * 0.25, -R * 0.35, R * 0.1, 0, 0, R * 1.2);
    fill.addColorStop(0, rgba(mint, 0.34 * glow));
    fill.addColorStop(0.6, rgba(teal, 0.20 * glow));
    fill.addColorStop(1, rgba(violet, 0.10 * glow));
    this.path(ctx, body); ctx.fillStyle = fill; ctx.fill();
    // bord lumineux (membrane)
    ctx.strokeStyle = rgba(teal, 0.10 * glow); ctx.lineWidth = R * 0.22; ctx.stroke();
    ctx.strokeStyle = rgba(mint, 0.10 * glow); ctx.lineWidth = R * 0.09; ctx.stroke();

    // pli intérieur : la torsion du ruban
    const fa = t * 0.35, fx = Math.cos(fa) * R * 0.55, fy = Math.sin(fa * 0.8) * R * 0.25;
    const fold = ctx.createLinearGradient(-R, -R, R, R);
    fold.addColorStop(0, rgba(teal, 0)); fold.addColorStop(0.5, rgba(mint, 0.55 * glow)); fold.addColorStop(1, rgba(pink, 0));
    ctx.beginPath();
    ctx.moveTo(-R * 0.7, R * 0.45);
    ctx.bezierCurveTo(-R * 0.2 + fx, R * 0.1 + fy, R * 0.1 - fx, -R * 0.2 - fy, R * 0.55, -R * 0.6);
    ctx.strokeStyle = fold; ctx.lineWidth = R * 0.05; ctx.globalAlpha = 0.5; ctx.stroke();
    ctx.lineWidth = 1.2; ctx.globalAlpha = 0.9; ctx.stroke(); ctx.globalAlpha = 1;

    // nappes nacrées
    LAYERS.forEach((L, i) => {
      const pts = this.shape(L, R);
      const ang = t * 0.3 * L.spd + L.rot;
      const g = ctx.createLinearGradient(Math.cos(ang) * -R, Math.sin(ang) * -R, Math.cos(ang) * R, Math.sin(ang) * R);
      g.addColorStop(0, rgba(teal, 0.0));
      g.addColorStop(0.25, rgba(teal, 0.55 * glow));
      g.addColorStop(0.5, rgba(mint, 0.85 * glow));
      g.addColorStop(0.72, rgba(pink, 0.55 * glow));
      g.addColorStop(1, rgba(violet, 0.15 * glow));
      this.path(ctx, pts);
      // faux flou : trait large et pâle, puis trait fin et vif
      ctx.strokeStyle = g; ctx.globalAlpha = i === 0 ? 0.35 : 0.15; ctx.lineWidth = L.w * (i === 0 ? 9 : 5); ctx.stroke();
      ctx.globalAlpha = i === 0 ? 1 : 0.55; ctx.lineWidth = L.w * (i === 0 ? 1.6 : 1); ctx.stroke();
    });
    ctx.globalAlpha = 1;

    // reflet spéculaire
    const hl = ctx.createRadialGradient(-R * 0.32, -R * 0.38, 0, -R * 0.32, -R * 0.38, R * 0.55);
    hl.addColorStop(0, `rgba(255,255,255,${0.30 * glow})`);
    hl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl; this.path(ctx, body); ctx.fill();

    // éclat à l'arrêt
    if (this.flash > 0) {
      const f = ctx.createRadialGradient(0, 0, 0, 0, 0, edge);
      f.addColorStop(0, `rgba(230,255,248,${0.7 * this.flash})`);
      f.addColorStop(1, "rgba(230,255,248,0)");
      ctx.fillStyle = f; ctx.fillRect(-W / 2, -H / 2, W, H);
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
  }
}
