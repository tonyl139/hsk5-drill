/* HSK 5 Drill: app theme. The current streak picks a gourd brother; milestone days pick the diamond brother.
   One place for every colour: change a palette here and buttons, tabs, progress, highlights, the status bar colour,
   the streak emblem and the tab icon all follow. app.js calls Theme.apply(streak) on every render. */
(() => {
  // key, Chinese name, English colour; light = text/fill colours on light backgrounds, dark = on black.
  // accent: text and icons (contrast >= 3:1 on the page); fill: buttons and bars; ink: text on fill; g: emblem gradient (hi, body, deep).
  const THEMES = [
    { key: "red", zh: "大娃", en: "Red", hue: "#E8402C", g: ["#FF9A73", "#E8402C", "#8A1A0A"],
      light: { accent: "#D3311F", fill: "#E23B27", ink: "#FFFFFF" }, dark: { accent: "#FF6A55", fill: "#FF5A45", ink: "#2A0400" } },
    { key: "orange", zh: "二娃", en: "Orange", hue: "#F27A1A", g: ["#FFC27A", "#F27A1A", "#8F3A05"],
      light: { accent: "#C2560A", fill: "#E8680C", ink: "#FFFFFF" }, dark: { accent: "#FF9A45", fill: "#FF8A2E", ink: "#2A1200" } },
    { key: "yellow", zh: "三娃", en: "Yellow", hue: "#E7AE0B", g: ["#FFE68A", "#F2B90C", "#8F6400"],
      light: { accent: "#A07400", fill: "#F5BE0B", ink: "#3D2A00" }, dark: { accent: "#FFD43B", fill: "#FFC92E", ink: "#2E2000" } },
    { key: "green", zh: "四娃", en: "Green", hue: "#2FA84F", g: ["#8BF0A0", "#2FA84F", "#0B5422"],
      light: { accent: "#1F8540", fill: "#279645", ink: "#FFFFFF" }, dark: { accent: "#4ADE7A", fill: "#3DD06C", ink: "#032010" } },
    { key: "cyan", zh: "五娃", en: "Cyan", hue: "#14B8CC", g: ["#8AF2FF", "#14B8CC", "#05606C"],
      light: { accent: "#0A8395", fill: "#14B8CC", ink: "#032E35" }, dark: { accent: "#3FD8EA", fill: "#2CCDE0", ink: "#02272D" } },
    { key: "blue", zh: "六娃", en: "Blue", hue: "#2563EB", g: ["#93B8FF", "#2563EB", "#0B2A7A"],
      light: { accent: "#2563EB", fill: "#2563EB", ink: "#FFFFFF" }, dark: { accent: "#6E9BFF", fill: "#3D78FF", ink: "#FFFFFF" } },
    { key: "purple", zh: "七娃", en: "Purple", hue: "#9333EA", g: ["#D9A8FF", "#9333EA", "#45107A"],
      light: { accent: "#8B2BE2", fill: "#9333EA", ink: "#FFFFFF" }, dark: { accent: "#C084FC", fill: "#A855F7", ink: "#FFFFFF" } },
  ];
  const DIAMOND = { key: "diamond", zh: "金刚葫芦娃", short: "金刚娃", en: "Diamond", hue: "#6FB4E8", g: ["#FFFFFF", "#BFE9FF", "#4F7FA8"],
    light: { accent: "#2C6E9E", fill: "#86C3EE", ink: "#0C2740", grad: "linear-gradient(115deg, #9EDCFA 0%, #CBBBFF 48%, #A6F0E4 100%)" },
    dark: { accent: "#A8DEFF", fill: "#86CBEF", ink: "#061826", grad: "linear-gradient(115deg, #74C6EF 0%, #B5A3FF 50%, #86E8DC 100%)" } };
  const ALL = [...THEMES, DIAMOND];

  // Streak 0 shows the first brother: the one you are about to earn.
  function forStreak(n) {
    if (!(n >= 1)) return THEMES[0];
    const c = typeof Engine !== "undefined" ? Engine.celebration(n) : { kind: "daily", spirit: (n - 1) % 7 };
    return c.kind === "milestone" ? DIAMOND : THEMES[c.spirit];
  }

  // Colour helpers: mix two hex colours (p = share of a, 0-1) and add alpha.
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = a => "#" + a.map(v => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
  const mix = (a, b, p) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * p + y[i] * (1 - p))); };

  // The page tint: a whisper of the brother's colour in the background and grey fills, so the whole app feels his.
  const surfaces = t => ({
    light: { bg: mix(t.hue, "#F2F2F7", 0.06), fill: mix(t.hue, "#E9E9EE", 0.07), soft: mix(t.hue, "#FFFFFF", 0.12) },
    dark: { bg: mix(t.hue, "#000000", 0.07), fill: mix(t.hue, "#2C2C2E", 0.1), soft: mix(t.hue, "#1C1C1E", 0.2) },
  });

  function vars(t, mode) {
    const p = t[mode], s = surfaces(t)[mode];
    return `--bg:${s.bg};--fill:${s.fill};--accent:${p.accent};--accent-fill:${p.fill};--accent-ink:${p.ink};--accent-soft:${s.soft};` +
      `--accent-grad:${p.grad || p.fill};--g1:${t.g[0]};--g2:${t.g[1]};--g3:${t.g[2]};`;
  }
  // One stylesheet with every theme, light and dark, written once at load.
  const css = ALL.map(t => `:root[data-theme="${t.key}"]{${vars(t, "light")}}`).join("\n") +
    `\n@media (prefers-color-scheme: dark){\n${ALL.map(t => `:root[data-theme="${t.key}"]{${vars(t, "dark")}}`).join("\n")}\n}`;
  const style = document.createElement("style"); style.id = "theme-vars"; style.textContent = css; document.head.appendChild(style);

  // ---- Emblems (24 x 24) ----
  // The gourd outline: top bulb, waist, round lower bulb. Shared by the emblems and the Today tab icon.
  const BODY = "M13.55 10.6C16.3 11.2 18 13 18 15.6 18 18.9 15.3 21.4 12 21.4S6 18.9 6 15.6C6 13 7.7 11.2 10.45 10.6 9.3 9.9 8.6 8.9 8.6 7.7 8.6 5.8 10.1 4.3 12 4.3S15.4 5.8 15.4 7.7C15.4 8.9 14.7 9.9 13.55 10.6Z";
  const STEM = "M11.35 4.7 11.55 2.5Q12 2.1 12.5 2.5L12.65 4.7Z";
  const LEAF = "M12.3 3.3C13.7 1.5 16.4 1.2 18.3 2.3 17 4.2 14.2 4.6 12.3 3.3Z";
  let uid = 0;

  // A brother's gourd: lit from the top left, colours from the theme variables, so it changes with the theme.
  function gourd(label = "") {
    const id = "gd" + ++uid;
    return `<svg class="emblem gourd" viewBox="2 1.8 20 20" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
      <defs><radialGradient id="${id}" cx="0.36" cy="0.34" r="0.78" gradientUnits="objectBoundingBox">
        <stop offset="0" style="stop-color:var(--g1)"/><stop offset="0.45" style="stop-color:var(--g2)"/><stop offset="1" style="stop-color:var(--g3)"/></radialGradient></defs>
      <path d="${LEAF}" fill="#3FAE4A"/><path d="M12.3 3.3 16.4 2.3" stroke="#1E6B2A" stroke-width=".35" stroke-linecap="round" fill="none"/>
      <path d="${STEM}" fill="#6B4A22"/>
      <path d="${BODY}" fill="url(#${id})"/>
      <ellipse cx="9.1" cy="14.4" rx="1.15" ry="2.1" transform="rotate(28 9.1 14.4)" fill="#fff" opacity=".5"/>
      <ellipse cx="10.55" cy="6.9" rx=".62" ry="1" transform="rotate(30 10.55 6.9)" fill="#fff" opacity=".55"/></svg>`;
  }

  // The diamond brother: a faceted crystal gourd with a sparkle, unlike any of the seven.
  function diamond(label = "") {
    const id = "dm" + ++uid;
    return `<svg class="emblem diamond" viewBox="2 1.8 20 20" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
      <defs><linearGradient id="${id}" x1="0.15" y1="0.05" x2="0.85" y2="0.95">
        <stop offset="0" stop-color="#F4FCFF"/><stop offset="0.28" stop-color="#A8E2FF"/><stop offset="0.52" stop-color="#7FB0FF"/>
        <stop offset="0.74" stop-color="#C7B2FF"/><stop offset="1" stop-color="#8EE6D6"/></linearGradient>
        <clipPath id="${id}c"><path d="${BODY}"/></clipPath></defs>
      <path d="${LEAF}" fill="#A8EBD6" stroke="#4E9C8A" stroke-width=".3"/>
      <path d="${STEM}" fill="#8FB4CF"/>
      <path d="${BODY}" fill="url(#${id})"/>
      <g clip-path="url(#${id}c)" fill="none" stroke-linejoin="round">
        <path d="M6 13.2H18M8.4 13.2 12 10.6 15.6 13.2M8.4 13.2 12 21.4 15.6 13.2M8.4 13.2 6 17M15.6 13.2 18 17M12 10.6V13.2M10.3 6.2H13.7L15.4 7.7M10.3 6.2 8.6 7.7M10.3 6.2 12 4.3 13.7 6.2M10.3 6.2 12 10.6 13.7 6.2"
          stroke="#FFFFFF" stroke-width=".42" opacity=".9"/>
        <path d="M6 13.2 8.4 13.2 6 17Z" fill="#FFFFFF" opacity=".35" stroke="none"/>
        <path d="M12 10.6 15.6 13.2 12 21.4Z" fill="#5B7FD6" opacity=".18" stroke="none"/>
        <path d="M10.3 6.2 12 4.3 13.7 6.2Z" fill="#FFFFFF" opacity=".5" stroke="none"/></g>
      <path d="${BODY}" fill="none" stroke="#4F7FA8" stroke-width=".5"/>
      <path class="spark" d="M19.4 6.1 19.95 7.75 21.6 8.3 19.95 8.85 19.4 10.5 18.85 8.85 17.2 8.3 18.85 7.75Z" fill="#FFFFFF" stroke="#6FA9DA" stroke-width=".35" stroke-linejoin="round"/></svg>`;
  }

  let current = null;
  function apply(n) {
    const t = forStreak(n);
    if (current === t) return t;
    current = t;
    const root = document.documentElement;
    root.dataset.theme = t.key;
    // Status bar and browser chrome follow the tinted background.
    const s = surfaces(t);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute("content", /dark/.test(m.media) ? s.dark.bg : s.light.bg));
    // Browser tab icon: the current emblem.
    const svg = (t === DIAMOND ? diamond() : gourd()).replace(/style="stop-color:var\(--g(\d)\)"/g, (_, i) => `stop-color="${t.g[i - 1]}"`);
    let link = document.querySelector('link[rel="icon"]');
    if (link) { link.type = "image/svg+xml"; link.href = "data:image/svg+xml," + encodeURIComponent(svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')); }
    return t;
  }

  // The streak emblem for the current theme, labelled for screen readers.
  const emblem = (n, label) => (forStreak(n) === DIAMOND ? diamond : gourd)(label);
  const name = n => { const t = forStreak(n); return `${t.zh} · ${t.en}`; };

  window.Theme = { THEMES, DIAMOND, forStreak, apply, emblem, name, gourd, diamond, mix };
})();
