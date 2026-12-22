/* Streak celebration: seven original gourd spirits, one per streak day, and a diamond merge on milestones.
   Everything is drawn here on one canvas (no image files). Which scene plays is decided by Engine.celebration();
   this file only draws. Inspired by the folk tale of the seven gourd brothers; the spirits are our own design. */
const Celebrate = (() => {
  // ---------- The spirits ----------
  const SPIRITS = [
    { c: "#E8402C", hi: "#FF9A73", dark: "#4A0904", word: "力量", py: "lìliàng", en: "strength" },
    { c: "#F27A1A", hi: "#FFC27A", dark: "#4A2103", word: "千里眼", py: "qiānlǐyǎn", en: "far sight" },
    { c: "#E7AE0B", hi: "#FFE68A", dark: "#4A3300", word: "刀枪不入", py: "dāoqiāng bú rù", en: "invulnerable" },
    { c: "#2FA84F", hi: "#8BF0A0", dark: "#05300F", word: "烈火", py: "lièhuǒ", en: "blazing fire" },
    { c: "#14B8CC", hi: "#8AF2FF", dark: "#023A42", word: "漩涡", py: "xuánwō", en: "whirlpool" },
    { c: "#2563EB", hi: "#93B8FF", dark: "#061A4D", word: "隐身", py: "yǐnshēn", en: "invisible" },
    { c: "#9333EA", hi: "#D9A8FF", dark: "#2A0647", word: "宝葫芦", py: "bǎo húlu", en: "magic gourd" },
  ];
  const DIAMOND = { c: "#BFE9FF", hi: "#FFFFFF", dark: "#24445E", word: "钻石", py: "zuànshí", en: "diamond" };

  // ---------- Small helpers ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a)); // progress of t through [a, b]
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  const E = {
    out: t => 1 - Math.pow(1 - t, 3),
    in: t => t * t * t,
    inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  // A speed curve summed once into a table: angle(t) = the integral of w from 0 to t. The drawing and the sound both read it.
  function integrate(w, end, step = 1 / 240) {
    const n = Math.ceil(end / step) + 1, tab = new Float64Array(n);
    for (let i = 1; i < n; i++) tab[i] = tab[i - 1] + w((i - 0.5) * step) * step;
    return t => { const x = clamp(t / step, 0, n - 1), i = Math.floor(x); return i >= n - 1 ? tab[n - 1] : tab[i] + (tab[i + 1] - tab[i]) * (x - i); };
  }
  const sprites = new Map(); // a soft round glow per colour, drawn once: far cheaper than a gradient per particle
  function sprite(colour) {
    let s = sprites.get(colour);
    if (!s) {
      s = document.createElement("canvas"); s.width = s.height = 64; const c = s.getContext("2d"), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, hexA(colour, 1)); g.addColorStop(0.4, hexA(colour, 0.35)); g.addColorStop(1, hexA(colour, 0)); c.fillStyle = g; c.fillRect(0, 0, 64, 64); sprites.set(colour, s);
    }
    return s;
  }

  function glow(ctx, x, y, r, colour, a = 1) {
    if (r <= 0 || a <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hexA(colour, a)); g.addColorStop(0.4, hexA(colour, a * 0.35)); g.addColorStop(1, hexA(colour, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function background(env, inner, outer, k = 1) {
    const { ctx, W, H } = env;
    ctx.fillStyle = outer; ctx.fillRect(-40, -40, W + 80, H + 80);
    const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.max(W, H) * 0.8);
    g.addColorStop(0, hexA(inner, 0.95 * k)); g.addColorStop(1, hexA(inner, 0));
    ctx.fillStyle = g; ctx.fillRect(-40, -40, W + 80, H + 80);
  }
  function bolt(ctx, x1, y1, x2, y2, colour, width = 3, jag = 0.18) {
    const pts = [[x1, y1]], n = 9, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    for (let i = 1; i < n; i++) { const t = i / n, off = rand(-1, 1) * len * jag; pts.push([x1 + dx * t - (dy / len) * off, y1 + dy * t + (dx / len) * off]); }
    pts.push([x2, y2]);
    for (const [w, col] of [[width * 3.5, hexA(colour, 0.35)], [width, "#FFFFFF"]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = "round"; ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
  }

  // ---------- Particles ----------
  function Particles() {
    const list = [];
    return {
      list,
      add(p) { list.push(Object.assign({ vx: 0, vy: 0, ax: 0, ay: 0, drag: 1, age: 0, life: 1, size: 3, shape: "dot", a: 1, rot: 0, vr: 0 }, p)); },
      step(dt) {
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          p.age += dt; if (p.age >= p.life) { list.splice(i, 1); continue; }
          if (p.to) { const dx = p.to.x - p.x, dy = p.to.y - p.y, d = Math.hypot(dx, dy) || 1; p.vx += (dx / d) * p.to.k * dt; p.vy += (dy / d) * p.to.k * dt; if (p.swirl) { p.vx += (-dy / d) * p.swirl * dt; p.vy += (dx / d) * p.swirl * dt; } if (d < (p.to.r || 6)) { list.splice(i, 1); continue; } }
          if (p.turb) p.vx += (Math.random() * 2 - 1) * p.turb * dt; // flicker sideways, like flame
          p.vx = (p.vx + p.ax * dt) * Math.pow(p.drag, dt * 60); p.vy = (p.vy + p.ay * dt) * Math.pow(p.drag, dt * 60);
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        }
      },
      draw(ctx) {
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        for (const p of list) {
          const f = p.age / p.life, a = p.a * (p.fadeIn ? Math.min(1, f * 5) : 1) * (1 - Math.pow(f, 2)), s = p.size * (p.grow ? 1 + f * p.grow : 1);
          if (a <= 0.01) continue;
          ctx.globalAlpha = a; ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
          if (p.shape === "spark") { ctx.lineWidth = s; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); }
          else if (p.shape === "shard") { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.6, s * 0.4); ctx.closePath(); ctx.fill(); ctx.restore(); }
          else if (p.shape === "flame") { if (s > 0) { const c = p.ramp ? p.ramp[Math.min(p.ramp.length - 1, Math.floor(f * p.ramp.length + (p.r0 || 0)))] : p.c; ctx.drawImage(sprite(c), p.x - s, p.y - s * (p.tall || 1), s * 2, s * 2 * (p.tall || 1)); } } // ramp: colour by age
          else if (p.shape === "soft") { ctx.globalAlpha = 1; glow(ctx, p.x, p.y, s, p.c, a * 0.6); }
          else { ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.fill(); }
        }
        ctx.restore();
      },
    };
  }
  // Particles that stream in from the edges towards a point.
  function gather(env, x, y, colour, n, speed = 520) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), r = Math.max(env.W, env.H) * rand(0.55, 0.8);
      env.P.add({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: 0, vy: 0, to: { x, y, k: speed, r: 10 }, swirl: rand(-120, 120), drag: 0.97, life: rand(1.2, 2), size: rand(1.5, 3.5), c: colour, fadeIn: 1 });
    }
  }
  function burst(env, x, y, colours, n, speed = 600, shape = "spark", gravity = 0) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(0.3, 1) * speed;
      env.P.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: gravity, drag: 0.95, life: rand(0.6, 1.4), size: rand(1.5, shape === "shard" ? 9 : 3.5), shape, c: colours[i % colours.length], rot: rand(0, TAU), vr: rand(-8, 8) });
    }
  }

  // ---------- The gourd spirit ----------
  // (x, y) is the centre of the lower bulb, R its radius. o: alpha, scaleX/scaleY, metal 0..1, eye 0..1 glow,
  // lid 0..1 (top lifts off), ghost (outline only), diamond, rot (spin round the middle).
  function gourdPath(ctx, x, y, R, top = true, bottom = true) {
    ctx.beginPath();
    if (bottom) { ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, TAU); ctx.moveTo(x + R * 0.44, y - R * 0.92); ctx.ellipse(x, y - R * 0.92, R * 0.44, R * 0.32, 0, 0, TAU); }
    if (top) { ctx.moveTo(x + R * 0.62, y - R * 1.32); ctx.arc(x, y - R * 1.32, R * 0.62, 0, TAU); }
  }
  function gourd(env, x, y, R, sp, o = {}) {
    const { ctx } = env, a = o.alpha ?? 1; if (a <= 0.01 || R <= 0.5) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(o.scaleX ?? 1, o.scaleY ?? 1); ctx.translate(-x, -y);
    if (o.rot) { ctx.translate(x, y - R * 0.6); ctx.rotate(o.rot); ctx.translate(-x, -(y - R * 0.6)); }
    if (o.aura) glow(ctx, x, y - R * 0.5, R * 3.2, sp.c, o.aura);
    const lid = o.lid || 0, lift = lid * R * 0.9, tilt = lid * -0.5;
    const fill = (top, bottom) => {
      if (o.ghost) { ctx.strokeStyle = hexA(sp.hi, 0.95); ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -env.t * 40; gourdPath(ctx, x, y, R, top, bottom); ctx.stroke(); ctx.setLineDash([]); return; }
      const g = ctx.createRadialGradient(x - R * 0.4, y - R * 1.1, R * 0.1, x, y - R * 0.3, R * 2.1);
      if (o.diamond) { g.addColorStop(0, "#FFFFFF"); g.addColorStop(0.35, "#D8F3FF"); g.addColorStop(0.7, "#8FD3FF"); g.addColorStop(1, "#3E6E99"); }
      else { g.addColorStop(0, sp.hi); g.addColorStop(0.45, sp.c); g.addColorStop(1, sp.dark); }
      ctx.fillStyle = g; gourdPath(ctx, x, y, R, top, bottom); ctx.fill();
      if (o.metal) { // iron skin: hard bands of light and dark gold, then a moving sheen
        const m = ctx.createLinearGradient(x - R, y - R * 2, x + R, y + R);
        m.addColorStop(0, "#FFF6CC"); m.addColorStop(0.25, "#C9A227"); m.addColorStop(0.45, "#FFF0A8"); m.addColorStop(0.6, "#8A6A0C"); m.addColorStop(0.85, "#E9C64A"); m.addColorStop(1, "#5C4504");
        ctx.globalAlpha = a * o.metal; ctx.fillStyle = m; gourdPath(ctx, x, y, R, top, bottom); ctx.fill(); ctx.globalAlpha = a;
      }
      if (o.diamond || o.metal) { // facets or sheen, clipped to the gourd
        ctx.save(); gourdPath(ctx, x, y, R, top, bottom); ctx.clip();
        if (o.diamond) {
          ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.2;
          for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * R * 0.45, y - R * 2.1); ctx.lineTo(x + i * R * 0.45 + R * 0.9, y + R); ctx.moveTo(x + i * R * 0.45, y - R * 2.1); ctx.lineTo(x + i * R * 0.45 - R * 0.9, y + R); ctx.stroke(); }
          const hue = (env.t * 90) % 360, r = ctx.createLinearGradient(x - R, y - R, x + R, y + R);
          r.addColorStop(0, `hsla(${hue},100%,70%,.35)`); r.addColorStop(0.5, `hsla(${hue + 120},100%,70%,.15)`); r.addColorStop(1, `hsla(${hue + 240},100%,70%,.35)`);
          ctx.fillStyle = r; ctx.fillRect(x - R * 2, y - R * 3, R * 4, R * 5);
        }
        const sx = x - R * 2 + ((env.t * 0.9) % 1.6) * R * 4;
        const sh = ctx.createLinearGradient(sx - R * 0.4, 0, sx + R * 0.4, 0);
        sh.addColorStop(0, "rgba(255,255,255,0)"); sh.addColorStop(0.5, `rgba(255,255,255,${o.diamond ? 0.7 : 0.55 * (o.metal || 0)})`); sh.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sh; ctx.fillRect(x - R * 2, y - R * 3, R * 4, R * 5); ctx.restore();
      }
    };
    fill(false, true); // body
    if (!o.ghost) { // waist band
      ctx.strokeStyle = hexA(o.diamond ? "#FFFFFF" : sp.dark, 0.45); ctx.lineWidth = R * 0.07;
      ctx.beginPath(); ctx.ellipse(x, y - R * 0.86, R * 0.4, R * 0.1, 0, 0, Math.PI); ctx.stroke();
    }
    ctx.save(); // top bulb, stem and leaf: lift and tilt off when the lid opens
    ctx.translate(x, y - R * 1.0 - lift); ctx.rotate(tilt); ctx.translate(-x, -(y - R * 1.0));
    fill(true, false);
    if (!o.ghost) {
      ctx.fillStyle = "#6B4A1F"; ctx.beginPath(); ctx.roundRect(x - R * 0.08, y - R * 2.17, R * 0.16, R * 0.3, R * 0.05); ctx.fill();
      ctx.fillStyle = "#3FAF4A"; ctx.beginPath(); ctx.ellipse(x + R * 0.28, y - R * 2.1, R * 0.26, R * 0.11, -0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(x - R * 0.22, y - R * 1.52, R * 0.16, R * 0.1, -0.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (lid > 0) glow(ctx, x, y - R * 1.05, R * (0.8 + lid * 1.2), sp.hi, 0.9 * lid); // the open mouth shines
    if (!o.ghost) {
      ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.ellipse(x - R * 0.45, y - R * 0.35, R * 0.28, R * 0.17, -0.7, 0, TAU); ctx.fill();
      // face: two round eyes and a small smile
      const ey = y - R * 0.18, ex = R * 0.3, er = R * 0.12;
      if (o.eye) { glow(ctx, x - ex, ey, R * (0.5 + o.eye), "#FFE9A8", o.eye); glow(ctx, x + ex, ey, R * (0.5 + o.eye), "#FFE9A8", o.eye); }
      for (const s of [-1, 1]) {
        ctx.fillStyle = o.eye > 0.5 ? "#FFF7D6" : "#1B0F08"; ctx.beginPath(); ctx.ellipse(x + s * ex, ey, er * 0.85, er, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.arc(x + s * ex - er * 0.25, ey - er * 0.35, er * 0.3, 0, TAU); ctx.fill();
      }
      ctx.strokeStyle = "#1B0F08"; ctx.lineWidth = Math.max(1.5, R * 0.05); ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(x, y + R * 0.02, R * 0.14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- The streak number ----------
  // Drawn once to its own canvas (glow and all), then placed each frame: crisp and cheap.
  function numberSprite(n, size, sp, dpr, style = "plain") {
    const text = String(n), cv = document.createElement("canvas"), c = cv.getContext("2d");
    const font = `800 ${size}px ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif`;
    c.font = font; const w = c.measureText(text).width, pad = size * 0.4;
    cv.width = Math.ceil((w + pad * 2) * dpr); cv.height = Math.ceil((size * 1.05 + pad * 2) * dpr);
    c.scale(dpr, dpr); c.font = font; c.textAlign = "center"; c.textBaseline = "middle";
    const X = w / 2 + pad, Y = (size * 1.05) / 2 + pad;
    const fill = c.createLinearGradient(0, Y - size / 2, 0, Y + size / 2);
    if (style === "metal") { fill.addColorStop(0, "#FFF9DB"); fill.addColorStop(0.45, "#F5C842"); fill.addColorStop(0.55, "#A87C0A"); fill.addColorStop(1, "#FFE27A"); }
    else if (style === "prism") { fill.addColorStop(0, "#FFFFFF"); fill.addColorStop(0.5, "#E6F7FF"); fill.addColorStop(1, "#B6E4FF"); }
    else { fill.addColorStop(0, "#FFFFFF"); fill.addColorStop(1, sp.hi); }
    c.shadowColor = style === "prism" ? "#FFFFFF" : sp.c; c.shadowBlur = size * 0.3;
    c.fillStyle = fill; c.fillText(text, X, Y); c.shadowBlur = size * 0.12; c.fillText(text, X, Y); c.shadowBlur = 0;
    c.lineWidth = size * 0.045; c.strokeStyle = style === "prism" ? "rgba(70,120,170,.8)" : hexA(sp.dark, 0.85); c.strokeText(text, X, Y);
    c.fillStyle = fill; c.fillText(text, X, Y);
    return { cv, w: cv.width / dpr, h: cv.height / dpr };
  }
  function drawNumber(env, x, y, o = {}) {
    const { ctx } = env, s = env.num, k = o.scale ?? 1, a = o.alpha ?? 1; if (a <= 0.01 || k <= 0.01) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y);
    if (o.stretch) { ctx.rotate(o.stretch.a); ctx.scale(o.stretch.k, 1 / o.stretch.k); ctx.rotate(-o.stretch.a); } // pulled long towards a point
    if (o.rot) ctx.rotate(o.rot); ctx.scale(k, k);
    if (o.clipY != null) { ctx.beginPath(); ctx.rect(-s.w, -s.h / 2, s.w * 2, (o.clipY - y) / k + s.h / 2); ctx.clip(); }
    if (o.slices) { // seen through a moving ghost: bands slide sideways near it
      const n = 18, bh = s.h / n;
      for (let i = 0; i < n; i++) { const by = -s.h / 2 + i * bh, off = o.slices(y + (by + bh / 2) * k); ctx.drawImage(s.cv, 0, (i * bh) * (s.cv.height / s.h), s.cv.width, bh * (s.cv.height / s.h), -s.w / 2 + off, by, s.w, bh + 0.5); }
    } else ctx.drawImage(s.cv, -s.w / 2, -s.h / 2, s.w, s.h);
    ctx.restore();
  }
  function shockwave(env, x, y, f, colour, maxR, width = 14) {
    if (f <= 0 || f >= 1) return; const { ctx } = env;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 1 - f;
    ctx.strokeStyle = colour; ctx.lineWidth = width * (1 - f) + 1; ctx.beginPath(); ctx.arc(x, y, maxR * E.out(f), 0, TAU); ctx.stroke(); ctx.restore();
  }
  function flash(env, a, colour = "#FFFFFF") { if (a <= 0.01) return; env.ctx.save(); env.ctx.globalAlpha = Math.min(1, a); env.ctx.fillStyle = colour; env.ctx.fillRect(-40, -40, env.W + 80, env.H + 80); env.ctx.restore(); }
  const once = (env, key, t, at, fn) => { if (t >= at && !env.done[key]) { env.done[key] = 1; fn(); } };

  // ---------- Daily scenes ----------
  // Each scene names its event times in T. draw() and sound() both read T, so every sound lands on its picture.
  // hit is the scene's big moment (used for reduced motion: only the sound from there on plays).
  const FIRE = ["#F2FFC2", "#9CF5A8", "#3DDC6A", "#1C9E44", "#0E5E28"]; // a flame's colours from birth to death
  function flames(env, x, y, n, o = {}) { // soft additive flame blobs (one cached sprite each: cheap)
    for (let i = 0; i < n; i++) {
      env.P.add({ x: x + rand(-1, 1) * (o.spread || 0), y: y + rand(-1, 1) * (o.spreadY || 0), vx: (o.vx || 0) + rand(-30, 30), vy: (o.vy ?? -220) * rand(0.6, 1.3),
        ay: o.ay ?? -120, drag: o.drag || 0.98, turb: o.turb ?? 160, life: rand(...(o.life || [0.5, 1])), size: rand(...(o.size || [10, 22])) * 1.35, grow: o.grow ?? -0.6,
        shape: "flame", ramp: FIRE, r0: rand(0, 1.2), tall: 1.35, a: o.a ?? 0.5 });
    }
  }
  function dust(env, x, y, n, speed) { // dust rolling out along the ground
    for (let i = 0; i < n; i++) { const s = Math.random() < 0.5 ? -1 : 1; env.P.add({ x: x + s * rand(0, 20), y: y - rand(0, 10), vx: s * rand(0.3, 1) * speed, vy: -rand(10, 70), drag: 0.93, life: rand(0.8, 1.5), size: rand(14, 30), grow: 1.4, shape: "flame", c: Math.random() < 0.5 ? "#7A2A18" : "#C4471F", a: 0.5 }); }
  }
  function beam(ctx, x1, y1, x2, y2, colour, w, k = 1) { // a light beam: wide soft glow, coloured body, white core
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (const [lw, col, a] of [[w * 4, colour, 0.18], [w * 1.8, colour, 0.5], [w * 0.6, "#FFFFFF", 0.95]]) { ctx.strokeStyle = hexA(col, a * k); ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    ctx.restore();
  }
  function strike(ctx, x1, y1, x2, y2, colour, width, k = 1) { // a lightning bolt with a few short branches
    if (k <= 0.01) return; ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = k;
    bolt(ctx, x1, y1, x2, y2, colour, width, 0.12);
    for (let i = 0; i < 3; i++) { const f = rand(0.2, 0.7), bx = x1 + (x2 - x1) * f, by = y1 + (y2 - y1) * f, a = Math.atan2(y2 - y1, x2 - x1) + rand(-1, 1) * 0.9, l = Math.hypot(x2 - x1, y2 - y1) * rand(0.1, 0.25); bolt(ctx, bx, by, bx + Math.cos(a) * l, by + Math.sin(a) * l, colour, width * 0.45, 0.25); }
    ctx.restore();
  }
  function toEdge(x0, y0, x, y, W, H) { // where a ray from (x0, y0) through (x, y) leaves the screen
    const dx = x - x0, dy = y - y0; let s = Infinity;
    if (dx > 0) s = Math.min(s, (W - x0) / dx); if (dx < 0) s = Math.min(s, -x0 / dx); if (dy > 0) s = Math.min(s, (H - y0) / dy); if (dy < 0) s = Math.min(s, -y0 / dy);
    if (!isFinite(s)) s = 1; return [x0 + dx * s, y0 + dy * s];
  }
  const pulse = (t, at, k) => (t >= at ? Math.exp(-(t - at) * k) : 0);

  // Whirlpool spin, in turns per second: still, then 1.5 by 2.2 s, 4 by 4.2 s, held, then it stops as it collapses.
  const cyanW = t => (t < 1.4 ? 0 : t < 2.2 ? 1.5 * seg(t, 1.4, 2.2) : t < 4.2 ? 1.5 + 2.5 * seg(t, 2.2, 4.2) : t < 4.6 ? 4 : 4 * (1 - seg(t, 4.6, 5.2)));
  const cyanA = integrate(t => cyanW(t) * TAU, 9);

  const SCENES = [
    // 1 Strength: red energy gathers, he grows in three heavy stomps, leaps and slams the ground: the number lands with the dust.
    { dur: 6.4, hit: 3.25, words: 3.95, key: 98, T: { appear: 0.8, stomps: [1.75, 2.25, 2.7], jump: 3.0, slam: 3.25 },
      draw(env, t) {
        const sp = SPIRITS[0], T = this.T, { ctx, W, cx, ny, gx, gy, R } = env, foot = gy + R;
        background(env, "#B3170C", "#2A0402", 0.5 + 0.5 * seg(t, 0, 3));
        if (t < 1.4 && Math.random() < 0.9) gather(env, gx, gy - R * 0.5, Math.random() < 0.5 ? sp.c : sp.hi, 3, 700);
        const appear = E.back(seg(t, T.appear, T.appear + 0.6)), grow = E.inOut(seg(t, 1.5, 3.0)) * (1 - E.out(seg(t, 3.6, 4.6)));
        let bulge = 0; for (const s of T.stomps) bulge += pulse(t, s, 14);
        const big = 1 + grow * 1.9 + bulge * 0.12, slam = seg(t, T.jump, T.slam), squash = t > T.jump && t < 3.6 ? Math.sin(seg(t, T.jump, 3.6) * Math.PI) : 0;
        T.stomps.forEach((s, i) => once(env, "st" + i, t, s, () => { env.shake = 6 + i * 4; dust(env, gx, foot, 10 + i * 6, 260 + i * 120); }));
        env.shake = Math.max(env.shake, grow * 3 * (t < T.jump ? 1 : 0));
        once(env, "hit", t, T.slam, () => {
          env.shake = 26; env.flash = 0.8;
          burst(env, cx, ny, [sp.hi, "#FFFFFF", "#FFD166"], 90, 900);
          dust(env, gx, foot, 46, 1000);
          for (let i = 0; i < 26; i++) env.P.add({ x: gx + rand(-1.5, 1.5) * R, y: foot, vx: rand(-420, 420), vy: -rand(350, 900), ay: 1500, drag: 0.99, life: rand(0.9, 1.5), size: rand(3, 9), shape: "shard", c: Math.random() < 0.5 ? "#8A2A12" : "#C4471F", rot: rand(0, TAU), vr: rand(-10, 10) });
        });
        glow(ctx, gx, gy, R * 5 * big, sp.c, 0.5);
        const g = seg(t, T.slam, T.slam + 0.6); // the ground flash: a flat streak along the floor
        if (g > 0 && g < 1) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(gx, foot); ctx.scale(1, 0.07); glow(ctx, 0, 0, W * (0.3 + 0.9 * E.out(g)), "#FFD166", 0.9 * (1 - g)); ctx.restore(); }
        gourd(env, gx, gy + R - R * big + slam * R * 0.3, R * big * appear, sp, { scaleY: 1 - squash * 0.18, scaleX: 1 + squash * 0.12, aura: 0.4 });
        if (t >= T.slam) { const f = E.back(seg(t, T.slam, T.slam + 0.35)); drawNumber(env, cx, ny, { scale: 2.4 - 1.4 * f, alpha: seg(t, T.slam, T.slam + 0.1) }); }
        if (t > 3.6 && Math.random() < 0.5) env.P.add({ x: cx + rand(-1, 1) * env.num.w * 0.5, y: ny + env.num.h * 0.3, vy: rand(-90, -40), vx: rand(-15, 15), life: rand(1, 2), size: rand(1.5, 3), c: Math.random() < 0.5 ? sp.hi : "#FFD166" });
      },
      sound(S, T) {
        S.noise({ at: 0, a: 1.2, d: 0.6, vol: 0.25, type: "lowpass", f: 120, f2: 260, q: 0.7 }); // energy rumbles in
        S.noise({ at: 0.1, a: 1.2, d: 0.2, vol: 0.05, type: "bandpass", f: 400, f2: 2400, q: 2 });
        S.tone({ at: T.appear, f: 196, f2: 98, d: 0.25, vol: 0.22 }); // key of G throughout
        S.tone({ at: 1.5, f: 49, f2: 98, glide: 1.5, type: "sawtooth", a: 1.4, d: 0.15, vol: 0.16, lp: 320 }); // he grows
        T.stomps.forEach((s, i) => { S.kick({ at: s, f1: 110, f2: 40, d: 0.45, vol: 0.45 + i * 0.12 }); S.noise({ at: s, d: 0.25, vol: 0.12 + i * 0.04, type: "lowpass", f: 500 }); });
        S.noise({ at: T.jump, a: 0.23, d: 0.03, vol: 0.16, type: "bandpass", f: 3000, f2: 500, q: 1.5 }); // the drop
        S.kick({ at: T.slam, f1: 150, f2: 32, d: 1.0, vol: 0.8, drive: 3 }); // the fist slam
        S.noise({ at: T.slam, d: 0.5, vol: 0.42, type: "lowpass", f: 900, f2: 120 });
        S.noise({ at: T.slam, a: 0.02, d: 2.2, vol: 0.25, type: "lowpass", f: 90, q: 0.8 });
        S.crackle({ at: T.slam + 0.08, d: 0.9, n: 18, vol: 0.1 }); // debris
        S.pad({ at: T.slam + 0.04, notes: [98, 146.83, 196], a: 0.04, hold: 0.4, d: 1.6, vol: 0.09, lp: 1800, lp2: 600 });
      } },

    // 2 Far sight: the eyes charge, then two beams sweep the screen in three passes, each stronger, and burn the number in.
    { dur: 6.6, hit: 4.3, words: 4.85, key: 110, T: { appear: 0.5, charge: 1.1, fire: 2.0, passes: [[2.0, 2.7], [2.85, 3.45], [3.6, 4.2]], hit: 4.3 },
      aim(env, t) { // where the beams point at time t (the sound pans with it)
        const { W, H, cx, ny } = env, T = this.T, [p1, p2, p3] = T.passes;
        if (t >= p1[0] && t < p1[1]) { const f = E.inOut(seg(t, ...p1)); return { x: W * (-0.25 + 1.5 * f), y: H * (0.12 + 0.1 * Math.sin(f * Math.PI)), k: 0.55, w: 5 }; }
        if (t >= p2[0] && t < p2[1]) { const f = E.inOut(seg(t, ...p2)); return { x: W * (1.25 - 1.5 * f), y: H * (0.05 + 0.2 * f), k: 0.8, w: 8 }; }
        if (t >= p3[0] && t < T.hit) { const f = E.inOut(seg(t, ...p3)), a = Math.PI + f * TAU, r = 1 - E.in(seg(t, p3[1], T.hit)); return { x: cx + Math.cos(a) * env.num.w * 0.42 * r, y: ny + Math.sin(a) * env.num.h * 0.3 * r, k: 1, w: 12, a }; }
        return null;
      },
      draw(env, t) {
        const sp = SPIRITS[1], T = this.T, { ctx, W, H, cx, ny, gx, gy, R } = env, b = this.aim(env, t), k = b ? b.k : 0, ey = gy - R * 0.18;
        background(env, "#D2600B", "#2B1302", 0.6 + 0.4 * seg(t, 0, 1.5) + 0.3 * k);
        ctx.save(); ctx.globalCompositeOperation = "lighter"; // slow rays
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + t * 0.15; ctx.fillStyle = hexA(sp.hi, 0.05 * seg(t, 0, 1)); ctx.beginPath(); ctx.moveTo(cx, ny); ctx.arc(cx, ny, Math.max(W, H), a, a + 0.12); ctx.fill(); }
        ctx.restore();
        const appear = E.back(seg(t, T.appear, T.appear + 0.6)), charge = E.in(seg(t, T.charge, T.fire));
        const eye = t < T.fire ? charge * 1.6 : t < T.hit ? 1.3 + 0.25 * Math.sin(t * 40) : 1.3 * (1 - 0.6 * seg(t, T.hit, T.hit + 1));
        if (t > T.charge && t < T.fire) { // light is drawn into the eyes, and a lens streak grows across them
          for (const s of [-1, 1]) if (Math.random() < 0.8) { const a = rand(0, TAU), r = R * rand(1.5, 3.5), x = gx + s * R * 0.3; env.P.add({ x: x + Math.cos(a) * r, y: ey + Math.sin(a) * r, to: { x, y: ey, k: 2600, r: 4 }, drag: 0.9, life: 0.5, size: rand(1, 2.2), shape: "spark", c: Math.random() < 0.5 ? "#FFE9A8" : "#FFFFFF" }); }
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(gx, ey); ctx.scale(1, 0.06); glow(ctx, 0, 0, R * 7 * charge, "#FFE9A8", 0.9 * charge); ctx.restore();
        }
        T.passes.forEach(([s], i) => once(env, "p" + i, t, s, () => { env.shake = 6 + i * 3; env.flash = 0.15 + 0.1 * i; burst(env, gx, ey, ["#FFE9A8", "#FFFFFF"], 16 + 8 * i, 400); }));
        env.trail = (env.trail || []).filter(p => t - p.t < 0.25 && p.t <= t); // afterglow of where the beams just were
        if (b) env.trail.push({ t, x: b.x, y: b.y, k });
        if (env.trail.length > 1) {
          ctx.save(); ctx.globalCompositeOperation = "lighter";
          for (let i = 1; i < env.trail.length; i++) { const p = env.trail[i - 1], q = env.trail[i], f = 1 - (t - q.t) / 0.25; ctx.fillStyle = hexA(sp.hi, 0.22 * f * q.k); ctx.beginPath(); ctx.moveTo(gx, ey); ctx.lineTo(...toEdge(gx, ey, p.x, p.y, W, H)); ctx.lineTo(...toEdge(gx, ey, q.x, q.y, W, H)); ctx.closePath(); ctx.fill(); }
          ctx.restore();
        }
        if (b) {
          for (const s of [-1, 1]) { const x0 = gx + s * R * 0.3, [ex, ey2] = toEdge(x0, ey, b.x + s * 4, b.y, W, H); beam(ctx, x0, ey, ex, ey2, sp.hi, b.w * rand(0.9, 1.1), k); glow(ctx, ex, ey2, 40 + 90 * k, "#FFE9A8", 0.6 * k); }
          glow(ctx, b.x, b.y, R * 1.6 * k, "#FFFFFF", 0.5 * k);
          for (let i = 0; i < 3; i++) env.P.add({ x: b.x, y: b.y, vx: rand(-300, 300), vy: rand(-300, 300), drag: 0.9, life: rand(0.3, 0.6), size: rand(1, 2.5), shape: "spark", c: Math.random() < 0.5 ? "#FFE9A8" : "#FFFFFF" });
        }
        if (b && b.a != null) { ctx.save(); ctx.beginPath(); ctx.moveTo(cx, ny); ctx.arc(cx, ny, Math.max(W, H), Math.PI, b.a); ctx.closePath(); ctx.clip(); drawNumber(env, cx, ny, { alpha: 0.75 }); ctx.restore(); } // the circling beam burns the number in
        once(env, "hit", t, T.hit, () => { env.shake = 14; env.flash = 0.6; burst(env, cx, ny, [sp.hi, "#FFFFFF", "#FFE9A8"], 90, 800); });
        if (t >= T.hit) { drawNumber(env, cx, ny, { scale: 1 + 0.18 * (1 - E.out(seg(t, T.hit, T.hit + 0.5))) }); glow(ctx, cx, ny, env.num.w * (0.9 + 0.08 * Math.sin(t * 4)), sp.c, 0.35); }
        gourd(env, gx, gy, R * appear, sp, { eye, aura: 0.35 + 0.3 * k });
      },
      sound(S, T, env) {
        const pan = s => { const b = this.aim(env, s); return b ? clamp((b.x / env.W) * 2 - 1, -1, 1) : 0; };
        S.tone({ at: T.appear, f: 329.63, f2: 659.25, d: 0.15, vol: 0.18 }); // key of A major throughout
        S.tone({ at: T.charge, f: 220, f2: 1760, glide: 0.86, type: "sawtooth", a: 0.84, d: 0.02, vol: 0.06, lp: 2600 }); // rising charge, cut just before the beams
        S.tone({ at: T.charge, f: 220, f2: 1760, glide: 0.86, a: 0.84, d: 0.02, vol: 0.1 });
        S.noise({ at: T.charge, a: 0.84, d: 0.02, vol: 0.07, type: "highpass", f: 800, f2: 7000 });
        T.passes.forEach(([s, e], i) => {
          const v = 1 + i * 0.5, len = (i === 2 ? T.hit : e) - s;
          S.tone({ at: s, f: 2637.02, f2: 220, d: 0.16, type: "square", vol: 0.045 * v, lp: 5000 }); // beam on
          S.noise({ at: s, d: 0.12, vol: 0.16 * v, type: "bandpass", f: 3500, q: 1.5 });
          S.tone({ at: s, f: [110, 138.59, 164.81][i], type: "sawtooth", a: 0.03, hold: len - 0.1, d: 0.1, vol: 0.045 * v, lp: 900 + 500 * i, pan }); // hum
          S.noise({ at: s, a: 0.03, hold: len - 0.1, d: 0.12, vol: 0.1 * v, type: "bandpass", q: 5, f: 900 + i * 400, f2: 3000 + i * 1500, pan }); // the sweep
        });
        S.kick({ at: T.hit, f1: 160, f2: 50, d: 0.5, vol: 0.55 });
        S.noise({ at: T.hit, d: 0.5, vol: 0.22, type: "highpass", f: 3000 });
        [880, 1108.73, 1318.51, 1760].forEach((f, i) => S.bell({ at: T.hit + 0.02 + i * 0.06, f, vol: 0.09, d: 1.1 })); // A major, like the pad
        S.pad({ at: T.hit, notes: [440, 554.37, 659.25], type: "triangle", a: 0.02, hold: 0.5, d: 1.4, vol: 0.06, lp: 3000 });
      } },

    // 3 Iron body: armour forms in three clanks, lightning strikes him three times and glances off, then a last
    // strike ricochets into the sky: the screen cracks and the number breaks through.
    { dur: 6.8, hit: 3.95, words: 4.55, key: 98, T: { appear: 0.7, clanks: [1.55, 1.9, 2.25], strikes: [2.6, 3.05, 3.45], final: 3.95 },
      strikePath(env, i) { // where each bolt comes from, where it lands on him, where it glances off to
        const { W, H, gx, gy, R } = env, side = i % 2 ? 1 : -1, hit = { x: gx + side * R * 0.35, y: gy - R * 1.9 };
        return { side, sky: { x: gx + side * W * (0.15 + 0.1 * i), y: -30 }, hit, away: { x: side > 0 ? 4 : W - 4, y: hit.y - H * (0.04 + 0.08 * i) } };
      },
      draw(env, t) {
        const sp = SPIRITS[2], T = this.T, { ctx, W, H, cx, ny, gx, gy, R } = env, F = T.final;
        background(env, "#C08A06", "#241900", 0.5 + 0.5 * seg(t, 0, 2));
        if (t < 1.3 && Math.random() < 0.9) gather(env, gx, gy - R * 0.5, Math.random() < 0.5 ? "#FFE27A" : "#FFFFFF", 3, 650);
        const appear = E.back(seg(t, T.appear, T.appear + 0.6));
        let metal = 0, ping = 0;
        T.clanks.forEach((c, i) => { metal += E.out(seg(t, c, c + 0.12)) / 3; ping = Math.max(ping, pulse(t, c, 9)); once(env, "c" + i, t, c, () => { env.shake = 4; burst(env, gx, gy - R * 0.6, ["#FFF6CC", "#FFE27A"], 18, 380); }); });
        T.strikes.forEach((at, i) => {
          const { side, sky, hit, away } = this.strikePath(env, i);
          if (t > at - 0.14 && t < at) { const f = 1 - (at - t) / 0.14; strike(ctx, sky.x, sky.y, sky.x + (hit.x - sky.x) * f, sky.y + (hit.y - sky.y) * f, "#FFF3B0", 1.2, 0.35); } // the leader feels its way down
          if (t >= at && t < at + 0.2) strike(ctx, sky.x, sky.y, hit.x, hit.y, "#FFF3B0", 3.5, 1 - seg(t, at + 0.1, at + 0.2));
          if (t >= at + 0.02 && t < at + 0.18) strike(ctx, hit.x, hit.y, away.x, away.y, "#FFE27A", 2.2, 1); // glances off the iron skin
          if (t >= at && t < at + 0.3) glow(ctx, hit.x, hit.y, R * 2.4, "#FFFFFF", 0.8 * (1 - seg(t, at, at + 0.3)));
          ping = Math.max(ping, pulse(t, at, 7));
          once(env, "imp" + i, t, at, () => { env.shake = 14; env.flash = 0.3; burst(env, hit.x, hit.y, ["#FFF6CC", "#FFD54A", "#FFFFFF"], 40, 700); });
          once(env, "ric" + i, t, at + 0.04, () => { env.cracks.push(crackFrom(away.x, away.y, Math.max(W, H) * 0.4, Math.atan2(hit.y - away.y, hit.x - away.x))); burst(env, away.x, away.y, ["#FFE27A", "#FFFFFF"], 20, 400); });
        });
        const top = { x: gx, y: gy - R * 1.9 };
        if (t > F - 0.14 && t < F) for (const dx of [-0.3, 0, 0.3]) { const f = 1 - (F - t) / 0.14, sx = gx + dx * W; strike(ctx, sx, -30, sx + (top.x - sx) * f, -30 + (top.y + 30) * f, "#FFFFFF", 1.4, 0.35); }
        if (t >= F && t < F + 0.25) { const k = 1 - seg(t, F + 0.12, F + 0.25); for (const dx of [-0.3, 0, 0.3]) strike(ctx, gx + dx * W, -30, top.x + dx * R, top.y, "#FFFFFF", 4.5, k); strike(ctx, top.x, top.y, cx, ny, "#FFE27A", 5, k); }
        once(env, "hit", t, F, () => { env.shake = 24; env.flash = 0.7; env.cracks.push(crackFrom(cx, ny, Math.max(W, H) * 0.7)); burst(env, cx, ny, ["#FFF6CC", "#C9A227", "#FFFFFF"], 40, 800, "shard", 600); burst(env, cx, ny, ["#FFE27A", "#FFFFFF"], 60, 900); burst(env, top.x, top.y, ["#FFFFFF", "#FFE27A"], 40, 700); });
        ping = Math.max(ping, pulse(t, F, 4));
        drawCracks(env, t);
        if (t > F) { const f = E.back(seg(t, F, F + 0.45)); drawNumber(env, cx, ny, { scale: 0.3 + 0.7 * f, alpha: seg(t, F, F + 0.1) }); numberSheen(env, cx, ny, t, F); }
        gourd(env, gx, gy, R * appear, sp, { metal: Math.min(1, metal), aura: 0.3 + 0.6 * ping });
      },
      sound(S, T) {
        S.noise({ at: 0, a: 1.1, d: 0.3, vol: 0.05, type: "bandpass", f: 1500, f2: 6000, q: 2 });
        S.tone({ at: T.appear, f: 293.66, f2: 587.33, d: 0.15, vol: 0.18 }); // key of G major throughout
        T.clanks.forEach((c, i) => { S.bell({ at: c, f: [196, 246.94, 293.66][i], vol: 0.2, d: 0.5, ratios: [1, 2, 3], metal: 1 }); S.noise({ at: c, d: 0.035, vol: 0.25, type: "highpass", f: 3500 }); S.kick({ at: c, f1: 220, f2: 90, d: 0.15, vol: 0.28 }); }); // armour
        S.pad({ at: T.strikes[0] - 0.3, notes: [392, 587.33], type: "sine", a: 0.3, hold: 1.2, d: 0.6, vol: 0.05, lp: 4000 }); // he stays calm under it
        T.strikes.forEach((at, i) => {
          const side = i % 2 ? 1 : -1;
          S.noise({ at: at - 0.14, a: 0.13, d: 0.01, vol: 0.06, type: "highpass", f: 5000 }); // the leader sizzles
          S.noise({ at, d: 0.14, vol: 0.5, type: "highpass", f: 1200 }); // the crack of the strike
          S.noise({ at, a: 0.01, d: 1.4, vol: 0.28, type: "lowpass", f: 700, f2: 70 }); // thunder
          S.kick({ at, f1: 90, f2: 38, d: 0.5, vol: 0.4 });
          S.bell({ at, f: [987.77, 1174.66, 1567.98][i], vol: 0.2, d: 1.6, ratios: [1, 2, 3], metal: 1, pan: side * 0.35 }); // rings off the iron skin: B, D, G
          S.tone({ at: at + 0.03, f: 3135.96, f2: 783.99, glide: 0.3, d: 0.32, vol: 0.09, pan: s => clamp(side * 0.4 - side * 1.4 * seg(s, at + 0.03, at + 0.3), -1, 1) }); // ricochet
          S.crackle({ at: at + 0.04, d: 0.18, n: 6, vol: 0.11, pan: -side * 0.8 }); // the glass cracks where it lands
        });
        const F = T.final;
        S.noise({ at: F - 0.14, a: 0.13, d: 0.01, vol: 0.09, type: "highpass", f: 4000 });
        S.noise({ at: F, d: 0.2, vol: 0.65, type: "highpass", f: 900 });
        S.noise({ at: F, a: 0.01, d: 2.2, vol: 0.38, type: "lowpass", f: 900, f2: 60 });
        S.kick({ at: F, f1: 130, f2: 32, d: 1.0, vol: 0.75, drive: 2.5 });
        S.bell({ at: F, f: 98, vol: 0.4, d: 3.2, ratios: [1, 1.5, 2, 3], metal: 0.6 }); // gong on G
        S.crackle({ at: F + 0.02, d: 0.3, n: 12, vol: 0.11 });
        [1567.98, 1975.53, 2349.32].forEach((f, i) => S.bell({ at: F + 0.08 + i * 0.07, f, vol: 0.08, d: 1.4 })); // G major
      } },

    // 4 Blazing fire: he lights a fire tornado around himself, flings fire that erupts across the screen, pulls it into a
    // ring around the number, and it all explodes. Lightning only flickers twice inside the ring.
    { dur: 6.8, hit: 4.6, words: 5.2, key: 87.31, T: { appear: 0.5, ignite: 1.0, erupts: [2.2, 2.6, 3.0, 3.4], gather: 3.6, bolts: [3.95, 4.3], hit: 4.6 },
      vents(env) { const { W, H } = env; return [{ x: W * 0.15, y: H + 10, jet: 1 }, { x: W * 0.85, y: H + 10, jet: 1 }, { x: W * 0.2, y: H * 0.2 }, { x: W * 0.8, y: H * 0.16 }]; },
      draw(env, t) {
        const sp = SPIRITS[3], T = this.T, { ctx, W, H, cx, ny, gx, gy, R } = env, heat = seg(t, T.ignite, T.hit);
        background(env, "#13803A", "#021307", 0.5 + 0.5 * seg(t, 0, 1.5));
        glow(ctx, W / 2, H, W * (0.6 + heat), "#2FA84F", 0.35 * (t < T.hit ? heat : 1 - 0.5 * seg(t, T.hit, T.hit + 1.5))); // the floor glows
        const appear = E.back(seg(t, T.appear, T.appear + 0.6));
        once(env, "ign", t, T.ignite, () => { env.shake = 8; env.flash = 0.2; for (let i = 0; i < 40; i++) { const a = rand(0, TAU), v = rand(200, 500); flames(env, gx, gy + R * 0.7, 1, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.4 - 120, size: [14, 28], life: [0.5, 0.9], drag: 0.94 }); } });
        if (t > T.ignite && t < T.hit) { // a fire tornado around him, taller and faster as it builds
          const h = R * (1 + 3.2 * E.out(seg(t, T.ignite, 2.4))), w = 7 + 5 * heat;
          for (let k = 0; k < 5; k++) { const a = t * w + (k / 5) * TAU, y = gy + R * 0.9 - rand(0, h), rr = R * (1.2 + 0.4 * (gy + R - y) / h); flames(env, gx + Math.cos(a) * rr, y, 3, { vx: -Math.sin(a) * rr * w * 0.35, vy: -220, size: [8, 16 + 8 * heat], life: [0.3, 0.55] }); }
        }
        let flex = 0; const vents = this.vents(env), mouth = { x: gx, y: gy - R * 1.2 };
        T.erupts.forEach((e, i) => {
          const v = vents[i], f = seg(t, e - 0.18, e); flex += pulse(t, e, 10);
          if (f > 0 && t < e + 0.2) { // he flings a lash of fire to the spot
            const fade = 1 - seg(t, e, e + 0.2), mx = (mouth.x + v.x) / 2, my = Math.min(mouth.y, v.y) - H * 0.15;
            ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = fade;
            for (let j = 0; j <= 14 * f; j++) { const u = j / 14, x = (1 - u) ** 2 * mouth.x + 2 * (1 - u) * u * mx + u * u * v.x, y = (1 - u) ** 2 * mouth.y + 2 * (1 - u) * u * my + u * u * v.y; ctx.drawImage(sprite(sp.hi), x - 20, y - 20, 40, 40); }
            ctx.restore();
          }
          if (t >= e && t < e + 0.25) glow(ctx, v.x, Math.min(v.y, H - 4), R * (2 + 4 * seg(t, e, e + 0.25)), "#F2FFC2", 0.9 * (1 - seg(t, e, e + 0.25))); // the eruption's fireball
          once(env, "e" + i, t, e, () => { env.shake = 10 + i * 2; env.flash = 0.25; if (!v.jet) for (let j = 0; j < 50; j++) { const a = rand(0, TAU), s = rand(300, 700); flames(env, v.x, v.y, 1, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: [20, 40], life: [0.5, 0.9], drag: 0.93, turb: 400 }); } });
          if (v.jet && t >= e && t < e + 0.5) flames(env, v.x, v.y, 9, { spread: 18, vy: -1200, vx: (W / 2 - v.x) * 0.3, size: [18, 40], life: [0.6, 1], turb: 700, grow: -0.4 });
          if (!v.jet && t >= e && t < e + 0.3) flames(env, v.x, v.y, 6, { spread: 20, spreadY: 20, vy: -200, size: [20, 44], life: [0.5, 0.9], turb: 500 });
        });
        if (t > T.gather && t < T.hit) { // the fire is pulled from everywhere into a ring around the number
          const f = seg(t, T.gather, T.hit), rr = env.num.w * 0.62;
          for (let i = 0; i < 4; i++) { const a = rand(0, TAU), r = Math.max(W, H) * rand(0.4, 0.7); env.P.add({ x: cx + Math.cos(a) * r, y: ny + Math.sin(a) * r, to: { x: cx, y: ny, k: 1800, r: rr * 0.6 }, swirl: 1500, drag: 0.92, life: 0.9, size: rand(12, 22), grow: -0.5, shape: "flame", c: FIRE[1 + (i % 3)], a: 0.55 }); }
          for (let i = 0; i < 6; i++) { const a = t * 9 + (i / 6) * TAU; flames(env, cx + Math.cos(a) * rr, ny + Math.sin(a) * rr * 0.75, 2, { vy: -190, size: [8, 14 + 12 * f], life: [0.3, 0.5] }); }
          drawNumber(env, cx, ny, { alpha: 0.5 * f, scale: 0.85 + 0.1 * f });
        }
        T.bolts.forEach((b, i) => { once(env, "b" + i, t, b, () => { const a = rand(0, TAU), rr = env.num.w * 0.6; env.gbolt = [cx + Math.cos(a) * rr, ny + Math.sin(a) * rr * 0.75, cx + Math.cos(a + 2) * rr, ny + Math.sin(a + 2) * rr * 0.75]; }); if (t >= b && t < b + 0.1 && env.gbolt) bolt(ctx, ...env.gbolt, sp.hi, 1.6); });
        once(env, "hit", t, T.hit, () => {
          env.shake = 24; env.flash = 0.8;
          for (let i = 0; i < 110; i++) { const a = rand(0, TAU), v = rand(150, 950); env.P.add({ x: cx, y: ny, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.92, turb: 300, life: rand(0.7, 1.4), size: rand(24, 60), grow: 0.6, shape: "flame", ramp: FIRE, r0: rand(0, 1), tall: 1.2, a: 0.6 }); }
          burst(env, cx, ny, [sp.hi, "#E8FFB0", "#FFFFFF"], 80, 1100);
        });
        if (t >= T.hit) {
          const f = E.back(seg(t, T.hit, T.hit + 0.45));
          glow(ctx, cx, ny, env.num.w * (1.1 + 0.1 * Math.sin(t * 6)), sp.c, 0.45);
          drawNumber(env, cx, ny, { scale: 0.7 + 0.3 * f + 0.1 * (1 - seg(t, T.hit, T.hit + 0.8)) });
          flames(env, cx, ny + env.num.h * 0.26, 2, { spread: env.num.w * 0.3, vy: -150, size: [8, 16], life: [0.4, 0.8] }); // the number keeps burning
          if (Math.random() < 0.4) env.P.add({ x: cx + rand(-0.5, 0.5) * env.num.w, y: ny, vx: rand(-20, 20), vy: -rand(40, 110), life: rand(1, 2), size: rand(1, 2.5), c: "#E8FFB0" });
        }
        gourd(env, gx, gy, R * appear * (1 + 0.08 * flex), sp, { aura: 0.4 + 0.4 * heat });
      },
      sound(S, T, env) {
        S.tone({ at: T.appear, f: 349.23, f2: 698.46, d: 0.15, vol: 0.18 }); // key of F major throughout
        S.noise({ at: T.ignite, a: 0.04, d: 0.7, vol: 0.45, type: "bandpass", f: 250, f2: 2400, q: 0.9 }); // ignition
        S.kick({ at: T.ignite, f1: 90, f2: 40, d: 0.4, vol: 0.35 });
        const build = T.hit - T.ignite - 0.2;
        S.noise({ at: T.ignite + 0.1, a: build, d: 0.1, vol: 0.22, type: "lowpass", f: 300, f2: 1600, q: 0.8 }); // the roar builds
        S.tone({ at: T.ignite + 0.1, f: 87.31, f2: 130.81, type: "sawtooth", a: build, d: 0.1, vol: 0.08, lp: 260 });
        S.crackle({ at: T.ignite + 0.2, d: build, n: 36, vol: 0.05 });
        const vents = this.vents(env);
        T.erupts.forEach((e, i) => {
          const pan = clamp((vents[i].x / env.W) * 2 - 1, -1, 1);
          S.noise({ at: e - 0.18, a: 0.17, d: 0.02, vol: 0.12, type: "bandpass", f: 800, f2: 2500, q: 1, pan: s => clamp(pan * seg(s, e - 0.18, e), -1, 1) }); // the lash flies
          S.noise({ at: e, a: 0.004, d: 0.8, vol: 0.38, type: "bandpass", f: 3000, f2: 300, q: 0.7, pan }); // fwoosh
          S.kick({ at: e, f1: 95, f2: 42, d: 0.35, vol: 0.35, pan });
        });
        S.noise({ at: T.gather, a: T.hit - T.gather - 0.08, d: 0.02, vol: 0.26, type: "bandpass", f: 200, f2: 1800, q: 1 }); // pulled into the ring
        T.bolts.forEach(b => S.noise({ at: b, d: 0.07, vol: 0.1, type: "highpass", f: 4500 }));
        S.kick({ at: T.hit, f1: 120, f2: 30, d: 1.2, vol: 0.75, drive: 2 }); // the explosion
        S.noise({ at: T.hit, d: 0.1, vol: 0.35, type: "highpass", f: 1500 });
        S.noise({ at: T.hit, d: 1.6, vol: 0.42, type: "lowpass", f: 2400, f2: 140 });
        S.crackle({ at: T.hit + 0.05, d: 1.4, n: 22, vol: 0.07 });
        S.pad({ at: T.hit + 0.03, notes: [174.61, 261.63, 349.23, 440], a: 0.03, hold: 0.5, d: 1.8, vol: 0.07, lp: 2000, lp2: 500 });
        S.noise({ at: T.hit + 0.3, a: 0.3, hold: 0.8, d: 1.0, vol: 0.07, type: "lowpass", f: 500 }); // it keeps burning
      } },

    // 5 Whirlpool: he rises into the middle and spins; a huge vortex spins up with him, faster and wider, then it
    // collapses: he drops back and the number pops out of the splash.
    { dur: 7.0, hit: 4.6, words: 5.2, key: 82.41, T: { appear: 0.5, rise: 1.0, spin: 1.4, collapse: 4.6, land: 5.0 }, w: cyanW, ang: cyanA,
      draw(env, t) {
        const sp = SPIRITS[4], T = this.T, { ctx, W, H, cx, ny, gx, gy, R } = env, w = this.w(t), th = this.ang(t);
        background(env, "#0A7F94", "#011A20", 0.5 + 0.5 * seg(t, 0, 1.5));
        if (t < 1.2 && Math.random() < 0.9) gather(env, gx, gy - R * 0.6, Math.random() < 0.5 ? sp.hi : "#FFFFFF", 3, 400);
        const build = E.inOut(seg(t, T.spin, 4.2)), shut = E.in(seg(t, T.collapse, T.collapse + 0.3));
        const rMax = Math.max(W, H) * (0.12 + 0.55 * build) * (1 - shut), rMin = R * 0.9, squ = 0.5;
        if (t > T.spin && rMax > rMin) {
          const depth = rMax * 0.22, dip = r => depth * Math.pow(1 - clamp(r / rMax), 2); // inner water sits lower: a funnel
          glow(ctx, cx, ny + depth * 0.6, rMax * 0.55, "#000814", 0.85 * build);
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
          for (let j = 0; j < 9; j++) { // rings of water: the inner ones turn faster
            const r = rMin + (rMax - rMin) * (j / 8), a0 = th * Math.pow(rMin / r, 0.6) + j * 1.3, y = ny + dip(r);
            ctx.strokeStyle = hexA(j % 2 ? sp.hi : "#FFFFFF", (0.16 + 0.2 * (1 - j / 9)) * build); ctx.lineWidth = 2 + j * 0.8;
            for (let s = 0; s < 3; s++) { ctx.beginPath(); ctx.ellipse(cx, y, r, r * squ, 0, a0 + (s * TAU) / 3, a0 + (s * TAU) / 3 + 1.1); ctx.stroke(); }
          }
          for (let k = 0; k < 5; k++) { // spiral arms, locked to his turn at the centre
            ctx.beginPath();
            for (let i = 0; i <= 56; i++) { const u = i / 56, r = rMin * Math.pow(rMax / rMin, u), a = th * Math.pow(rMin / r, 0.6) + (k / 5) * TAU + u * 2.4, x = cx + Math.cos(a) * r, y = ny + Math.sin(a) * r * squ + dip(r); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            ctx.strokeStyle = hexA(sp.hi, 0.2 * build); ctx.lineWidth = 14; ctx.stroke(); ctx.strokeStyle = hexA("#FFFFFF", 0.55 * build); ctx.lineWidth = 2.5; ctx.stroke();
          }
          ctx.restore();
          if (t < T.collapse) for (let i = 0, n = Math.floor(w * 2.5); i < n; i++) { // spray flung outward by the spin
            const a = rand(0, TAU), r = rand(0.3, 1) * rMax, v = rand(150, 300) + w * 120;
            env.P.add({ x: cx + Math.cos(a) * r, y: ny + Math.sin(a) * r * squ + dip(r), vx: (-Math.sin(a) + Math.cos(a) * 0.5) * v, vy: (Math.cos(a) + Math.sin(a) * 0.5) * v * squ, ay: 400, drag: 0.98, life: rand(0.5, 1), size: rand(1.2, 3), c: Math.random() < 0.6 ? "#FFFFFF" : sp.hi });
          }
        }
        once(env, "hit", t, T.collapse, () => {
          env.shake = 18; env.flash = 0.6;
          for (let i = 0; i < 130; i++) { const a = rand(-Math.PI * 0.92, -Math.PI * 0.08), v = rand(300, 1100); env.P.add({ x: cx + rand(-1, 1) * env.num.w * 0.3, y: ny, vx: Math.cos(a) * v * 0.6, vy: Math.sin(a) * v, ay: 1300, drag: 0.985, life: rand(0.8, 1.5), size: rand(1.5, 4), c: Math.random() < 0.6 ? "#FFFFFF" : sp.hi }); }
          for (let i = 0; i < 16; i++) env.P.add({ x: cx + rand(-1, 1) * env.num.w * 0.4, y: ny + rand(-10, 20), vx: rand(-60, 60), vy: -rand(20, 80), drag: 0.95, life: rand(0.8, 1.4), size: rand(30, 60), grow: 1, shape: "flame", c: "#8AF2FF", a: 0.35 });
        });
        once(env, "land", t, T.land, () => { env.shake = 5; burst(env, gx, gy + R, ["#FFFFFF", sp.hi], 24, 300, "spark", 900); });
        if (t >= T.collapse) {
          const f = E.back(seg(t, T.collapse, T.collapse + 0.45));
          drawNumber(env, cx, ny, { scale: 0.3 + 0.7 * f, alpha: seg(t, T.collapse, T.collapse + 0.08) }); glow(ctx, cx, ny, env.num.w * (0.9 + 0.06 * Math.sin(t * 4)), sp.c, 0.35);
          if (t > T.land && Math.random() < 0.25) env.P.add({ x: cx + rand(-0.3, 0.3) * env.num.w, y: ny + env.num.h * 0.25, vy: 40, ay: 600, life: 0.9, size: rand(1.5, 2.5), c: "#DFFBFF" }); // drips
        }
        const appear = E.back(seg(t, T.appear, T.appear + 0.5)), up = E.inOut(seg(t, T.rise, T.rise + 0.5)), hy = ny + R * 0.6; // hy: his middle on the vortex centre
        let y = gy + (hy - gy) * up; if (t > T.collapse) y = hy + (gy - hy) * E.in(seg(t, T.collapse, T.land)) - Math.sin(seg(t, T.land, T.land + 0.35) * Math.PI) * R * 0.25;
        const a4 = this.ang(T.collapse), upright = Math.ceil(a4 / TAU) * TAU, rot = t < T.collapse ? th : a4 + (upright - a4) * E.out(seg(t, T.collapse, T.land + 0.2));
        if (t > T.rise) glow(ctx, gx, y - R * 0.6, R * (2.5 + w * 0.5), sp.hi, 0.25 + 0.08 * w);
        if (w > 1.2 && t < T.collapse) for (let k = 3; k >= 1; k--) gourd(env, gx, y, R * appear, sp, { rot: rot - k * 0.05 * w, alpha: 0.18 }); // motion blur
        gourd(env, gx, y, R * appear, sp, { rot, aura: 0.35 + 0.05 * w });
      },
      sound(S, T) {
        const w = this.w, th = this.ang, end = T.collapse, len = end - T.spin;
        const pent = [659.25, 739.99, 830.61, 987.77, 1108.73], pick = () => pent[Math.floor(rand(0, 5))]; // key of E major: bubbles are pentatonic notes
        for (let i = 0; i < 8; i++) { const f = pick(); S.tone({ at: 0.15 + i * 0.13 + rand(0, 0.05), f, f2: f * 2, glide: 0.06, d: 0.07, vol: 0.05 }); } // bubbles as the water gathers
        S.tone({ at: T.appear, f: 329.63, f2: 659.25, d: 0.15, vol: 0.18 });
        S.tone({ at: T.rise, f: 493.88, f2: 987.77, glide: 0.4, d: 0.45, vol: 0.12 });
        S.noise({ at: T.spin, a: len - 0.05, d: 0.05, vol: 0.5, type: "bandpass", q: 2.2, fCurve: s => 260 + 240 * w(s), gCurve: s => 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(th(s) * 2)), pan: s => 0.5 * Math.sin(th(s)) }); // a whoosh twice per turn of the gourd
        S.noise({ at: T.spin, a: len - 0.05, d: 0.05, vol: 0.35, type: "lowpass", f: 90, f2: 200, q: 1.2 }); // deep water
        S.tone({ at: T.spin, curve: s => 41.2 * (1 + w(s) / 4), a: len - 0.05, d: 0.05, vol: 0.25 }); // rises with the spin
        for (let s = T.spin + 0.2; s < end - 0.1; s += 0.32 / (1 + w(s) * 0.5)) S.tone({ at: s + rand(0, 0.05), f: pick() / 2, f2: pick(), glide: 0.05, d: 0.06, vol: 0.035 + 0.01 * w(s) });
        S.noise({ at: end - 0.25, a: 0.24, d: 0.02, vol: 0.22, type: "bandpass", f: 3000, f2: 300, q: 1 }); // it drains
        S.kick({ at: end, f1: 110, f2: 38, d: 0.7, vol: 0.7 }); // the splash
        S.noise({ at: end, d: 0.7, vol: 0.45, type: "highpass", f: 1000, f2: 2600 });
        S.tone({ at: end, f: 659.25, f2: 164.81, glide: 0.25, d: 0.3, vol: 0.22 });
        for (let i = 0; i < 9; i++) { const f = pick() * 2; S.tone({ at: end + 0.35 + i * 0.12 + rand(0, 0.05), f, f2: f * 1.4983, glide: 0.04, d: 0.05, vol: 0.035 }); } // droplets fall back
        [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => S.bell({ at: end + 0.05 + i * 0.07, f, vol: 0.09, d: 1.4 })); // E major
        S.kick({ at: T.land, f1: 160, f2: 70, d: 0.2, vol: 0.25 }); S.noise({ at: T.land, d: 0.15, vol: 0.16, type: "highpass", f: 2000 });
      } },

    // 6 Invisible: mist, the spirit fades to a shimmer, passes straight through the number (it ripples), slips off the
    // edge, then quietly pops back into sight where it started: a small pop and a glint, no ring and no flash.
    { dur: 6.6, hit: 4.4, key: 73.42, draw(env, t) {
      const sp = SPIRITS[5], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#1C46B8", "#030A21", 0.6 + 0.4 * seg(t, 0, 1.5));
      if (Math.random() < 0.25) env.P.add({ x: rand(-50, W + 50), y: rand(H * 0.1, H * 0.95), vx: rand(-20, 20), vy: rand(-10, 10), life: rand(2.5, 4), size: rand(60, 140), shape: "soft", c: Math.random() < 0.5 ? "#4C7DFF" : "#9DB8FF", a: 0.35, fadeIn: 1 });
      const vis = seg(t, 0.5, 1.4) * (1 - seg(t, 1.6, 2.4)) + seg(t, 4.3, 4.34);
      const path = seg(t, 2.4, 4.3), px = t < 2.4 ? gx : t < 4.3 ? -R * 2 + (W + R * 4) * E.inOut(path) : gx, py = t < 2.4 || t >= 4.3 ? gy : ny + R * 0.9 + Math.sin(path * TAU) * 10;
      if (t > 0.5 && t < 1.4 && Math.random() < 0.7) burst(env, gx + rand(-R, R), gy - rand(0, R * 2), ["#BFD2FF", "#FFFFFF"], 2, 60);
      const nAlpha = seg(t, 0.9, 1.6) * (t < 4.3 ? 0.55 : 1);
      if (t < 4.3) drawNumber(env, cx, ny, { alpha: nAlpha, slices: t < 2.4 ? null : y => { const d = Math.abs(px - cx), near = clamp(1 - d / (env.num.w * 0.9)); return near * 22 * Math.sin(y * 0.09 + t * 14); } });
      else { drawNumber(env, cx, ny, { alpha: 0.55 + 0.45 * seg(t, 4.3, 4.6) }); glow(ctx, cx, ny, env.num.w * (0.9 + 0.06 * Math.sin(t * 3)), sp.c, 0.35 * seg(t, 4.3, 4.8)); }
      once(env, "hit", t, 4.3, () => { env.shake = 2; burst(env, gx, gy - R * 0.6, ["#FFFFFF", sp.hi], 14, 220); });
      const tw = seg(t, 4.3, 4.65); // a glint on the body as it pops in
      if (tw > 0 && tw < 1) { const k = Math.sin(tw * Math.PI), x = gx + R * 0.45, y = gy - R * 1.45, L = R * 1.1 * k; ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = `rgba(255,255,255,${0.9 * k})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke(); ctx.restore(); glow(ctx, x, y, R * 0.5 * k, "#FFFFFF", 0.8 * k); }
      if (t > 1.6 && t < 4.3) { glow(ctx, px, py - R * 0.5, R * 2.6, sp.hi, 0.3); gourd(env, px, py, R, sp, { ghost: true, alpha: 1 }); if (Math.random() < 0.6) env.P.add({ x: px + rand(-R, R), y: py - rand(0, R * 2), vx: rand(-30, 30), vy: rand(-30, 10), life: 0.6, size: rand(1, 2.5), c: "#DCE6FF" }); }
      gourd(env, gx, gy, R * (t < 1.6 ? E.out(seg(t, 0.5, 1.2)) : 1 + 0.1 * Math.sin(seg(t, 4.3, 4.52) * Math.PI)), sp, { alpha: vis, aura: 0.35 * vis });
    },
      T: { appear: 0.5, vanish: 1.6, pass: [2.4, 4.3], back: 4.3 }, // the times the drawing above uses
      sound(S, T, env) {
        const { W, R, cx } = env, [p0, p1] = T.pass, px = s => -R * 2 + (W + R * 4) * E.inOut(seg(s, p0, p1));
        const pan = s => clamp((px(s) / W) * 2 - 1, -1, 1), near = s => clamp(1 - Math.abs(px(s) - cx) / (env.num.w * 0.9));
        [1174.66, 1479.98, 1760, 1318.51, 2349.32, 1975.53, 2959.96].forEach((f, i) => S.bell({ at: T.appear + i * 0.12, f, vol: 0.05, d: 0.6, pan: rand(-0.5, 0.5) })); // materialises (key of D major throughout)
        S.noise({ at: T.appear, a: 0.5, d: 0.5, vol: 0.05, type: "highpass", f: 6000 });
        S.tone({ at: 0.9, f: 587.33, a: 0.5, d: 0.9, vol: 0.04 }); // the faint number
        S.noise({ at: T.vanish, a: 0.3, d: 0.3, vol: 0.22, type: "bandpass", f: 700, f2: 7000, q: 1.5 }); // fwip: gone
        S.tone({ at: T.vanish, f: 1760, f2: 440, glide: 0.7, a: 0.05, d: 0.7, vol: 0.06 });
        const len = p1 - p0;
        S.noise({ at: p0, a: 0.3, hold: len - 0.9, d: 0.35, vol: 0.2, type: "bandpass", q: 4, fCurve: s => 900 + 650 * Math.sin(s * 9), pan }); // airy phasing that follows the ghost, gone quiet before the pop
        S.noise({ at: p0, a: 0.3, hold: len - 0.9, d: 0.35, vol: 0.12, type: "bandpass", q: 4, fCurve: s => 1800 + 900 * Math.sin(s * 9 + 2), pan });
        S.tone({ at: p0, curve: s => 880 * (1 + 0.035 * Math.sin(s * TAU * 9)), a: 0.02, hold: len - 0.1, d: 0.08, vol: 0.14, gCurve: near, pan }); // warbles as it passes through the number
        S.tone({ at: T.back, f: 587.33, f2: 1174.66, glide: 0.035, d: 0.22, vol: 0.38 }); // pop: back
        S.noise({ at: T.back, d: 0.03, vol: 0.28, type: "bandpass", f: 2500, q: 1.5 });
        S.bell({ at: T.back + 0.05, f: 2349.32, vol: 0.1, d: 1.0, pan: 0.3 }); // the glint
        [1174.66, 1479.98, 1760].forEach((f, i) => S.bell({ at: T.back + 0.18 + i * 0.09, f, vol: 0.07, d: 1.4 })); // a soft D major
      } },
    // 7 Magic gourd: an old enchanted gourd opens; reality bends into its mouth, runes and the number are dragged in on
    // three pulls; the lid slams, a seal 封 stamps it shut, a beat of silence, then it bursts open and gives the number back.
    { dur: 7.6, hit: 5.0, words: 5.6, key: 110, T: { appear: 0.5, charge: 1.0, lid: 1.5, swirl: 1.7, pull: 2.2, swells: [2.65, 3.25, 3.8], swallow: 4.15, shut: 4.4, seal: 4.55, release: 5.0 },
      RUNES: [..."乾坤日月封印灵宝"],
      pull(t) { // how hard the mouth pulls on everything (negative after the release: it springs back)
        const T = this.T; if (t >= T.release) return -0.35 * Math.exp(-(t - T.release) * 4) * Math.cos((t - T.release) * 14);
        let p = 0.35 * E.inOut(seg(t, T.pull, T.swallow)); for (const s of T.swells) p += 0.22 * pulse(t, s, 5); return p;
      },
      warp(x, y, m, p, L) { // pull a point towards the mouth and twist it round: space bending
        const dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy) || 1, f = Math.exp(-d / L), s = 1 - clamp(p * 2.2 * f, -0.6, 0.92), a = p * 2.5 * f, c = Math.cos(a), n = Math.sin(a);
        return [m.x + (dx * c - dy * n) * s, m.y + (dx * n + dy * c) * s];
      },
      draw(env, t) {
        const sp = SPIRITS[6], T = this.T, { ctx, W, H, cx, ny, gx, gy, R } = env, m = { x: gx, y: gy - R * 1.05 }, p = this.pull(t), L = Math.max(W, H) * 0.35;
        const hush = seg(t, T.seal, T.seal + 0.15) * (1 - seg(t, T.release, T.release + 0.05)); // the silent beat
        background(env, "#6B17B8", "#12021F", (0.6 + 0.4 * seg(t, 0, 1.5)) * (1 - 0.5 * hush));
        if (!env.stars) env.stars = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.6, 1.8), k: rand(0, TAU) }));
        ctx.save(); ctx.strokeStyle = hexA(sp.hi, (0.04 + 0.14 * seg(t, T.charge, T.pull)) * (1 - 0.6 * hush)); ctx.lineWidth = 1; // the fabric of space: a grid that bends
        const st = Math.max(W, H) / 14;
        for (let x0 = -st; x0 <= W + st; x0 += st) { ctx.beginPath(); for (let y0 = -st, i = 0; y0 <= H + st; y0 += st / 2, i++) { const [x, y] = this.warp(x0, y0, m, p, L); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
        for (let y0 = -st; y0 <= H + st; y0 += st) { ctx.beginPath(); for (let x0 = -st, i = 0; x0 <= W + st; x0 += st / 2, i++) { const [x, y] = this.warp(x0, y0, m, p, L); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
        ctx.restore();
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        for (const s of env.stars) { const [x, y] = this.warp(s.x, s.y, m, p, L), d = Math.hypot(x - m.x, y - m.y); if (d < R * 0.8) continue; ctx.globalAlpha = (0.4 + 0.4 * Math.sin(t * 3 + s.k)) * clamp(d / (R * 3)); ctx.fillStyle = "#F3E2FF"; ctx.beginPath(); ctx.arc(x, y, s.s, 0, TAU); ctx.fill(); }
        ctx.restore();
        const appear = E.back(seg(t, T.appear, T.appear + 0.6));
        let lid = E.back(seg(t, T.lid, T.lid + 0.4)) * (1 - E.in(seg(t, T.shut - 0.1, T.shut)));
        if (t >= T.release) lid = E.out(seg(t, T.release, T.release + 0.12)) * (1 - E.inOut(seg(t, 5.8, 6.2)));
        if (t > T.charge && t < T.lid) gather(env, gx, gy - R * 0.6, Math.random() < 0.5 ? sp.hi : "#FFFFFF", 2, 700);
        if (t > T.swirl && t < T.pull + 0.3) for (let i = 0; i < 3; i++) { const a = t * 12 + i * 2.1; env.P.add({ x: m.x, y: m.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 90 - 260, drag: 0.96, life: 0.8, size: rand(1.5, 3), shape: "spark", c: Math.random() < 0.5 ? sp.hi : "#F0ABFC" }); } // energy streams out
        const pulling = t > T.pull && t < T.swallow;
        if (pulling) for (let i = 0; i < 6; i++) { const a = rand(0, TAU), r = Math.max(W, H) * rand(0.3, 0.6); env.P.add({ x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r, to: { x: m.x, y: m.y, k: 1400 + 1400 * clamp(p), r: 12 }, swirl: 900, drag: 0.9, life: 1.5, size: rand(1.5, 3.5), shape: "spark", c: Math.random() < 0.5 ? sp.hi : "#FFFFFF" }); }
        T.swells.forEach((s, i) => { if (t >= s && t < s + 0.22) glow(ctx, m.x, m.y, R * (2.5 + i), "#F0ABFC", 0.9 * (1 - seg(t, s, s + 0.22))); }); // each pull gulps light
        T.swells.forEach((s, i) => once(env, "sw" + i, t, s, () => { env.shake = 6 + i * 3; env.flash = 0.2; for (let j = 0; j < 30; j++) { const a = rand(0, TAU), r = Math.max(W, H) * 0.6; env.P.add({ x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r, to: { x: m.x, y: m.y, k: 3200, r: 12 }, swirl: 600, drag: 0.9, life: 1.2, size: rand(2, 4), shape: "spark", c: "#F0ABFC" }); } }));
        if (t > T.pull && t < T.shut) { ctx.save(); ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) { const r = R * (0.6 + i * 0.5) * (1 + 0.15 * Math.sin(t * 8 + i)); ctx.strokeStyle = hexA(sp.hi, 0.45 - i * 0.08); ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(m.x, m.y, r, r * 0.4, 0, t * (5 + i), t * (5 + i) + 4); ctx.stroke(); } ctx.restore(); }
        // the rune ring: turns round him, is dragged into the mouth, flies out at the release, then forms again
        const rin = E.in(seg(t, T.pull + 0.4, T.swallow)), body = { x: gx, y: gy - R * 0.6 }, ringA = seg(t, T.appear + 0.3, T.charge + 0.3);
        const rune = (ch, x, y, k, a, stretch = 0) => { if (k <= 0.01) return; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1 + stretch * 1.5, 1 - stretch * 0.4); ctx.globalAlpha = k; ctx.drawImage(sprite(sp.c), -R * 0.5, -R * 0.5, R, R); ctx.fillStyle = "#F7E8FF"; ctx.fillText(ch, 0, 0); ctx.restore(); };
        ctx.save(); ctx.font = `700 ${Math.round(R * 0.5)}px "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        this.RUNES.forEach((ch, i) => {
          const a = (i / 8) * TAU + t * 0.8 + rin * 6;
          if (t < T.swallow) { const r = R * 2.5 * (1 - rin), ox = body.x + (m.x - body.x) * rin, oy = body.y + (m.y - body.y) * rin, x = ox + Math.cos(a) * r, y = oy + Math.sin(a) * r * 0.45; rune(ch, x, y, ringA * (1 - rin * 0.6), rin ? Math.atan2(m.y - y, m.x - x) : 0, rin); }
          else if (t >= T.release) {
            const f = E.out(seg(t, T.release, T.release + 0.9)), r = R * (0.5 + 9 * f), b = (i / 8) * TAU; rune(ch, m.x + Math.cos(b) * r, m.y + Math.sin(b) * r, 1 - seg(t, T.release + 0.3, T.release + 0.9), 0);
            const back = seg(t, T.release + 0.9, T.release + 1.7); rune(ch, body.x + Math.cos(a) * R * 2.5, body.y + Math.sin(a) * R * 2.5 * 0.45, back, 0);
          }
        });
        ctx.restore();
        if (t > 0.8 && t < T.swallow) { // the number: bends with space, then is stretched and spun into the mouth
          const f = E.in(seg(t, 2.5, T.swallow)), d0 = Math.hypot(cx - m.x, ny - m.y), a = f * TAU * 1.25;
          let [x, y] = this.warp(cx, ny, m, p, L); const ang = Math.atan2(y - m.y, x - m.x) + a, r = (1 - f) * Math.hypot(x - m.x, y - m.y);
          if (f > 0) { x = m.x + Math.cos(ang) * r; y = m.y + Math.sin(ang) * r; }
          drawNumber(env, x, y, { alpha: seg(t, 0.8, 1.3) * (1 - seg(t, T.swallow - 0.1, T.swallow)), scale: 1 - f * 0.95, rot: a * 0.6, stretch: { a: ang, k: 1 + 1.4 * Math.sin(Math.min(f, 0.85) * Math.PI) + 0.15 * clamp(p) } });
          if (d0 && f > 0.2 && Math.random() < 0.7) env.P.add({ x, y, to: { x: m.x, y: m.y, k: 2400, r: 10 }, swirl: 700, drag: 0.9, life: 0.6, size: rand(1.5, 3), shape: "spark", c: "#FFFFFF" });
        }
        once(env, "swallow", t, T.swallow, () => { env.flash = 0.2; burst(env, m.x, m.y, [sp.hi, "#FFFFFF"], 30, 300); });
        once(env, "shut", t, T.shut, () => { env.shake = 12; env.flash = 0.3; burst(env, m.x, m.y, ["#F0ABFC", "#FFFFFF"], 40, 500); });
        if (t >= T.shut && t < T.shut + 0.25) glow(ctx, m.x, m.y, R * 3, "#FFFFFF", 0.8 * (1 - seg(t, T.shut, T.shut + 0.25)));
        once(env, "hit", t, T.release, () => { env.shake = 22; env.flash = 0.75; burst(env, m.x, m.y, [sp.hi, "#FFFFFF", "#F0ABFC"], 160, 1100); burst(env, gx, gy - R * 0.55, ["#FF4FA3", "#FFD1EC"], 30, 600, "shard", 400); });
        if (t > T.release) { const f = E.out(seg(t, T.release, T.release + 0.5)); drawNumber(env, m.x + (cx - m.x) * f, m.y + (ny - m.y) * f, { scale: 0.2 + 0.8 * E.back(seg(t, T.release, T.release + 0.6)) }); if (f >= 1) glow(ctx, cx, ny, env.num.w * (0.9 + 0.06 * Math.sin(t * 4)), sp.c, 0.35); }
        const shiver = t > T.seal + 0.1 && t < T.release ? Math.sin(t * 70) * 0.035 * seg(t, T.seal + 0.1, T.release) : 0;
        const charge = seg(t, T.charge, T.lid) * (1 - seg(t, T.lid, T.lid + 1));
        gourd(env, gx, gy, R * appear, sp, { lid, aura: 0.35 + lid * 0.3 + charge * 0.5, scaleX: 1 + shiver + (pulling ? Math.sin(t * 60) * 0.012 : 0) });
        engrave(env, gx, gy, R * appear, 0.5 + 0.5 * charge + 0.4 * hush + 0.2 * Math.sin(t * 2.4));
        if (t >= T.seal && t < T.release + 0.3) { // the seal stamp
          const f = E.out(seg(t, T.seal, T.seal + 0.14)), s = R * 1.3 * (1.8 - 0.8 * f);
          ctx.save(); ctx.globalAlpha = f * (1 - seg(t, T.release, T.release + 0.3)); ctx.translate(gx, gy - R * 0.55); ctx.rotate(-0.08);
          glow(ctx, 0, 0, s * 1.4, "#FF4FA3", 0.6); ctx.strokeStyle = "#FFD1EC"; ctx.lineWidth = s * 0.08; ctx.strokeRect(-s / 2, -s / 2, s, s);
          ctx.fillStyle = "#FFE6F4"; ctx.font = `800 ${Math.round(s * 0.72)}px "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("封", 0, s * 0.03);
          ctx.restore();
        }
      },
      sound(S, T) {
        S.pad({ at: 0, notes: [110, 164.81], type: "triangle", a: 1, hold: T.seal - 1, d: 0.1, vol: 0.06, lp: 700 }); // the old drone; it stops dead at the seal
        S.noise({ at: 0.2, a: 0.8, d: 0.5, vol: 0.04, type: "highpass", f: 7000 });
        [1318.51, 1760, 1975.53].forEach((f, i) => S.bell({ at: T.appear + i * 0.08, f, vol: 0.06, d: 0.9 })); // key of A minor throughout
        S.pad({ at: T.charge, notes: [220, 261.63, 329.63, 392], a: 0.5, hold: 0, d: 0.5, vol: 0.06, lp: 400, lp2: 2600 }); // mystical charge
        S.tone({ at: T.lid, f: 220, f2: 440, glide: 0.25, type: "triangle", d: 0.35, vol: 0.12 }); // the lid lifts
        S.noise({ at: T.lid, a: 0.05, d: 0.45, vol: 0.13, type: "bandpass", f: 400, f2: 2600, q: 1.5 });
        S.noise({ at: T.swirl, a: 0.5, hold: T.swallow - T.swirl - 0.6, d: 0.1, vol: 0.2, type: "bandpass", q: 5, fCurve: s => 600 + 400 * Math.sin(s * TAU * 1.5) + 1600 * clamp(this.pull(s)), pan: s => 0.6 * Math.sin(s * TAU * 1.5) }); // swirling
        S.pad({ at: T.pull, notes: [146.83, 220, 293.66], type: "sawtooth", a: T.swallow - T.pull - 0.1, d: 0.1, vol: 0.045, lp: 300, lp2: 1800 });
        T.swells.forEach((s, i) => { // each pull: a swell into it, then a deep gulp
          S.noise({ at: s - 0.3, a: 0.26, d: 0.02, vol: 0.16 + i * 0.05, type: "lowpass", f: 300, f2: 2400 });
          S.noise({ at: s, d: 0.06, vol: 0.22, type: "bandpass", f: 1100, q: 1.2 });
          S.tone({ at: s, f: [440, 523.25, 659.25][i], f2: 110, glide: 0.35, d: 0.4, vol: 0.18 }); S.kick({ at: s, f1: 90, f2: 40, d: 0.35, vol: 0.3 + i * 0.08 });
        });
        S.tone({ at: T.swallow, f: 880, f2: 110, glide: 0.25, d: 0.3, vol: 0.28 }); // swallowed
        S.kick({ at: T.shut, f1: 240, f2: 70, d: 0.18, vol: 0.6 }); S.noise({ at: T.shut, d: 0.07, vol: 0.38, type: "lowpass", f: 1800 }); // thock
        S.bell({ at: T.seal, f: 110, vol: 0.4, d: 2.6, ratios: [1, 1.5, 2, 3] }); // the seal: a low A, with a bare fifth high above
        [1318.51, 1760].forEach(f => S.bell({ at: T.seal + 0.01, f, vol: 0.05, d: 1.6 }));
        S.kick({ at: T.release, f1: 150, f2: 40, d: 0.6, vol: 0.5 }); // released: a soft burst, then a rising shimmer that stays open
        S.noise({ at: T.release, d: 0.9, vol: 0.22, type: "bandpass", f: 2500, f2: 400, q: 0.8 });
        [880, 1046.5, 1318.51, 1479.98, 1975.53, 2637.02].forEach((f, i) => S.bell({ at: T.release + 0.04 + i * 0.09, f, vol: 0.05, d: 1.8 })); // A C E F# B E: A minor with a magic sixth
        S.pad({ at: T.release + 0.05, notes: [220, 329.63, 493.88], type: "sine", a: 0.5, hold: 0.8, d: 2.2, vol: 0.05, lp: 4000 }); // A, E, B: no third, it floats
        S.pad({ at: T.release + 0.3, notes: [110, 164.81], type: "triangle", a: 0.8, hold: 0.6, d: 1.5, vol: 0.035, lp: 700 }); // the old drone returns
      } },
  ];

  // Fine gold lines on the magic gourd: a band of rune marks and two curls, so it reads as an old, enchanted thing.
  function engrave(env, x, y, R, k) {
    if (k <= 0.01 || R <= 1) return; const { ctx } = env;
    ctx.save(); gourdPath(ctx, x, y, R, false, true); ctx.clip(); ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255,214,140,${0.5 * clamp(k)})`; ctx.lineWidth = Math.max(1, R * 0.035); ctx.lineCap = "round";
    ctx.beginPath(); ctx.ellipse(x, y + R * 0.42, R * 0.95, R * 0.22, 0, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y + R * 0.62, R * 0.8, R * 0.18, 0, 0, Math.PI); ctx.stroke();
    for (let i = 0; i < 9; i++) { const a = 0.15 * Math.PI + (i / 8) * 0.7 * Math.PI, px = x + Math.cos(a) * R * 0.88, py = y + R * 0.5 + Math.sin(a) * R * 0.2; ctx.beginPath(); ctx.moveTo(px, py - R * 0.05); ctx.lineTo(px + (i % 2 ? R * 0.05 : -R * 0.05), py + R * 0.05); ctx.stroke(); }
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * R * 0.68, y - R * 0.05, R * 0.16, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.6 : Math.PI * 1.6); ctx.stroke(); }
    ctx.restore();
  }

  // Iron scene helpers: a crack is a set of jagged lines out from a point; the number gets a passing sheen.
  function crackFrom(x, y, len, dir = null) {
    const lines = [], n = dir == null ? 9 : 4;
    for (let i = 0; i < n; i++) {
      let a = dir == null ? (i / n) * TAU + rand(-0.2, 0.2) : dir + rand(-0.9, 0.9), px = x, py = y; const pts = [[px, py]], steps = 8;
      for (let s = 0; s < steps; s++) { a += rand(-0.35, 0.35); const l = (len / steps) * rand(0.6, 1.3); px += Math.cos(a) * l; py += Math.sin(a) * l; pts.push([px, py]); }
      lines.push(pts);
    }
    return { at: null, lines };
  }
  function drawCracks(env, t) {
    const { ctx } = env;
    for (const c of env.cracks) {
      if (c.at == null) c.at = t; const f = E.out(seg(t, c.at, c.at + 0.25)), fade = 1 - 0.5 * seg(t, c.at + 1.5, c.at + 3);
      for (const pts of c.lines) {
        const upto = Math.max(1, Math.floor(f * (pts.length - 1)));
        for (const [w, col] of [[6, `rgba(255,236,170,${0.25 * fade})`], [1.6, `rgba(255,255,255,${0.9 * fade})`]]) {
          ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i <= upto; i++) ctx.lineTo(...pts[i]); ctx.stroke();
        }
      }
    }
  }
  function numberSheen(env, x, y, t, from) {
    const { ctx } = env, s = env.num, f = ((t - from) % 1.8) / 0.8; if (f > 1 || f < 0) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.beginPath(); ctx.rect(x - s.w * 0.32, y - s.h * 0.3, s.w * 0.64, s.h * 0.6); ctx.clip();
    const sx = x - s.w * 0.6 + f * s.w * 1.2, g = ctx.createLinearGradient(sx - 30, 0, sx + 30, 0);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.translate(sx, y); ctx.transform(1, 0, -0.4, 1, 0, 0); ctx.fillRect(-30, -s.h, 60, s.h * 2); ctx.restore();
  }

  // ---------- Milestone: the seven spirits merge into the diamond gourd (about 22 s) ----------
  // 0-4.5 each spirit arrives with its own small power; 4.5-6.5 they circle; 6.5-10 each fires its colour into the core
  // while the ring spins faster; 10-13.5 they are absorbed and the core beats like a heart; 13.5 flash; shards build the
  // diamond gourd; 14.2 reveal; then three fireworks and a calm finish.
  const msW = t => (t < 4.5 ? 0.25 : t < 6.5 ? 0.25 + 0.55 * seg(t, 4.5, 6.5) : t < 10.8 ? 0.8 + 3.7 * E.in(seg(t, 6.5, 10.8)) : 4.5); // ring spin, radians per second
  const MILESTONE = { dur: 22, hit: 14.2, words: 15.2, key: 65.41, spin: integrate(msW, 25), w: msW,
    T: { intro: [0.3, 0.9, 1.5, 2.1, 2.7, 3.3, 3.9], orbit: 4.5, beams: [6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5], merge: [9.9, 10.8], beats: [11.3, 12.05, 12.65, 13.1], flash: 13.5, hit: 14.2, fireworks: [16.0, 17.2, 18.4] },
    pos(env, i, t) {
      const { W, H, cx, R } = env, my = H * 0.42, ring = Math.min(W, H) * 0.34, conv = E.in(seg(t, ...this.T.merge)), a = (i / 7) * TAU - Math.PI / 2 + this.spin(t), r = ring * (1 - conv);
      return { x: cx + Math.cos(a) * r, y: my + Math.sin(a) * r * 0.9 + R * 0.45 * (1 - conv), s: R * 0.55 * (1 - 0.7 * conv), a };
    },
    fireworks(env) { const { W, H } = env; return [{ x: W * 0.22, y: H * 0.15 }, { x: W * 0.8, y: H * 0.12 }, { x: W * 0.5, y: H * 0.07 }]; },
    draw(env, t) {
      const T = this.T, { ctx, W, H, cx, ny, gx, gy, R } = env, my = H * 0.42, ring = Math.min(W, H) * 0.34, merged = seg(t, ...T.merge), spin = this.spin(t);
      ctx.fillStyle = "#07050F"; ctx.fillRect(-40, -40, W + 80, H + 80);
      SPIRITS.forEach((sp, i) => { const a = (i / 7) * TAU + spin, r = Math.max(W, H) * 0.33 * (1 - 0.5 * merged); glow(ctx, cx + Math.cos(a) * r, my + Math.sin(a) * r, Math.max(W, H) * 0.55 * (0.8 - 0.4 * merged), sp.c, 0.42 * seg(t, T.intro[i], T.intro[i] + 0.6) * (t < T.flash ? 1 : 0.6)); });
      const lit = T.beams.filter(b => t >= b).length; // beams into the core so far
      if (t < T.flash) SPIRITS.forEach((sp, i) => { // the beams, under the spirits
        const b = T.beams[i]; if (t < b) return; const p = this.pos(env, i, t);
        once(env, "beam" + i, t, b, () => { env.flash = 0.08; env.shake = 3; burst(env, p.x, p.y - p.s, [sp.hi, "#FFFFFF"], 14, 300); });
        beam(ctx, p.x, p.y - p.s * 0.6, cx, my, sp.hi, (4 + 3 * seg(t, b, T.merge[0])) * (0.85 + 0.15 * Math.sin(t * 40 + i)), 1 - 0.5 * merged);
      });
      if (t < T.merge[1]) SPIRITS.forEach((sp, i) => {
        const at = T.intro[i]; if (t < at) return;
        const p = this.pos(env, i, t), k = seg(t, at, at + 0.6), live = t < at + 0.6, o = { aura: 0.5, eye: i === 1 ? 0.6 : 0, metal: i === 2 ? 0.7 : 0 };
        let s = p.s * E.back(seg(t, at, at + 0.35)), y = p.y;
        if (live) { // its own small power, the moment it arrives
          if (i === 0) { const q = Math.sin(k * Math.PI); s *= 1 + 0.45 * q; once(env, "m0", t, at, () => { env.shake = 6; dust(env, p.x, p.y + p.s, 10, 260); }); }
          if (i === 1) { o.eye = 1.4; const [ex, ey] = toEdge(p.x, p.y - p.s * 0.2, p.x + Math.cos(p.a) * 10, p.y + Math.sin(p.a) * 10 - p.s * 0.2, W, H); if (k < 0.5) beam(ctx, p.x, p.y - p.s * 0.2, ex, ey, sp.hi, 4, 1 - k * 2); }
          if (i === 2) { o.metal = 1; if (k < 0.25) strike(ctx, p.x + 30, -30, p.x, p.y - p.s * 1.8, "#FFF3B0", 2.5, 1 - k * 4); once(env, "m2", t, at, () => burst(env, p.x, p.y - p.s * 1.8, ["#FFF6CC", "#FFFFFF"], 16, 400)); }
          if (i === 3) once(env, "m3", t, at, () => flames(env, p.x, p.y + p.s * 0.6, 26, { spread: p.s, vy: -320, size: [10, 22], life: [0.4, 0.8] }));
          if (i === 4) { o.rot = E.out(k) * TAU * 2; once(env, "m4", t, at, () => burst(env, p.x, p.y - p.s * 0.6, ["#FFFFFF", sp.hi], 24, 360)); }
          if (i === 5) { o.alpha = k < 0.7 && Math.sin(t * 70) > 0 ? 0.25 : 1; }
          if (i === 6) { o.lid = Math.sin(k * Math.PI); once(env, "m6", t, at, () => burst(env, p.x, p.y - p.s * 1.1, ["#F0ABFC", "#FFFFFF", sp.hi], 24, 340)); }
        }
        if (t > T.orbit && Math.random() < 0.8) env.P.add({ x: p.x, y: p.y - p.s * 0.6, life: 0.45, size: p.s * 0.9, grow: -0.6, shape: "flame", c: sp.c, a: 0.5 }); // colour trails
        gourd(env, p.x, y, s, sp, o);
      });
      const core = clamp(lit / 7 + merged * 0.5); // the core: brighter with each beam, then a beating heart
      if (core > 0 && t < T.flash) {
        let beat = 0; T.beats.forEach((b, k) => { beat += pulse(t, b, 9) + 0.5 * pulse(t, b + 0.16, 9); once(env, "beat" + k, t, b, () => { env.shake = 3 + 2 * k; env.flash = 0.06 + 0.04 * k; }); });
        const squeeze = 1 - 0.45 * E.in(seg(t, 13.1, T.flash)), rr = ring * (0.12 + 0.33 * core) * (1 + 0.25 * beat) * squeeze;
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        SPIRITS.forEach((sp, i) => { ctx.strokeStyle = hexA(sp.hi, 0.7 * core); ctx.lineWidth = 3 + core * 6; ctx.beginPath(); const r = rr * (1.1 + i * 0.06), a0 = spin * 1.6 + (i / 7) * TAU; ctx.arc(cx, my, r, a0, a0 + 1.4); ctx.stroke(); });
        ctx.restore(); glow(ctx, cx, my, rr * 2.2, "#FFFFFF", 0.95 * core);
        if (t > T.merge[0]) { for (let i = 0; i < 4; i++) { const a = rand(0, TAU), r = Math.max(W, H) * rand(0.5, 0.7); env.P.add({ x: cx + Math.cos(a) * r, y: my + Math.sin(a) * r, to: { x: cx, y: my, k: 1600, r: rr * 0.5 }, swirl: 300, drag: 0.95, life: 1.4, size: rand(1.5, 3), shape: "spark", c: SPIRITS[i % 7].hi }); } env.shake = Math.max(env.shake, 2 * seg(t, T.merge[0], T.flash)); }
        const dark = 0.5 * seg(t, T.merge[1], T.flash); // the edges darken while it builds
        if (dark > 0) { const g = ctx.createRadialGradient(cx, my, ring * 0.4, cx, my, Math.max(W, H) * 0.8); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${dark})`); ctx.fillStyle = g; ctx.fillRect(-40, -40, W + 80, H + 80); }
      }
      once(env, "flash", t, T.flash, () => { // white out; shards fly in from everywhere to build the diamond gourd
        env.shake = 26; env.flash = 1.6; const all = SPIRITS.map(s => s.hi).concat("#FFFFFF"); burst(env, cx, my, all, 120, 1200);
        const D = R * 1.25, by = gy - R * 0.15; env.shards = Array.from({ length: 60 }, (_, i) => { const top = Math.random() < 0.3, rr = (top ? 0.62 : 1) * D * Math.sqrt(Math.random()), a = rand(0, TAU), b = rand(0, TAU), far = Math.max(W, H) * rand(0.6, 0.9);
          return { sx: gx + Math.cos(b) * far, sy: by + Math.sin(b) * far, tx: gx + Math.cos(a) * rr, ty: (top ? by - D * 1.32 : by) + Math.sin(a) * rr, r0: rand(-6, 6), d: rand(0, 0.25), s: rand(5, 11), c: i % 3 ? "#DFF6FF" : `hsl(${rand(0, 360)},100%,85%)` }; });
      });
      if (env.shards && t < T.hit + 0.05) { ctx.save(); ctx.globalCompositeOperation = "lighter"; for (const q of env.shards) { const f = E.inOut(seg(t, T.flash + q.d, T.hit)), x = q.sx + (q.tx - q.sx) * f, y = q.sy + (q.ty - q.sy) * f; ctx.save(); ctx.translate(x, y); ctx.rotate(q.r0 * (1 - f)); ctx.fillStyle = q.c; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(0, -q.s); ctx.lineTo(q.s * 0.7, q.s * 0.6); ctx.lineTo(-q.s * 0.6, q.s * 0.4); ctx.closePath(); ctx.fill(); ctx.restore(); } ctx.restore(); }
      once(env, "hit", t, T.hit, () => { env.shake = 28; env.flash = 1.0; const all = SPIRITS.map(s => s.hi).concat("#FFFFFF"); burst(env, cx, ny, all, 200, 1300); burst(env, gx, gy - R, all, 60, 700, "shard", 500); });
      if (t > T.hit) { // the diamond gourd and the number, with turning rays and seven rainbow rings
        const f = seg(t, T.hit, T.hit + 0.6), rise = Math.sin(t * 1.6) * 4;
        ctx.save(); ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + t * 0.25; ctx.fillStyle = `hsla(${(i * 26 + t * 40) % 360},100%,75%,${0.09 * f})`; ctx.beginPath(); ctx.moveTo(cx, ny); ctx.arc(cx, ny, Math.max(W, H), a, a + 0.11); ctx.fill(); } ctx.restore();
        SPIRITS.forEach((sp, i) => shockwave(env, cx, ny, seg(t, T.hit + i * 0.06, T.hit + 1.4 + i * 0.06), sp.hi, Math.max(W, H) * 0.95, 10));
        glow(ctx, gx, gy - R * 0.6, R * 4, "#BFE9FF", 0.5 * f);
        gourd(env, gx, gy + rise - R * 0.15, R * 1.25 * E.back(f), DIAMOND, { diamond: true, aura: 0.6 });
        drawNumber(env, cx, ny, { scale: 0.4 + 0.6 * E.back(seg(t, T.hit, T.hit + 0.6)) + 0.03 * Math.sin(t * 3) });
        if (Math.random() < 0.7) env.P.add({ x: cx + rand(-1, 1) * W * 0.45, y: ny + rand(-1, 1) * H * 0.3, life: rand(0.5, 1.1), size: rand(1, 2.6), c: `hsl(${rand(0, 360)},100%,85%)`, fadeIn: 1 });
      }
      this.fireworks(env).forEach((p, i) => { // a rocket climbs, then bursts in the seven colours
        const f0 = T.fireworks[i], u = seg(t, f0 - 0.55, f0);
        if (u > 0 && u < 1) { const y = H * 0.8 + (p.y - H * 0.8) * E.out(u); glow(ctx, p.x, y, 10, "#FFFFFF", 0.9); env.P.add({ x: p.x + rand(-2, 2), y, vy: 60, life: 0.4, size: rand(1, 2), c: "#FFE9A8" }); }
        once(env, "fw" + i, t, f0, () => { env.flash = 0.15; env.shake = 6; for (let k = 0; k < 84; k++) { const a = (k / 84) * TAU + rand(-0.03, 0.03), v = rand(0.85, 1) * Math.min(W, H) * 0.75; env.P.add({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: 160, drag: 0.95, life: rand(1.3, 1.9), size: rand(2.2, 3.6), c: SPIRITS[k % 7].hi }); if (k % 3 === 0) env.P.add({ x: p.x, y: p.y, vx: Math.cos(a) * v * 0.98, vy: Math.sin(a) * v * 0.98, ay: 160, drag: 0.95, life: 1.2, size: 9, shape: "flame", c: SPIRITS[k % 7].c, a: 0.5 }); } glow(ctx, p.x, p.y, 120, "#FFFFFF", 0.9); });
        if (t > f0 + 0.3 && t < f0 + 1.2 && Math.random() < 0.6) env.P.add({ x: p.x + rand(-1, 1) * W * 0.25, y: p.y + rand(-0.5, 1) * W * 0.25, life: rand(0.1, 0.25), size: rand(1, 2), c: "#FFFFFF" }); // glitter
      });
    },
    sound(S, T, env) {
      const notes = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33]; // each spirit arrives on its own note
      T.intro.forEach((at, i) => {
        S.tone({ at, f: notes[i], type: "triangle", d: 0.9, vol: 0.12 }); S.tone({ at, f: notes[i] * 2, d: 0.6, vol: 0.04 });
        if (i === 0) S.kick({ at, f1: 120, f2: 45, d: 0.35, vol: 0.5 }); // stomp
        if (i === 1) S.tone({ at, f: 2093, f2: 523.25, d: 0.15, type: "square", vol: 0.04, lp: 5000 }); // zap
        if (i === 2) { S.noise({ at, d: 0.1, vol: 0.28, type: "highpass", f: 1500 }); S.bell({ at, f: 1567.98, vol: 0.08, d: 0.8, metal: 1 }); } // strike and ring
        if (i === 3) S.noise({ at, a: 0.02, d: 0.4, vol: 0.26, type: "bandpass", f: 400, f2: 2500, q: 0.9 }); // fwoosh
        if (i === 4) S.tone({ at, f: 392, f2: 783.99, glide: 0.12, d: 0.15, vol: 0.18 }); // bloop
        if (i === 5) S.noise({ at, d: 0.3, vol: 0.15, type: "bandpass", f: 3000, f2: 8000, q: 2.5 }); // shwing
        if (i === 6) [1567.98, 2093, 2637.02].forEach((f, k) => S.bell({ at: at + k * 0.05, f, vol: 0.05, d: 0.6, ratios: [1, 2] })); // sparkle
      });
      const build = T.flash - T.orbit;
      S.pad({ at: T.orbit, notes: [130.81, 196], type: "triangle", a: 2, hold: build - 2.07, d: 0.03, vol: 0.06, lp: 400, lp2: 1800 }); // a chord grows under the ring
      S.noise({ at: T.orbit, a: 2, hold: build - 2.07, d: 0.03, vol: 0.09, type: "bandpass", q: 3, fCurve: s => 300 + 160 * this.w(s), gCurve: s => 0.5 + 0.5 * Math.cos(this.spin(s) * 7), pan: s => 0.5 * Math.sin(this.spin(s)) }); // a whoosh as each spirit passes
      T.beams.forEach((at, i) => { S.tone({ at, f: 2093, f2: 523.25, d: 0.14, type: "square", vol: 0.035, lp: 4000 }); S.noise({ at, d: 0.08, vol: 0.15, type: "bandpass", f: 3500, q: 1.5 }); S.pad({ at, notes: [[130.81, 164.81, 196, 261.63, 329.63, 392, 523.25][i]], type: "sawtooth", a: 0.15, hold: T.flash - at - 0.24, d: 0.03, vol: 0.035, lp: 1200, detune: 6 }); }); // each beam adds a chord tone
      const rise = T.flash - T.merge[0];
      const duck = s => 1 - 0.8 * Math.max(0, ...T.beats.map(b => (s >= b - 0.005 ? Math.exp(-(s - b) * 8) : 0))); // the riser ducks on each heartbeat
      S.noise({ at: T.merge[0], a: rise - 0.08, d: 0.02, vol: 0.2, type: "bandpass", f: 300, f2: 6000, q: 1.2, gCurve: duck }); // riser
      S.tone({ at: T.merge[0], f: 130.81, f2: 523.25, glide: rise, type: "sawtooth", a: rise - 0.08, d: 0.02, vol: 0.06, lp: 1500 });
      T.beats.forEach((b, k) => { S.kick({ at: b, f1: 95, f2: 40, d: 0.4, vol: 0.5 + k * 0.08, drive: 1.5 }); S.kick({ at: b + 0.16, f1: 85, f2: 38, d: 0.3, vol: 0.32 + k * 0.05, drive: 1.5 }); }); // heartbeat
      S.noise({ at: T.flash - 0.45, a: 0.38, d: 0.01, vol: 0.28, type: "highpass", f: 3000 }); // breath in, then a beat of quiet
      S.kick({ at: T.flash, f1: 140, f2: 30, d: 1.5, vol: 0.8, drive: 2.5 }); S.noise({ at: T.flash, d: 1.8, vol: 0.42, type: "lowpass", f: 3000, f2: 100 });
      S.bell({ at: T.flash, f: 65.41, vol: 0.35, d: 3, ratios: [1, 1.5, 2, 3] });
      for (let i = 0; i < 16; i++) S.bell({ at: T.flash + 0.1 + i * 0.035 + rand(0, 0.02), f: [2093, 2349.32, 2637.02, 3135.96, 3520, 4186.01][i % 6], vol: 0.035, d: 0.35 }); // shards click into place, on C major pentatonic notes
      S.fanfare(T.hit, true); S.kick({ at: T.hit, f1: 120, f2: 40, d: 0.8, vol: 0.6 });
      S.noise({ at: T.hit, d: 0.6, vol: 0.2, type: "highpass", f: 5000 }); S.bell({ at: T.hit, f: 2637.02, vol: 0.1, d: 1.2 }); // a crystal ping as it forms
      S.pad({ at: T.hit + 0.7, notes: [261.63, 329.63, 392, 523.25], type: "triangle", a: 0.3, hold: 2.5, d: 3, vol: 0.05, lp: 2500 });
      this.fireworks(env).forEach((p, i) => { const f = T.fireworks[i], pan = clamp((p.x / env.W) * 2 - 1, -1, 1);
        S.tone({ at: f - 0.55, f: 523.25, f2: 2093, glide: 0.5, d: 0.5, vol: 0.05, pan }); S.kick({ at: f, f1: 200, f2: 55, d: 0.35, vol: 0.45, pan });
        S.noise({ at: f, d: 0.7, vol: 0.3, type: "lowpass", f: 3500, f2: 300, pan }); S.crackle({ at: f + 0.3, d: 0.9, n: 18, vol: 0.06, pan }); });
      S.pad({ at: 19, notes: [523.25, 659.25, 783.99], type: "sine", a: 0.6, hold: 1.2, d: 2, vol: 0.04, lp: 5000 });
    } };

  // ---------- Sound: made here with Web Audio (no files) ----------
  // Sfx(ac, a0, from): a0 is the audio-clock time of scene time 0; events before scene time `from` are skipped (when the
  // sound starts late). Everything goes through one gain and a soft compressor, so the layers stay one even mix.
  const noiseBufs = new WeakMap(), SFX_GAIN = 0.42; // set so the loudest moments sit a little above the old fanfare
  function noiseBuf(ac) { let b = noiseBufs.get(ac); if (!b) { b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noiseBufs.set(ac, b); } return b; }
  function shaper(k) { const c = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; }
  function Sfx(ac, a0, from = 0, key = 0) { // key: the scene's root note in Hz; drum hits are tuned to it
    const tune = f => { if (!key) return f; let best = f, err = Infinity; for (const r of [1, 1.5]) { const n = Math.round(Math.log2(f / (key * r))), g = key * r * 2 ** n, e = Math.abs(Math.log2(f / g)); if (e < err) { err = e; best = g; } } return best; }; // nearest root or fifth
    const master = ac.createGain(), comp = ac.createDynamicsCompressor();
    master.gain.value = SFX_GAIN; comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ac.destination);
    const T = s => a0 + s, skip = s => s < from - 0.01;
    const sampled = (fn, t1, t2, rate = 120) => { const n = Math.max(2, Math.ceil((t2 - t1) * rate)), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(t1 + (i / (n - 1)) * (t2 - t1)); return a; };
    function voice(pan, at, end) { // a gain node for one sound, panned (a number, or a function of scene time)
      const g = ac.createGain(); g.gain.value = 0; let node = g;
      if (pan != null && ac.createStereoPanner) { const p = ac.createStereoPanner(); if (typeof pan === "function") p.pan.setValueCurveAtTime(sampled(pan, at, end), T(at), end - at); else p.pan.value = pan; g.connect(p); node = p; }
      node.connect(master); return g;
    }
    function env(g, at, a, peak, hold, d) { const t = T(at); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d); }
    function curveGain(src, fn, at, len) { if (!fn) return src; const m = ac.createGain(); m.gain.value = 0; m.gain.setValueCurveAtTime(sampled(fn, at, at + len), T(at), len); src.connect(m); return m; }
    function tone({ at, f, f2, glide, curve, type = "sine", a = 0.005, hold = 0, d = 0.3, vol = 0.3, pan, lp, gCurve }) {
      if (skip(at)) return; const len = a + hold + d, o = ac.createOscillator(); o.type = type;
      if (curve) o.frequency.setValueCurveAtTime(sampled(curve, at, at + len), T(at), len);
      else { o.frequency.setValueAtTime(f, T(at)); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T(at) + (glide ?? len)); }
      let src = o; if (lp) { const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl); src = fl; }
      const g = voice(pan, at, at + len); curveGain(src, gCurve, at, len).connect(g); env(g, at, a, vol, hold, d);
      o.start(T(at)); o.stop(T(at) + len + 0.05);
    }
    function noise({ at, d = 0.3, a = 0.005, hold = 0, vol = 0.3, type = "bandpass", f = 1000, f2, q = 1, pan, fCurve, gCurve }) {
      if (skip(at)) return; const len = a + hold + d, s = ac.createBufferSource(); s.buffer = noiseBuf(ac); s.loop = true;
      const fl = ac.createBiquadFilter(); fl.type = type; fl.Q.value = q;
      if (fCurve) fl.frequency.setValueCurveAtTime(sampled(fCurve, at, at + len), T(at), len);
      else { fl.frequency.setValueAtTime(f, T(at)); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, T(at) + len); }
      s.connect(fl); const g = voice(pan, at, at + len); curveGain(fl, gCurve, at, len).connect(g); env(g, at, a, vol, hold, d);
      s.start(T(at), Math.random() * 1.5); s.stop(T(at) + len + 0.05);
    }
    // A tuned bell: partials on the harmonic series, so it stays in key. metal adds the clang of struck metal (partials that
    // don't line up), only 50 ms long so it is heard as an attack, never as an out-of-tune note.
    const bell = ({ at, f, vol = 0.2, d = 1.2, pan, ratios = [1, 2], metal = 0 }) => {
      ratios.forEach((r, i) => tone({ at, f: f * r, vol: vol / (1 + i * 0.8), a: 0.002, d: d / (1 + i * 0.7), pan }));
      if (metal) [2.76, 5.4, 8.93].forEach((r, i) => tone({ at, f: f * r, vol: (vol * metal) / (1.5 + i), a: 0.001, d: 0.05, pan }));
    };
    function kick({ at, f1 = 140, f2 = 38, d = 0.6, vol = 0.8, drive = 0, pan }) { // a pitched thump, optionally driven hard
      if (skip(at)) return; const o = ac.createOscillator(); o.frequency.setValueAtTime(tune(f1), T(at)); o.frequency.exponentialRampToValueAtTime(tune(f2), T(at) + d * 0.5);
      let src = o; if (drive) { const w = ac.createWaveShaper(); w.curve = shaper(drive); o.connect(w); src = w; }
      const g = voice(pan, at, at + d); src.connect(g); env(g, at, 0.003, vol, 0, d); o.start(T(at)); o.stop(T(at) + d + 0.05);
      noise({ at, a: 0.001, d: 0.03, vol: vol * 0.3, type: "bandpass", f: 1800, q: 0.8, pan }); // the click of the hit: phone speakers can't play the deep part
    }
    function pad({ at, notes, a = 0.5, hold = 1, d = 1, vol = 0.12, type = "sawtooth", lp = 1200, lp2, pan, detune = 8 }) { // held notes through a filter that can open
      if (skip(at)) return; const len = a + hold + d, fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.Q.value = 0.7; fl.frequency.setValueAtTime(lp, T(at)); if (lp2) fl.frequency.exponentialRampToValueAtTime(lp2, T(at) + a + hold);
      const g = voice(pan, at, at + len); fl.connect(g); env(g, at, a, vol, hold, d);
      for (const f of notes) for (const dt of [-detune, detune]) { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = dt; o.connect(fl); o.start(T(at)); o.stop(T(at) + len + 0.05); }
    }
    const crackle = ({ at, d, n, vol, pan }) => { for (let i = 0; i < n; i++) noise({ at: at + Math.random() * d, a: 0.001, d: rand(0.008, 0.03), vol: vol * rand(0.4, 1.2), type: "highpass", f: rand(1500, 5000), pan }); };
    function fanfare(at, big = false) { // the old day-finished fanfare, kept for the diamond reveal: a rising run, then a held chord
      const C = [523.25, 659.25, 783.99, 1046.5], run = big ? [261.63, 329.63, 392, ...C, 1318.51, 1567.98] : C, step = big ? 0.07 : 0.09, k = big ? 0.6 : 0.72;
      run.forEach((f, i) => tone({ at: at + i * step, f, type: "triangle", a: 0.01, d: 0.3, vol: 0.9 * k }));
      const c = at + run.length * step + 0.06; (big ? [261.63, 392, ...C] : C).forEach(f => tone({ at: c, f, type: "triangle", a: 0.01, d: big ? 2.2 : 1.2, vol: (big ? 0.38 : 0.45) * k }));
      [1567.98, 2093, ...(big ? [2637.02, 3135.96] : [])].forEach((f, i) => tone({ at: c + 0.08 + i * 0.08, f, a: 0.01, d: 0.5, vol: 0.25 * k }));
    }
    function stop() { try { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(0, ac.currentTime, 0.04); } catch {} setTimeout(() => { try { master.disconnect(); } catch {} }, 400); }
    return { tone, noise, bell, kick, pad, crackle, fanfare, stop };
  }

  // ---------- Running a scene ----------
  // Time comes from the audio clock while sound plays (so a sound and its picture can't drift apart), else from frames.
  let current = null;
  function show({ streak, kind, spirit = 0, firstTry, total, reduce, onClose, audio = null, clock = null }) {
    close(true);
    const milestone = kind === "milestone", scene = milestone ? MILESTONE : SCENES[spirit], sp = milestone ? DIAMOND : SPIRITS[spirit];
    const el = document.createElement("div");
    el.className = "cheer" + (milestone ? " milestone" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", `${streak} day streak`); el.style.setProperty("--sp", sp.c);
    el.innerHTML = `<canvas aria-hidden="true"></canvas>
      <p class="sr-only">${streak} day streak${milestone ? ", a milestone" : ""}.</p>
      <div class="cheer-text">
        <p class="cheer-label">${milestone ? "day milestone" : "day streak"}</p>
        <p class="cheer-word"><span class="zh">${sp.word}</span> <span class="cheer-py">${sp.py}</span></p>
        <p class="cheer-sub">${milestone ? "7 spirits united · " : sp.en + " · "}${firstTry} of ${total} right first try</p>
      </div>
      <button class="cheer-go" data-act="cheer-close" disabled>Continue</button>`;
    document.body.append(el);
    const cv = el.querySelector("canvas"), ctx = cv.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2);
    const env = { ctx, P: Particles(), shake: 0, flash: 0, done: {}, cracks: [], bolts: [], t: 0, dt: 0 };
    const layout = () => {
      env.W = innerWidth; env.H = innerHeight; cv.width = env.W * dpr; cv.height = env.H * dpr;
      env.cx = env.W / 2; env.ny = env.H * 0.34; env.R = Math.min(env.W * 0.12, env.H * 0.065); env.gx = env.W / 2; env.gy = env.H * 0.64 - env.R * 0.2;
      const digits = String(streak).length, size = Math.min(env.H * 0.2, (env.W * 0.7) / (0.62 * digits), 190);
      env.num = numberSprite(streak, size, sp, dpr, milestone ? "prism" : spirit === 2 ? "metal" : "plain");
    };
    layout();
    let sfx = null, a0 = 0;
    const startSound = () => { // schedule the scene's sounds once the audio clock runs (reduced motion: only from the big moment)
      if (!audio || sfx || audio.state !== "running" || !scene.sound) return;
      const from = reduce ? scene.hit : env.t; a0 = audio.currentTime + 0.05 - from; sfx = Sfx(audio, a0, from, scene.key); scene.sound(sfx, scene.T, env);
    };
    const audioTime = now => { // scene time as heard: what is coming out of the speaker now
      if (!sfx || audio.state !== "running") return null;
      const ts = audio.getOutputTimestamp?.();
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (now - ts.performanceTime) / 1000 - a0;
      return audio.currentTime - (audio.outputLatency || audio.baseLatency || 0) - a0;
    };
    audio?.addEventListener?.("statechange", startSound);
    startSound();
    let last = performance.now(), raf = 0, finished = false, moved = last, deaf = false; // deaf: the audio clock died (app left mid-scene), go on without it
    const finish = () => { if (finished) return; finished = true; el.classList.add("ended"); const b = el.querySelector(".cheer-go"); b.disabled = false; b.focus({ preventScroll: true }); };
    const frame = now => {
      let dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (!reduce) {
        startSound();
        const before = env.t, ta = clock ? clock() : deaf ? null : audioTime(now);
        if (clock) env.t = ta; else if (ta != null) env.t = Math.max(env.t, Math.min(ta, env.t + 0.1)); else env.t += dt;
        dt = Math.min(0.05, Math.max(0, env.t - before)); // particles move with scene time
        if (dt > 0) moved = now; else if (!clock && now - moved > 1000) deaf = true;
        if (dt === 0 && before > 0) { raf = requestAnimationFrame(frame); return; } // the clock hasn't moved: keep the picture
      }
      env.dt = dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      env.shake *= Math.pow(0.02, dt); env.flash *= Math.pow(0.01, dt);
      const sx = rand(-1, 1) * env.shake, sy = rand(-1, 1) * env.shake;
      ctx.save(); ctx.translate(sx, sy);
      scene.draw(env, reduce ? scene.dur : env.t, dt);
      env.P.step(dt); env.P.draw(ctx);
      ctx.restore();
      flash(env, env.flash);
      if (!reduce && env.t > (scene.words ?? scene.dur * 0.62)) el.classList.add("words");
      if (reduce || env.t >= scene.dur) finish();
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    if (reduce) { // one still frame of the finished scene: no movement, no particles
      env.t = scene.dur; el.classList.add("words", "still"); frame(performance.now()); env.P.list.length = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); env.flash = 0; env.shake = 0; scene.draw(env, scene.dur, 0); finish();
    } else raf = requestAnimationFrame(frame);
    const onResize = () => layout();
    addEventListener("resize", onResize);
    el.addEventListener("click", e => { if (finished && !e.target.closest(".cheer-go")) close(); }); // after the end, a tap anywhere continues
    requestAnimationFrame(() => el.classList.add("on"));
    current = { el, stop: () => { cancelAnimationFrame(raf); removeEventListener("resize", onResize); audio?.removeEventListener?.("statechange", startSound); sfx?.stop(); }, onClose };
    return { hit: scene.hit, dur: scene.dur };
  }
  function close(now = false) {
    if (!current) return; const { el, stop, onClose } = current; current = null; stop();
    if (now) el.remove(); else { el.classList.remove("on"); el.classList.add("off"); setTimeout(() => el.remove(), 280); }
    onClose?.();
  }
  const isOpen = () => !!current;

  return { show, close, isOpen, SPIRITS, DIAMOND, SCENES, MILESTONE, Sfx };
})();
