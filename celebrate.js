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
  // lid 0..1 (top lifts off), ghost (outline only), diamond.
  function gourdPath(ctx, x, y, R, top = true, bottom = true) {
    ctx.beginPath();
    if (bottom) { ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, TAU); ctx.moveTo(x + R * 0.44, y - R * 0.92); ctx.ellipse(x, y - R * 0.92, R * 0.44, R * 0.32, 0, 0, TAU); }
    if (top) { ctx.moveTo(x + R * 0.62, y - R * 1.32); ctx.arc(x, y - R * 1.32, R * 0.62, 0, TAU); }
  }
  function gourd(env, x, y, R, sp, o = {}) {
    const { ctx } = env, a = o.alpha ?? 1; if (a <= 0.01 || R <= 0.5) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(o.scaleX ?? 1, o.scaleY ?? 1); ctx.translate(-x, -y);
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
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); ctx.scale(k, k);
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

  // ---------- Daily scenes: [duration, the moment the fanfare should land, draw] ----------
  const SCENES = [
    // 1 Strength: gathers red energy, grows into a giant, slams the ground: the number lands with the shockwave.
    { dur: 6.4, hit: 3.25, draw(env, t, dt) {
      const sp = SPIRITS[0], { W, H, cx, ny, gx, gy, R } = env;
      background(env, "#B3170C", "#2A0402", 0.5 + 0.5 * seg(t, 0, 3));
      if (t < 1.4 && Math.random() < 0.9) gather(env, gx, gy - R * 0.5, Math.random() < 0.5 ? sp.c : sp.hi, 3, 700);
      const appear = E.back(seg(t, 0.8, 1.4)), grow = E.inOut(seg(t, 1.5, 3.0)) * (1 - E.out(seg(t, 3.6, 4.6)));
      const big = 1 + grow * 1.9, slam = seg(t, 3.0, 3.25), squash = t > 3.0 && t < 3.6 ? Math.sin(seg(t, 3.0, 3.6) * Math.PI) : 0;
      env.shake = Math.max(env.shake, grow * 5 * (t < 3 ? 1 : 0));
      once(env, "hit", t, 3.25, () => { env.shake = 24; env.flash = 0.8; burst(env, cx, ny, [sp.hi, "#FFFFFF", "#FFD166"], 90, 900); burst(env, cx, ny + env.num.h * 0.3, ["#8A2A12", "#C4471F"], 30, 500, "shard", 900); });
      glow(env.ctx, gx, gy, R * 5 * big, sp.c, 0.5);
      gourd(env, gx, gy + R - R * big + slam * R * 0.3, R * big * appear, sp, { scaleY: 1 - squash * 0.18, scaleX: 1 + squash * 0.12, aura: 0.4 });
      for (const [d, w] of [[0, 18], [0.12, 10], [0.25, 6]]) shockwave(env, cx, ny, seg(t, 3.25 + d, 4.4 + d), sp.hi, Math.max(W, H) * 0.9, w);
      if (t >= 3.25) { const f = E.back(seg(t, 3.25, 3.6)); drawNumber(env, cx, ny, { scale: 2.4 - 1.4 * f, alpha: seg(t, 3.25, 3.35) }); }
      if (t > 3.6 && Math.random() < 0.5) env.P.add({ x: cx + rand(-1, 1) * env.num.w * 0.5, y: ny + env.num.h * 0.3, vy: rand(-90, -40), vx: rand(-15, 15), life: rand(1, 2), size: rand(1.5, 3), c: Math.random() < 0.5 ? sp.hi : "#FFD166" });
    } },
    // 2 Far sight: eyes light up, sound rings pulse out, a scan line sweeps down and reveals the number.
    { dur: 6.2, hit: 3.7, draw(env, t) {
      const sp = SPIRITS[1], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#D2600B", "#2B1302", 0.6 + 0.4 * seg(t, 0, 1.5));
      ctx.save(); ctx.globalCompositeOperation = "lighter"; // slow rays
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + t * 0.15; ctx.fillStyle = hexA(sp.hi, 0.05 * seg(t, 0, 1)); ctx.beginPath(); ctx.moveTo(cx, ny); ctx.arc(cx, ny, Math.max(W, H), a, a + 0.12); ctx.fill(); }
      ctx.restore();
      const appear = E.back(seg(t, 0.5, 1.1)), eye = seg(t, 1.2, 2.0), ey = gy - R * 0.18;
      for (let k = 0; k < 9; k++) { const born = 1.9 + k * 0.42; shockwave(env, gx, ey, seg(t, born, born + 1.8), sp.hi, Math.max(W, H) * 0.75, 5); }
      if (t > 2.1 && t < 3.9) { ctx.save(); ctx.globalCompositeOperation = "lighter"; const sy = ny - env.num.h * 0.5 + env.num.h * seg(t, 2.4, 3.6);
        for (const s of [-1, 1]) { const g = ctx.createLinearGradient(gx, ey, cx, sy); g.addColorStop(0, hexA("#FFE9A8", 0.7)); g.addColorStop(1, hexA(sp.hi, 0.05)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(gx + s * R * 0.3, ey); ctx.lineTo(cx - env.num.w * 0.55, sy); ctx.lineTo(cx + env.num.w * 0.55, sy); ctx.closePath(); ctx.fill(); }
        ctx.restore(); }
      const box = { w: env.num.w * 0.62, h: env.num.h * 0.42 }, close = E.out(seg(t, 2.0, 2.6)) * (1 - seg(t, 3.9, 4.4)); // targeting brackets
      if (close > 0) { ctx.save(); ctx.strokeStyle = hexA("#FFE9A8", close); ctx.lineWidth = 3; const bw = box.w * (1.6 - 0.6 * close), bh = box.h * (1.6 - 0.6 * close), L = 22;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(cx + sx * bw, ny + sy * bh - sy * -L); ctx.lineTo(cx + sx * bw, ny + sy * bh); ctx.lineTo(cx + sx * bw - sx * L, ny + sy * bh); ctx.stroke(); }
        ctx.restore(); }
      if (t > 2.4) { const scanY = ny - env.num.h * 0.5 + env.num.h * seg(t, 2.4, 3.6); drawNumber(env, cx, ny, { clipY: t < 3.6 ? scanY : null });
        if (t < 3.7) { ctx.save(); ctx.globalCompositeOperation = "lighter"; const g = ctx.createLinearGradient(0, scanY - 10, 0, scanY + 10); g.addColorStop(0, hexA(sp.hi, 0)); g.addColorStop(0.5, "rgba(255,255,255,.95)"); g.addColorStop(1, hexA(sp.hi, 0)); ctx.fillStyle = g; ctx.fillRect(0, scanY - 10, W, 20); ctx.restore(); } }
      once(env, "hit", t, 3.6, () => { env.flash = 0.35; burst(env, cx, ny, [sp.hi, "#FFFFFF"], 50, 500); });
      if (t > 3.6) glow(ctx, cx, ny, env.num.w * (0.9 + 0.08 * Math.sin(t * 4)), sp.c, 0.35);
      gourd(env, gx, gy, R * appear, sp, { eye, aura: 0.35 });
    } },
    // 3 Iron body: armour forms, blows bounce off, the screen cracks around it, the number breaks through.
    { dur: 6.6, hit: 3.9, draw(env, t) {
      const sp = SPIRITS[2], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#C08A06", "#241900", 0.5 + 0.5 * seg(t, 0, 2));
      if (t < 1.3 && Math.random() < 0.9) gather(env, gx, gy - R * 0.5, Math.random() < 0.5 ? "#FFE27A" : "#FFFFFF", 3, 650);
      const appear = E.back(seg(t, 0.7, 1.3)), metal = E.inOut(seg(t, 1.4, 2.4));
      for (const [i, at] of [[0, 2.5], [1, 3.0], [2, 3.45]]) {
        const side = i % 2 ? 1 : -1, from = { x: gx + side * W * 0.7, y: gy - R * (2 + i) }, f = seg(t, at - 0.35, at);
        if (f > 0 && f < 1) { const x = from.x + (gx + side * R * 0.9 - from.x) * E.in(f), y = from.y + (gy - R * 0.4 - from.y) * E.in(f); ctx.fillStyle = "#3A3A3A"; ctx.beginPath(); ctx.arc(x, y, R * 0.22, 0, TAU); ctx.fill(); glow(ctx, x, y, R * 0.6, "#FFFFFF", 0.3); }
        once(env, "imp" + i, t, at, () => { env.shake = 14; env.flash = 0.25; burst(env, gx + side * R * 0.9, gy - R * 0.4, ["#FFF6CC", "#FFD54A", "#FFFFFF"], 40, 700); env.cracks.push(crackFrom(gx + side * R * 0.9, gy - R * 0.4, Math.max(W, H) * 0.55, side < 0 ? Math.PI : 0)); });
      }
      once(env, "hit", t, 3.9, () => { env.shake = 22; env.flash = 0.6; env.cracks.push(crackFrom(cx, ny, Math.max(W, H) * 0.7)); burst(env, cx, ny, ["#FFF6CC", "#C9A227", "#FFFFFF"], 40, 800, "shard", 600); burst(env, cx, ny, ["#FFE27A", "#FFFFFF"], 60, 900); });
      drawCracks(env, t);
      if (t > 3.9) { const f = E.back(seg(t, 3.9, 4.35)); drawNumber(env, cx, ny, { scale: 0.3 + 0.7 * f, alpha: seg(t, 3.9, 4.0) }); numberSheen(env, cx, ny, t); }
      gourd(env, gx, gy, R * appear, sp, { metal, aura: 0.3 });
    } },
    // 4 Blazing fire: green flames swirl, lightning cracks the air, the number catches fire, then a burst.
    { dur: 6.4, hit: 4.4, draw(env, t) {
      const sp = SPIRITS[3], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#13803A", "#021307", 0.5 + 0.5 * seg(t, 0, 1.5));
      const appear = E.back(seg(t, 0.5, 1.1));
      const fire = (x, y, spread, n, up = 160) => { for (let i = 0; i < n; i++) env.P.add({ x: x + rand(-1, 1) * spread, y, vx: rand(-20, 20), vy: -rand(up * 0.6, up * 1.3), life: rand(0.5, 1.1), size: rand(5, 12), grow: -0.7, shape: "soft", c: Math.random() < 0.3 ? "#E8FFB0" : Math.random() < 0.5 ? sp.hi : sp.c }); };
      if (t > 1.0 && t < 4.4) { const a = t * 5; fire(gx + Math.cos(a) * R * 1.5, gy + R * 0.6 + Math.sin(a) * R * 0.3, 8, 3); fire(gx + Math.cos(a + Math.PI) * R * 1.5, gy + R * 0.6 - Math.sin(a) * R * 0.3, 8, 3); }
      if (t > 2.4) fire(cx, ny + env.num.h * 0.28, env.num.w * 0.32, t < 4.4 ? 6 : 2, t < 4.4 ? 260 : 120);
      if (t > 1.8 && t < 4.4 && (env.boltT = (env.boltT || 0) - env.dt) < 0) { env.boltT = rand(0.12, 0.3); env.bolts.push({ at: t, pts: Math.random() < 0.5 ? [gx, gy - R * 1.5, cx + rand(-1, 1) * env.num.w * 0.4, ny] : [rand(0, W), rand(0, H * 0.3), Math.random() < 0.5 ? gx : cx, Math.random() < 0.5 ? gy - R : ny] }); }
      for (const b of env.bolts) if (t - b.at < 0.12) bolt(ctx, ...b.pts, sp.hi, 2.5);
      once(env, "hit", t, 4.4, () => { env.shake = 20; env.flash = 0.7; burst(env, cx, ny, [sp.hi, "#E8FFB0", "#FFFFFF"], 120, 1000); });
      shockwave(env, cx, ny, seg(t, 4.4, 5.5), "#E8FFB0", Math.max(W, H) * 0.9, 16);
      if (t > 2.4) { const f = E.back(seg(t, 2.4, 2.9)); drawNumber(env, cx, ny, { scale: 0.6 + 0.4 * f + (t > 4.4 ? 0.12 * (1 - E.out(seg(t, 4.4, 5))) : 0), alpha: seg(t, 2.4, 2.6) }); glow(ctx, cx, ny, env.num.w, sp.c, 0.3); }
      gourd(env, gx, gy, R * appear, sp, { aura: 0.4 });
    } },
    // 5 Whirlpool: water gathers into a vortex around the number, lightning runs through it, it collapses into the number.
    { dur: 6.4, hit: 4.3, draw(env, t) {
      const sp = SPIRITS[4], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#0A7F94", "#011A20", 0.5 + 0.5 * seg(t, 0, 1.5));
      if (t < 1.2 && Math.random() < 0.9) gather(env, cx, ny, Math.random() < 0.5 ? sp.hi : "#FFFFFF", 3, 400);
      const appear = E.back(seg(t, 0.5, 1.1)), spin = seg(t, 1.2, 1.8) * (1 - seg(t, 4.0, 4.3)), radius = env.num.w * (1.05 - 0.25 * seg(t, 1.2, 4.0)) * (1 - E.in(seg(t, 4.0, 4.3)));
      if (spin > 0) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
        for (let i = 0; i < 7; i++) { const r = radius * (0.45 + i * 0.09), a0 = t * (3.4 - i * 0.25) + i * 0.9; ctx.strokeStyle = hexA(i % 2 ? sp.hi : "#FFFFFF", 0.5 * spin); ctx.lineWidth = 3 + (i % 3) * 2; ctx.beginPath(); ctx.ellipse(cx, ny, r, r * 0.62, 0, a0, a0 + 1.6 + i * 0.12); ctx.stroke(); }
        ctx.restore();
        for (let i = 0; i < 4; i++) { const a = rand(0, TAU), r = radius * rand(0.5, 1); env.P.add({ x: cx + Math.cos(a) * r, y: ny + Math.sin(a) * r * 0.62, vx: -Math.sin(a) * 260, vy: Math.cos(a) * 160, to: { x: cx, y: ny, k: 160, r: 4 }, life: rand(0.6, 1), size: rand(1.5, 3), c: Math.random() < 0.5 ? sp.hi : "#FFFFFF" }); } }
      if (t > 2.2 && t < 4.0 && Math.random() < 0.18) { const a = rand(0, TAU), b = a + rand(0.6, 1.4), r = radius * 0.8; env.bolts.push({ at: t, pts: [cx + Math.cos(a) * r, ny + Math.sin(a) * r * 0.62, cx + Math.cos(b) * r, ny + Math.sin(b) * r * 0.62] }); }
      for (const b of env.bolts) if (t - b.at < 0.1) bolt(ctx, ...b.pts, "#E6FDFF", 2, 0.25);
      if (t > 1.3 && t < 4.3) drawNumber(env, cx, ny, { alpha: 0.25 + 0.1 * Math.sin(t * 9), scale: 0.85 + 0.03 * Math.sin(t * 6), rot: Math.sin(t * 3) * 0.04 });
      once(env, "hit", t, 4.3, () => { env.shake = 16; env.flash = 0.5; for (let i = 0; i < 70; i++) { const a = rand(0, TAU), v = rand(200, 650); env.P.add({ x: cx, y: ny, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, ay: 1100, drag: 0.99, life: rand(0.8, 1.6), size: rand(2, 5), c: Math.random() < 0.5 ? sp.hi : "#FFFFFF" }); } });
      shockwave(env, cx, ny, seg(t, 4.3, 5.3), sp.hi, Math.max(W, H) * 0.8, 12);
      if (t > 4.3) { drawNumber(env, cx, ny, { scale: 0.5 + 0.5 * E.back(seg(t, 4.3, 4.75)) }); glow(ctx, cx, ny, env.num.w * (0.9 + 0.06 * Math.sin(t * 4)), sp.c, 0.35); }
      gourd(env, gx, gy, R * appear, sp, { aura: 0.35 });
    } },
    // 6 Invisible: mist, the spirit fades to a shimmer, passes straight through the number (it ripples), then bursts back.
    { dur: 6.6, hit: 4.4, draw(env, t) {
      const sp = SPIRITS[5], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#1C46B8", "#030A21", 0.6 + 0.4 * seg(t, 0, 1.5));
      if (Math.random() < 0.25) env.P.add({ x: rand(-50, W + 50), y: rand(H * 0.1, H * 0.95), vx: rand(-20, 20), vy: rand(-10, 10), life: rand(2.5, 4), size: rand(60, 140), shape: "soft", c: Math.random() < 0.5 ? "#4C7DFF" : "#9DB8FF", a: 0.35, fadeIn: 1 });
      const vis = seg(t, 0.5, 1.4) * (1 - seg(t, 1.6, 2.4)) + seg(t, 4.3, 4.45);
      const path = seg(t, 2.4, 4.3), px = t < 2.4 ? gx : t < 4.3 ? -R * 2 + (W + R * 4) * E.inOut(path) : gx, py = t < 2.4 || t >= 4.3 ? gy : ny + R * 0.9 + Math.sin(path * TAU) * 10;
      if (t > 0.5 && t < 1.4 && Math.random() < 0.7) burst(env, gx + rand(-R, R), gy - rand(0, R * 2), ["#BFD2FF", "#FFFFFF"], 2, 60);
      const nAlpha = seg(t, 0.9, 1.6) * (t < 4.3 ? 0.55 : 1);
      if (t < 4.3) drawNumber(env, cx, ny, { alpha: nAlpha, slices: t < 2.4 ? null : y => { const d = Math.abs(px - cx), near = clamp(1 - d / (env.num.w * 0.9)); return near * 22 * Math.sin(y * 0.09 + t * 14); } });
      else { drawNumber(env, cx, ny, { scale: 1 + 0.15 * (1 - E.out(seg(t, 4.3, 4.9))) }); glow(ctx, cx, ny, env.num.w * (0.9 + 0.06 * Math.sin(t * 3)), sp.c, 0.35); }
      once(env, "hit", t, 4.3, () => { env.shake = 16; env.flash = 0.6; burst(env, gx, gy - R * 0.6, [sp.hi, "#FFFFFF", "#6E96FF"], 110, 900); });
      shockwave(env, gx, gy - R * 0.6, seg(t, 4.3, 5.4), "#BFD2FF", Math.max(W, H) * 0.9, 14);
      if (t > 1.6 && t < 4.3) { glow(ctx, px, py - R * 0.5, R * 2.6, sp.hi, 0.3); gourd(env, px, py, R, sp, { ghost: true, alpha: 1 }); if (Math.random() < 0.6) env.P.add({ x: px + rand(-R, R), y: py - rand(0, R * 2), vx: rand(-30, 30), vy: rand(-30, 10), life: 0.6, size: rand(1, 2.5), c: "#DCE6FF" }); }
      gourd(env, t < 4.3 ? gx : gx, gy, R * (t < 1.6 ? E.out(seg(t, 0.5, 1.2)) : 1), sp, { alpha: vis, aura: 0.35 * vis });
    } },
    // 7 Magic gourd: the lid opens, everything (the number too) is pulled in, then blasted back out.
    { dur: 6.8, hit: 4.5, draw(env, t) {
      const sp = SPIRITS[6], { ctx, W, H, cx, ny, gx, gy, R } = env;
      background(env, "#6B17B8", "#12021F", 0.6 + 0.4 * seg(t, 0, 1.5));
      if (Math.random() < 0.6) env.P.add({ x: rand(0, W), y: rand(0, H), life: rand(0.6, 1.4), size: rand(1, 2.5), c: Math.random() < 0.5 ? sp.hi : "#FFFFFF", fadeIn: 1 });
      const appear = E.back(seg(t, 0.5, 1.1)), lid = E.back(seg(t, 1.5, 2.0)) * (1 - E.inOut(seg(t, 4.9, 5.3))), mouth = { x: gx, y: gy - R * 1.05 };
      const pull = seg(t, 2.1, 3.9);
      if (pull > 0 && pull < 1) for (let i = 0; i < 6; i++) { const a = rand(0, TAU), r = Math.max(W, H) * rand(0.3, 0.6); env.P.add({ x: mouth.x + Math.cos(a) * r, y: mouth.y + Math.sin(a) * r, to: { x: mouth.x, y: mouth.y, k: 1400, r: 12 }, swirl: 900, drag: 0.9, life: 1.5, size: rand(1.5, 3.5), c: Math.random() < 0.5 ? sp.hi : "#FFFFFF" }); }
      if (t > 2.1 && t < 4.5) { ctx.save(); ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) { const r = R * (0.6 + i * 0.5) * (1 + 0.15 * Math.sin(t * 8 + i)); ctx.strokeStyle = hexA(sp.hi, 0.45 - i * 0.08); ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(mouth.x, mouth.y, r, r * 0.4, 0, t * (5 + i), t * (5 + i) + 4); ctx.stroke(); } ctx.restore(); }
      if (t > 0.8 && t < 4.5) { // the number: shown, then sucked in on a spiral
        const f = E.in(seg(t, 2.6, 3.8)), a = f * TAU * 1.5, r = (1 - f) * Math.hypot(cx - mouth.x, ny - mouth.y);
        const ang = Math.atan2(ny - mouth.y, cx - mouth.x) + a;
        drawNumber(env, mouth.x + Math.cos(ang) * r, mouth.y + Math.sin(ang) * r, { alpha: seg(t, 0.8, 1.3), scale: 1 - f * 0.98, rot: a });
      }
      env.shake = Math.max(env.shake, t > 3.8 && t < 4.5 ? 4 : 0);
      once(env, "hit", t, 4.5, () => { env.shake = 22; env.flash = 0.7; burst(env, mouth.x, mouth.y, [sp.hi, "#FFFFFF", "#F0ABFC"], 140, 1100); });
      shockwave(env, mouth.x, mouth.y, seg(t, 4.5, 5.6), "#F0ABFC", Math.max(W, H) * 0.95, 16);
      if (t > 4.5) { const f = E.out(seg(t, 4.5, 5.0)); const x = mouth.x + (cx - mouth.x) * f, y = mouth.y + (ny - mouth.y) * f; drawNumber(env, x, y, { scale: 0.2 + 0.8 * E.back(seg(t, 4.5, 5.1)) }); if (f >= 1) glow(ctx, cx, ny, env.num.w * (0.9 + 0.06 * Math.sin(t * 4)), sp.c, 0.35); }
      gourd(env, gx, gy, R * appear, sp, { lid, aura: 0.35 + lid * 0.3, scaleX: 1 + (t > 3.8 && t < 4.5 ? Math.sin(t * 60) * 0.02 : 0) });
    } },
  ];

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
  function numberSheen(env, x, y, t) {
    const { ctx } = env, s = env.num, f = ((t - 3.9) % 1.8) / 0.8; if (f > 1 || f < 0) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.beginPath(); ctx.rect(x - s.w * 0.32, y - s.h * 0.3, s.w * 0.64, s.h * 0.6); ctx.clip();
    const sx = x - s.w * 0.6 + f * s.w * 1.2, g = ctx.createLinearGradient(sx - 30, 0, sx + 30, 0);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.translate(sx, y); ctx.transform(1, 0, -0.4, 1, 0, 0); ctx.fillRect(-30, -s.h, 60, s.h * 2); ctx.restore();
  }

  // ---------- Milestone: the seven spirits merge into the diamond gourd ----------
  const MILESTONE = { dur: 11, hit: 6.0, draw(env, t) {
    const { ctx, W, H, cx, ny, gx, gy, R } = env, my = H * 0.42, ring = Math.min(W, H) * 0.34;
    ctx.fillStyle = "#07050F"; ctx.fillRect(-40, -40, W + 80, H + 80);
    const conv = E.in(seg(t, 2.2, 4.7)), spinA = t * 0.6 + conv * 6;
    SPIRITS.forEach((sp, i) => { const a = (i / 7) * TAU + spinA, r = Math.max(W, H) * 0.55; glow(ctx, cx + Math.cos(a) * r * 0.6, my + Math.sin(a) * r * 0.6, r * (0.8 - 0.4 * conv), sp.c, 0.45 * (t < 6 ? 1 : 0.6)); });
    if (t < 4.8) SPIRITS.forEach((sp, i) => {
      const show = E.back(seg(t, 0.2 + i * 0.25, 0.6 + i * 0.25)), a = (i / 7) * TAU - Math.PI / 2 + spinA, r = ring * (1 - conv);
      const x = cx + Math.cos(a) * r, y = my + Math.sin(a) * r * 0.9 + R * 0.45, s = R * 0.55 * (1 - conv * 0.6);
      if (t > 2.4 && Math.random() < 0.6) env.P.add({ x, y: y - s, vx: 0, vy: 0, life: 0.7, size: rand(2, 5), c: sp.hi });
      if (t > 2.6 && t < 4.6 && i === Math.floor(t * 14) % 7) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = hexA(sp.hi, 0.5); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(cx, my); ctx.stroke(); ctx.restore(); }
      gourd(env, x, y, s * show, sp, { aura: 0.5, eye: i === 1 ? 0.6 : 0, metal: i === 2 ? 0.7 : 0 });
    });
    const core = seg(t, 3.8, 6.0); // white core and colour spirals
    if (core > 0 && t < 6.6) { ctx.save(); ctx.globalCompositeOperation = "lighter";
      SPIRITS.forEach((sp, i) => { ctx.strokeStyle = hexA(sp.hi, 0.7 * core); ctx.lineWidth = 4 + core * 6; ctx.beginPath(); const r = ring * (0.25 + 0.35 * (1 - core)) + i * 6; const a0 = t * 7 + (i / 7) * TAU; ctx.arc(cx, my, r, a0, a0 + 1.4); ctx.stroke(); });
      ctx.restore(); glow(ctx, cx, my, ring * (0.2 + core * 1.3), "#FFFFFF", 0.95 * core); env.shake = Math.max(env.shake, core * 6); }
    once(env, "hit", t, 6.0, () => { env.shake = 28; env.flash = 1.4; const all = SPIRITS.map(s => s.hi).concat("#FFFFFF"); burst(env, cx, ny, all, 200, 1300); burst(env, gx, gy - R, all, 60, 700, "shard", 500); });
    if (t > 6.0) { // the diamond gourd and the number, with turning rays behind
      const f = seg(t, 6.0, 6.6), rise = Math.sin(t * 1.6) * 4;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + t * 0.25; ctx.fillStyle = `hsla(${(i * 26 + t * 40) % 360},100%,75%,${0.09 * f})`; ctx.beginPath(); ctx.moveTo(cx, ny); ctx.arc(cx, ny, Math.max(W, H), a, a + 0.11); ctx.fill(); } ctx.restore();
      SPIRITS.forEach((sp, i) => shockwave(env, cx, ny, seg(t, 6.0 + i * 0.06, 7.4 + i * 0.06), sp.hi, Math.max(W, H) * 0.95, 10));
      glow(ctx, gx, gy - R * 0.6, R * 4, "#BFE9FF", 0.5 * f);
      gourd(env, gx, gy + rise - R * 0.15, R * 1.25 * E.back(f), DIAMOND, { diamond: true, aura: 0.6 });
      drawNumber(env, cx, ny, { scale: 0.4 + 0.6 * E.back(seg(t, 6.0, 6.6)) + 0.03 * Math.sin(t * 3) });
      if (Math.random() < 0.7) env.P.add({ x: cx + rand(-1, 1) * W * 0.45, y: ny + rand(-1, 1) * H * 0.3, life: rand(0.5, 1.1), size: rand(1, 2.6), c: `hsl(${rand(0, 360)},100%,85%)`, fadeIn: 1 });
    }
  } };

  // ---------- Running a scene ----------
  let current = null;
  function show({ streak, kind, spirit = 0, firstTry, total, reduce, onClose }) {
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
    let last = performance.now(), raf = 0, finished = false;
    const finish = () => { if (finished) return; finished = true; el.classList.add("ended"); const b = el.querySelector(".cheer-go"); b.disabled = false; b.focus({ preventScroll: true }); };
    const frame = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!reduce) env.t += dt; env.dt = dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      env.shake *= Math.pow(0.02, dt); env.flash *= Math.pow(0.01, dt);
      const sx = rand(-1, 1) * env.shake, sy = rand(-1, 1) * env.shake;
      ctx.save(); ctx.translate(sx, sy);
      scene.draw(env, reduce ? scene.dur : env.t, dt);
      env.P.step(dt); env.P.draw(ctx);
      ctx.restore();
      flash(env, env.flash);
      if (!reduce && env.t > scene.dur * 0.62) el.classList.add("words");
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
    current = { el, stop: () => { cancelAnimationFrame(raf); removeEventListener("resize", onResize); }, onClose };
    return { hit: scene.hit, dur: scene.dur };
  }
  function close(now = false) {
    if (!current) return; const { el, stop, onClose } = current; current = null; stop();
    if (now) el.remove(); else { el.classList.remove("on"); el.classList.add("off"); setTimeout(() => el.remove(), 280); }
    onClose?.();
  }
  const isOpen = () => !!current;

  return { show, close, isOpen, SPIRITS, DIAMOND, SCENES, MILESTONE };
})();
