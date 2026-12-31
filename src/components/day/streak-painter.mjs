// Geometry and choreography of the nine completion milestones. Drawing is
// synchronous. The React host owns the clock, visibility and motion policy.
const config = { size: 1, gold: 1 };
let night = false;
const D = Math.PI * 2,
  cos = Math.cos,
  sin = Math.sin,
  pi = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, v) => a + (b - a) * v;
function ease(a, b, x) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
const frac = (x) => x - Math.floor(x),
  hash = (n) => frac(sin(n * 127.1 + 311.7) * 43758.54531);
const theme = (light, dark) => (night ? dark : light);
const grad = (g, stops) => {
  for (let [p, c] of stops) g.addColorStop(p, c);
  return g;
};
function glow(c, x, y, rx, ry, a, color, mid = 0.32) {
  if (a < 0.001 || rx < 0.01 || ry < 0.01) return;
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  c.globalAlpha *= clamp(a);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(
    0.42,
    color +
      Math.round(mid * 255)
        .toString(16)
        .padStart(2, "0"),
  );
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function dot(c, x, y, r, color, a = 1) {
  if (r <= 0 || a <= 0) return;
  c.save();
  c.globalAlpha *= clamp(a);
  c.beginPath();
  c.arc(x, y, r, 0, D);
  c.fillStyle = color;
  c.fill();
  c.restore();
}
function star(c, x, y, r, color, a = 1, rot = 0) {
  if (r <= 0 || a <= 0.001) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(r, r);
  c.globalAlpha *= clamp(a);
  c.beginPath();
  c.moveTo(0, -1.28);
  c.bezierCurveTo(0.12, -0.32, 0.24, -0.16, 1, 0);
  c.bezierCurveTo(0.24, 0.15, 0.12, 0.32, 0, 1.28);
  c.bezierCurveTo(-0.12, 0.32, -0.24, 0.15, -1, 0);
  c.bezierCurveTo(-0.24, -0.16, -0.12, -0.32, 0, -1.28);
  c.fillStyle = color;
  c.fill();
  c.restore();
}
function spark(c, x, y, r, angle, col, a) {
  if (a < 0.005 || r <= 0) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha *= clamp(a);
  c.beginPath();
  c.moveTo(0, -r * 1.95);
  c.bezierCurveTo(r * 0.15, -r * 0.5, r * 1.08, -r * 0.1, r * 0.8, r * 0.69);
  c.bezierCurveTo(r * 0.38, r * 1.84, -r * 1.4, r * 0.94, -r * 0.62, -r * 0.44);
  c.closePath();
  c.fillStyle = col;
  c.fill();
  c.restore();
}
const outlines = [
  [
    0, 0, -37, 0, -61, -24, -59, -57, -56, -98, -7, -111, -16, -163, 18, -146, 55, -103, 60, -67,
    65, -27, 40, 0, 0, 0,
  ],
  [
    0, 0, -39, 0, -68, -27, -64, -62, -61, -88, -44, -99, -45, -124, -31, -117, -25, -100, -28, -83,
    3, -105, 7, -145, -8, -176, 25, -157, 66, -105, 67, -62, 68, -24, 39, 0, 0, 0,
  ],
  [
    0, 0, -38, 0, -70, -24, -69, -59, -69, -84, -49, -102, -51, -127, -34, -118, -28, -103, -29,
    -87, 3, -113, 7, -143, -7, -180, 31, -155, 48, -121, 41, -82, 53, -89, 59, -100, 59, -116, 72,
    -100, 78, -77, 72, -51, 64, -17, 34, 0, 0, 0,
  ],
  [
    0, 0, -42, 0, -77, -26, -74, -67, -72, -91, -58, -107, -62, -135, -43, -123, -35, -108, -36,
    -89, -10, -112, 14, -145, -6, -191, 33, -168, 54, -130, 41, -91, 62, -107, 61, -122, 59, -136,
    78, -112, 87, -81, 76, -51, 66, -17, 34, 0, 0, 0,
  ],
  [
    0, 0, -45, 0, -80, -27, -76, -71, -72, -100, -53, -117, -65, -144, -42, -137, -31, -113, -34,
    -96, -6, -118, 16, -160, -9, -204, 32, -179, 53, -139, 42, -95, 62, -110, 64, -135, 61, -151,
    83, -116, 86, -78, 76, -53, 66, -17, 34, 0, 0, 0,
  ],
  [
    0, 0, -47, 0, -79, -30, -76, -77, -72, -108, -55, -129, -68, -151, -41, -145, -32, -124, -34,
    -104, -1, -136, 8, -175, -5, -208, 25, -185, 49, -147, 39, -101, 62, -120, 62, -140, 61, -155,
    84, -124, 88, -81, 77, -55, 65, -17, 34, 0, 0, 0,
  ],
];
const inner = [
  -2, -2, -33, -4, -53, -25, -48, -54, -46, -66, -40, -74, -38, -84, -35, -73, -32, -69, -28, -67,
  -24, -89, 17, -99, 11, -142, 43, -105, 23, -86, 31, -60, 35, -61, 43, -70, 45, -77, 62, -31, 34,
  -2, -2, -2,
];
const heart = [
  -1, -5, -22, -6, -37, -19, -31, -41, -26, -60, 2, -72, 2, -99, 12, -91, 23, -68, 18, -45, 24, -49,
  27, -54, 29, -59, 41, -30, 26, -5, -1, -5,
];
const kernel = [
  0, -7, -15, -8, -21, -20, -16, -33, -12, -43, -4, -50, -6, -64, 21, -45, 24, -10, 0, -7,
];
function shift(x, y, t, l = 0, grow = 1) {
  const h = clamp(-y / 176, 0, 1.2),
    wave = t * 3.55 + y * 0.049 + l * 0.67;
  const sway =
    (sin(wave) * 5.5 + sin(t * 5.2 + y * 0.077 + l) * 2.5 + sin(t * 1.67 + l * 0.17) * 4.5) *
      h *
      h +
    sin(wave * 1.2 + x * 0.09) * 2.3 * h;
  const drift =
    (sin(t * 5.25 + y * 0.055 + x * 0.022 + l * 0.81) * 4.1 + sin(t * 2.18 + y * 0.12 + l) * 2.7) *
    h;
  return [
    x * (0.98 + 0.02 * grow + 0.013 * sin(t * 4.9 + h * 6)) + sway,
    y * (1 - 0.17 * (1 - grow) * h) + drift,
  ];
}
function ribbon(c, pts, t, l = 0, grow = 1) {
  const p = pts.adjusted ? (x, y) => [x, y] : (x, y) => shift(x, y, t, l, grow);
  c.beginPath();
  c.moveTo(...p(pts[0], pts[1]));
  for (let j = 2; j < pts.length; j += 6)
    c.bezierCurveTo(
      ...p(pts[j], pts[j + 1]),
      ...p(pts[j + 2], pts[j + 3]),
      ...p(pts[j + 4], pts[j + 5]),
    );
  c.closePath();
}

function prepare(path, breaks) {
  const result = path.slice(0, 2);
  for (let j = 0; j < (path.length - 2) / 6; j++) {
    const a = j * 6;
    const u = breaks[j];
    if (!u) {
      result.push(...path.slice(a + 2, a + 8));
      continue;
    }
    const pt = (i) => path.slice(a + i * 2, a + i * 2 + 2),
      blend = (A, B) => A.map((x, i) => lerp(x, B[i], u));
    const b = blend(pt(0), pt(1)),
      c = blend(pt(1), pt(2)),
      d = blend(pt(2), pt(3));
    const e = blend(b, c),
      g = blend(c, d),
      k = blend(e, g);
    result.push(...b, ...e, ...k, ...k, ...k, ...k, ...g, ...d, ...pt(3));
  }
  return result;
}
function profile(level, t) {
  const path = outlines[level],
    curves = [];
  for (let j = 0; j < path.length; j += 2) curves.push(...shift(path[j], path[j + 1], t));
  if (level === 0) return prepare(curves, { 1: 0.31, 2: 0.72 });
  if (level === 1) return prepare(curves, { 4: 0.71 });
  return curves;
}
function fire(c, from, to, u, t, size = 1, energy = 0, small = false) {
  if (size < 0.008) return;
  const palette = lerp(from, to, u);
  from = Math.min(5, from);
  to = Math.min(5, to);
  const mix = (values) => lerp(values[from], values[to], u);
  const a = from === 0 && to === 1,
    b = from === 1 && to === 2;
  const flick = Math.sin(u * pi);
  const tip = clamp(u + 0.21 * flick);
  const start = profile(from, t),
    end = from === to ? start : profile(to, t);
  const base = start.map((p, i) => {
    const isGrowing = (a && i >= 8 && i < 20) || (b && i >= 26 && i < 38);
    const v = isGrowing ? tip : u;
    return lerp(p, end[i], v);
  });
  base.adjusted = true;
  const wide = mix([0.82, 0.92, 1, 1.06, 1.075, 1.09]),
    sparkLevel = mix([0, 0, 1, 1, 1, 1]),
    gold = mix([0, 0, 0, 1, 1, 1]);
  const nova = mix([0, 0, 0, 0, 1, 1]),
    solar = mix([0, 0, 0, 0, 0, 1]);
  const s = wide * size;
  c.save();
  const breath = 1 + 0.012 * sin(t * 3.7) + 0.005 * sin(t * 7.1);
  c.scale(s * (1 + 0.039 * energy), s * breath * (1 + 0.059 * energy));
  c.translate(0, -2);
  const aura = mix([0.21, 0.36, 0.79, 0.91, 0.95, 1]);
  if (nova > 0) plumes(c, nova, solar, t, energy, small, palette);
  if (!small) {
    glow(c, 0, -76, 158, 133, aura * theme(0.27, 0.38), theme("#ff9a34", "#ff6f0e"));
    glow(c, 0, -42, 96, 80, 0.45 + 0.16 * energy, theme("#ffaf55", "#ff670e"));
  }
  const edge = grad(c.createLinearGradient(-30, -173, 24, -2), [
    [0, theme("#f64a19", "#ff5123")],
    [0.27, theme("#ff6a16", "#ff7d1b")],
    [0.55, theme("#ff851c", "#ff9820")],
    [0.78, theme("#ff5717", "#ff6015")],
    [1, theme("#ea361e", "#fa3b18")],
  ]);
  const amount = 1;
  ribbon(c, base, t, 0, amount);
  c.fillStyle = edge;
  c.fill();
  c.save();
  c.clip();
  glow(c, 4, -63, 71, 102, 0.88, theme("#ffe163", "#ffd839"));
  glow(c, -57, -48, 40, 74, 0.67, theme("#ff4c22", "#ff4824"));
  glow(c, 66, -47, 34, 47, 0.75, theme("#ff4225", "#ff5619"));
  const warm = grad(c.createLinearGradient(0, -171, 0, -5), [
    [0, "#fff7be80"],
    [0.32, "#ffdb5955"],
    [0.7, "#ffad2633"],
    [1, "#ff322800"],
  ]);
  ribbon(
    c,
    [-6, -183, 46, -92, -58, -107, -45, -40, -69, -106, -2, -120, -6, -183],
    t,
    0.09,
    amount,
  );
  c.fillStyle = warm;
  c.fill();
  const edgeLight = grad(c.createLinearGradient(-45, -120, 37, -15), [
    [0, "#fff7ccbb"],
    [0.47, "#ffd78c22"],
    [0.98, "#ffbf6222"],
  ]);
  ribbon(c, base, t, 0, amount);
  c.strokeStyle = edgeLight;
  c.lineWidth = small ? 2.6 : 2.1;
  c.stroke();
  c.restore();

  if (gold > 0.001) {
    c.save();
    c.globalAlpha *= gold;
    ribbon(c, base, t, 0, amount);
    c.clip();
    const flow = grad(c.createLinearGradient(0, -192, 0, 0), [
      [0, "#fff38e"],
      [0.31, theme("#ffaf22", "#ffd552")],
      [0.56, "#ffb4193d"],
      [0.89, "#ff441700"],
    ]);
    c.fillStyle = flow;
    c.fillRect(-95, -203, 190, 209);
    glow(c, -53, -116, 33, 63, 0.51, theme("#ffb62e", "#ffe160"));
    glow(c, 62, -110, 29, 63, 0.54, theme("#ffb62e", "#ffe160"));
    c.strokeStyle = grad(c.createLinearGradient(0, -164, 0, -8), [
      [0, theme("#fcb52e", "#ffeda3")],
      [0.37, "#ffe568"],
      [0.83, "#ffc24722"],
      [1, "#ff9d1622"],
    ]);
    ribbon(c, base, t, 0, amount);
    c.lineWidth = small ? 7 : 3.6;
    c.stroke();
    c.restore();
  }
  if (nova > 0) {
    c.save();
    c.globalAlpha *= nova;
    ribbon(c, base, t, 0, amount);
    c.clip();
    const body = grad(c.createLinearGradient(0, -201, 0, -1), [
      [0, theme("#ffdc46", "#fff8b2")],
      [0.28, "#ffb426"],
      [0.53, theme("#ff6e21", "#ff761e")],
      [0.83, theme("#f83629", "#ff4028")],
      [1, theme("#e82837", "#f7303a")],
    ]);
    c.fillStyle = body;
    c.fillRect(-98, -227, 196, 237);
    glow(c, 8, -148, 50, 91, 0.8, theme("#ffb822", "#ffda3c"));
    if (solar > 0) {
      c.save();
      c.globalAlpha *= solar;
      c.fillStyle = grad(c.createLinearGradient(-7, -213, 11, -3), [
        [0, "#fffcd2"],
        [0.32, theme("#ffdc37", "#ffe758")],
        [0.65, theme("#ff951e", "#ffad2e")],
        [1, "#ff5223"],
      ]);
      c.fillRect(-96, -232, 192, 241);
      c.restore();
    }
    if (palette > 5) enamel(c, palette, false);
    ribbon(c, base, t);
    c.lineWidth = small ? 6 : 3.1;
    c.strokeStyle = grad(c.createLinearGradient(-47, -185, 3, 0), [
      [0, "#fff9b7"],
      [0.39, "#ffeb79"],
      [0.7, "#ffa03a"],
      [1, "#ff372933"],
    ]);
    c.stroke();
    const glint = grad(c.createLinearGradient(-19, -211, -5, -63), [
      [0, "#fffbeaca"],
      [0.5, "#fffbc33d"],
      [1, "#fff4aa00"],
    ]);
    ribbon(c, [-10, -211, 11, -168, -16, -146, -30, -96, -19, -116, 42, -142, -10, -211], t, 0.12);
    c.fillStyle = glint;
    c.fill();
    c.restore();
  }
  c.save();
  ribbon(c, base, t, 0, amount);
  c.clip();
  c.scale(
    mix([0.86, 0.98, 1, 1.08, 1.18, 1.21]),
    mix([0.81, 0.915, 1, 1.09, 1.19, 1.23]) + 0.054 * energy,
  );
  const yellow = grad(c.createLinearGradient(17, -137, -12, -1), [
    [0, theme("#ffca28", "#ffd136")],
    [0.33, theme("#ffb221", "#ffbb20")],
    [0.65, "#ffd345"],
    [1, theme("#ff8a19", "#ff8320")],
  ]);
  ribbon(c, inner, t, 1, amount);
  c.fillStyle = yellow;
  c.fill();
  c.save();
  c.clip();
  glow(c, -6, -54, 65, 90, 0.87, theme("#ffe35b", "#ffe451"));
  c.restore();
  const hot = grad(c.createLinearGradient(-3, -98, 3, -3), [
    [0, "#fff9a2"],
    [0.49, "#ffeb71"],
    [1, "#ffca38"],
  ]);
  c.save();
  c.globalAlpha *= 1 - 0.72 * nova;
  ribbon(c, heart, t, 2, amount);
  c.fillStyle = hot;
  c.fill();
  glow(c, 1, -35, 39, 48, 0.87, theme("#fff295", "#ffffae"));
  const core = grad(c.createLinearGradient(0, -61, 0, -5), [
    [0, "#ffffdb"],
    [0.48, "#fffec1"],
    [1, "#fff08a"],
  ]);
  ribbon(c, kernel, t, 3, amount);
  c.fillStyle = core;
  c.fill();
  glow(c, 0, -40, 46, 84, energy * 0.86 + gold * 0.22, theme("#fff4a4", "#fffbd9"));
  c.restore();
  c.restore();
  if (nova > 0) crystal(c, nova, solar, t, energy, small);
  if (palette > 7) {
    const lift = palette - 7;
    c.save();
    c.globalAlpha *= lift;
    for (const side of [-1, 1]) {
      star(c, side * 29, -94, small ? 5.5 : 3.6, theme("#fffde2", "#ffffff"), 0.98);
      star(c, side * 35, -46, 3, theme("#fffbce", "#ffffea"), 0.97);
    }
    glow(c, 0, -61, 43, 53, 0.5, "#fffef0");
    c.restore();
  }
  if (!small) {
    c.save();
    ribbon(c, base, t, 0, amount);
    c.clip();
    glow(c, -19, -19, 43, 14, 0.31, "#ffef83");
    glow(c, 10, -7, 36, 8, 0.28, "#ffefa9");
    c.restore();
  }

  if (sparkLevel > 0) {
    const e = sparkLevel * (1 - 0.42 * nova);
    spark(
      c,
      -47 + sin(t * 2.1) * 2,
      -147 - 4 * sin(t * 2.8),
      4.6 * e,
      0.21,
      theme("#ff8623", "#ffb829"),
      0.97 * e,
    );
    spark(
      c,
      45 + cos(t * 2) * 3,
      -134 - 9 * gold + 5 * sin(t * 3),
      3.8 * e,
      -0.17,
      theme("#ff661c", "#ff8f24"),
      0.98 * e,
    );
  }
  if (gold > 0) {
    c.save();
    c.globalAlpha *= 1 - 0.91 * nova;
    [
      [-82, -126, 3.9],
      [75, -166, 3.5],
      [84, -112, 3.1],
    ].forEach(([x, y, r], i) => {
      spark(
        c,
        x + 2 * cos(t * 2 + i * 2),
        y + 5 * sin(t * 2.4 + i),
        gold * r,
        x > 0 ? 0.27 : -0.32,
        theme("#fa7d1f", "#ffcf62"),
        gold,
      );
    });
    [
      [-54, -180, 6.1],
      [97, -82, 4.8],
      [29, -176, 3.8],
    ].forEach(([x, y, r], i) => {
      const k = 0.87 + 0.13 * cos(t * 2 + i);
      const radius = (small ? 1.66 : 1) * r * k * gold;
      glow(c, x, y, radius * 3.5, radius * 3.5, 0.36 * gold, theme("#ff9421", "#ffda59"));
      star(c, x, y + cos(t * 2 + i) * 3, radius, theme("#f48a12", "#ffeb8e"), gold);
    });
    c.restore();
  }
  c.restore();
}
const paint = (canvas, draw) => {
  const box = canvas.getBoundingClientRect(),
    w = box.width,
    h = box.height;
  if (!w || !h) return;
  const dpr = clamp(window.devicePixelRatio || 1, 1.5, 2.5),
    W = Math.round(w * dpr),
    H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(W / w, 0, 0, H / h, 0, 0);
  c.clearRect(0, 0, w, h);
  c.save();
  draw(c, w, h);
  c.restore();
};
const ember = () => theme("#fa6b20", "#ff9d35"),
  sunlight = () => theme("#ef8b14", "#ffda75");
const milestones = [45, 60, 100, 200, 365];
const levels = [1, 3, 7, 30, ...milestones];
const grade = (n) => Math.max(0, levels.filter((bound) => n >= bound).length - 1);
const grand = (n) => n === 7 || n === 30 || milestones.includes(n);
const seconds = (n) => [2.8, 3.6, 3.2, 3.6, 4.2][milestones.indexOf(n)] ?? (grand(n) ? 2.3 : 1.4);
function spec(n, p) {
  const start = n === 1,
    a = grade(n - 1),
    b = grade(n),
    special = grand(n);
  if (n === 100 || n === 200 || n === 365) {
    const rise = n === 100 ? 0.21 : n === 200 ? 0.23 : 0.28,
      peak = n === 365 ? 0.82 : 0.73;
    const u = ease(rise, peak, p);
    const light = ease(rise - 0.095, peak - 0.18, p) * (1 - ease(peak - 0.09, peak + 0.132, p));
    const wave = clamp((p - peak + 0.19) / 0.35);
    return {
      a,
      b,
      u,
      v: a + u,
      light,
      wave,
      pulse: sin(wave * pi),
      first: false,
      special: true,
      scale: 1,
      fade: ease(peak - 0.12, peak + 0.013, p),
    };
  }
  if (n === 45 || n === 60) {
    const year = n === 60;
    const u = year ? ease(0.415, 0.82, p) : ease(0.315, 0.722, p);
    const light =
      ease(year ? 0.425 : 0.26, year ? 0.6 : 0.445, p) *
      (1 - ease(year ? 0.635 : 0.5, year ? 0.836 : 0.76, p));
    const wave = clamp((p - (year ? 0.54 : 0.395)) / (year ? 0.39 : 0.445));
    return {
      a,
      b,
      u,
      v: a + u,
      light,
      wave,
      pulse: sin(wave * pi),
      first: false,
      special: true,
      scale: 1,
      fade: ease(year ? 0.68 : 0.61, year ? 0.788 : 0.745, p),
    };
  }
  const u = special ? ease(0.365, 0.831, p) : start ? ease(0.235, 0.76, p) : ease(0.24, 0.775, p);
  const hold = special ? 0.46 : 0.32;
  const wave = clamp((p - hold) / (special ? 0.47 : 0.53)),
    pulse = sin(pi * wave);
  const light =
    (special ? ease(0.27, 0.47, p) : ease(0.13, 0.34, p)) *
    (1 - ease(special ? 0.51 : 0.38, special ? 0.886 : 0.86, p));
  const v = lerp(a, b, u);
  return {
    a,
    b,
    u,
    v,
    light,
    wave,
    pulse,
    first: start,
    special,
    scale: start ? u + 0.055 * pulse : 1,
    fade: special ? ease(0.6, 0.747, p) : ease(0.454, 0.638, p),
  };
}
const alpha = (color, a) =>
  color +
  Math.round(clamp(a) * 255)
    .toString(16)
    .padStart(2, "0");
function wire(c, points, color, width, opacity) {
  if (opacity <= 0.001) return;
  c.save();
  c.globalAlpha *= clamp(opacity);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
  c.restore();
}
function gem(c, x, y, r, a, rot = 0, hot = false) {
  if (r < 0.04 || a < 0.003) return;
  const warm = hot ? ember() : sunlight(),
    tint = hot ? theme("#ff9015", "#fff196") : theme("#e7870f", "#ffe9a4");
  glow(c, x, y, 4 * r, 4 * r, a * (hot ? 0.67 : 0.37), warm);
  glow(c, x, y, r * 1.8, r * 1.8, a * 0.6, warm);
  star(c, x, y, r, tint, a, rot);
  dot(c, x, y, r * 0.21, theme("#fff1a7", "#ffffee"), a);
}
function haze(c, v, t, k, light, compact) {
  if (k <= 0.005) return;
  const bright = ease(1, 2, v),
    gold = ease(2, 3, v),
    color = theme("#ff9424", "#ff7519");
  const a = (0.24 + 0.17 * bright + 0.052 * gold + 0.03 * light + 0.015 * sin(t * 2)) * k;
  const y = -64 - v * 6;
  glow(
    c,
    0,
    y,
    157 + 91 * bright + 20 * gold,
    119 + 43 * bright,
    a * (compact ? 0.77 : 1),
    color,
    0.4,
  );
  glow(c, 0, -51, 97 + 20 * gold, 73 + 8 * bright, 0.4 * k, theme("#fda625", "#ff5f17"));
  glow(c, 0, -57, 121, 98, light * 0.27, theme("#ffbd38", "#ffa827"));
  glow(c, 0, 6, 106 + 22 * bright, 14 + 2 * gold, k * 0.41, color);
  glow(c, 0, 7, 53 + 13 * v, 5, 0.61 * k, theme("#f39922", "#ffac39"));
  glow(c, 0, 7, 39 + 8 * v, 1.65, 0.8 * k, theme("#ffc855", "#ffe190"));
}
function drift(c, v, t, opacity, compact) {
  const high = ease(1, 2, v),
    royal = ease(2, 3, v);
  const amount = (3 + 3 * v + 3 * high + 6 * royal) * config.gold;
  for (let i = 0; i < Math.ceil(amount); i++) {
    const phase = frac(hash(i + 83) + t * (0.17 + 0.12 * hash(i + 51)));
    const wind = sin(i * 2.8 + t * 1.06 + phase * 4),
      k = sin(phase * pi);
    const x = (i % 2 ? 1 : -1) * (42 + 19 * high + (23 + hash(i + 27) * 81) * phase) + wind * 9;
    const y = -2 - (114 + v * 13 + hash(i + 67) * 51) * phase;
    const opacityHere = clamp(amount - i) * k * opacity * (0.71 + 0.22 * high);
    const size = (0.8 + hash(i + 15) * 1.55) * k * (compact ? 1.4 : 1);
    const color = i % 3 === 0 ? sunlight() : ember();
    if (i % 5 === 4 && high > 0.13) gem(c, x, y, size * 1.75, opacityHere * high, 0.16 * wind);
    else {
      glow(c, x, y, 4 * size, 5 * size, 0.4 * opacityHere, color);
      if (i % 3 === 2) spark(c, x, y, size * 1.13, -wind * 0.5, color, opacityHere);
      else dot(c, x, y, size, color, opacityHere);
    }
  }
  if (high > 0) {
    [
      [-94, -86, 5.4],
      [102, -54, 4.8],
      [78, -143, 3.3],
      [-88, -37, 2.8],
    ].forEach(([x, y, r], j) => {
      const k = 0.81 + 0.16 * sin(t * 2.6 + j * 1.34);
      gem(
        c,
        x * (1 + 0.18 * royal),
        y + 2 * sin(t * 1.3 + j),
        r * (compact ? 1.3 : 1) * k,
        high * k * opacity * config.gold,
      );
    });
  }
  if (royal > 0) {
    [
      [-123, -157, 5.1],
      [126, -128, 6.7],
      [-102, -51, 3.4],
      [64, -197, 4.3],
    ].forEach(([x, y, r], j) => {
      const v = 0.79 + 0.21 * cos(t * 2.15 + j * 6.8);
      gem(
        c,
        x + 3 * sin(t + j),
        y + 4 * cos(t * 0.75 + j),
        r * v,
        royal * opacity * 0.95 * config.gold,
        0.07 * sin(t + j),
      );
    });
  }
}
function sky(c, n, p, t) {
  const high = n === 30;
  const stars = high
    ? [
        [-167, -51, 6],
        [-119, -94, 6],
        [-142, -152, 8],
        [-75, -189, 6],
        [-17, -213, 8],
        [48, -191, 5],
        [134, -165, 9],
        [110, -109, 5],
        [166, -68, 7],
      ]
    : [
        [-158, -69, 7],
        [-97, -118, 5],
        [-118, -168, 8],
        [-23, -196, 9],
        [55, -155, 6],
        [131, -142, 9],
        [152, -74, 6],
      ];
  const dur = high ? 0.184 : 0.177;
  const starColor = theme("#df760b", "#ffd575");
  const path = (x, y, u, i) => {
    const s = 1 - u,
      dx = x < 0 ? -1 : 1;
    return [
      s * s * x + 2 * s * u * (x * 0.81 + dx * 12) + u * u * 2,
      s * s * y + 2 * s * u * (-15 + (i % 3) * 22) - u * u * 39,
    ];
  };
  let prev = null;
  for (let i = 0; i < stars.length; i++) {
    const [x0, y0, r] = stars[i],
      delay = (dur * i) / (stars.length - 1);
    const v = ease(0.211 + delay * 0.36, 0.449 + delay * 0.44, p);
    const [x, y] = path(x0, y0, v, i);
    const lit = ease(delay - 0.008, delay + 0.075, p),
      k = lit * (1 - ease(0.402, 0.52, p));
    const size = r * (0.91 + 0.11 * cos(t * 4.7 + i));
    if (prev) {
      const h = ease(delay - 0.013, delay + 0.04, p) * (1 - ease(0.213, 0.391, p));
      wire(c, [prev, [lerp(prev[0], x, lit), lerp(prev[1], y, lit)]], starColor, 1.15, h * 0.65);
    }
    if (v > 0 && v < 1) {
      const points = Array.from({ length: 11 }, (_, j) =>
        path(x0, y0, Math.max(0, v - 0.18 * (1 - j / 10)), i),
      );
      wire(c, points, sunlight(), 1.8, 0.62 * sin(v * pi));
    }
    gem(c, x, y, size, k, 0.18 * sin(i + t));
    prev = [x, y];
  }
  const reveal = ease(0.507, 0.773, p) * (1 - 0.51 * ease(0.775, 1, p));
  if (reveal < 0.01) return;
  for (let side of [-1, 1]) {
    const pts = high
      ? [
          [101, -25],
          [162, -72],
          [154, -140],
          [93, -182],
          [54, -206],
        ]
      : [
          [102, -34],
          [152, -79],
          [111, -133],
          [131, -172],
        ];
    const points = pts.map(([x, y], i) => {
      const v = ease(0.48 + i * 0.021, 0.734 + i * 0.02, p);
      return [side * x * v, lerp(-38, y, v) + side * 11 * sin(i + 1.9)];
    });
    wire(c, points, starColor, 0.96, reveal * 0.57);
    points.forEach(([x, y], i) => {
      const l = 0.79 + 0.2 * cos(t * 2.1 + i * 2.6 + side);
      gem(c, x, y, l * [4.5, 7, 3.6, 6, 5][i], l * reveal, side * 0.07);
    });
  }
}
function catchLight(c, n, p) {
  const first = n === 1,
    grow = n === 3,
    u = ease(0.01, 0.342, p);
  const pos = (v) => [
    first
      ? -27 * (1 - v) * cos(pi * v)
      : grow
        ? lerp(-94, -28, v) + 23 * sin(pi * v)
        : lerp(94, 4, v) + 9 * sin(pi * v),
    lerp(first ? -130 : grow ? -147 : -119, first ? -15 : grow ? -56 : -40, v) - 16 * sin(pi * v),
  ];
  const [x, y] = pos(u),
    k = 1 - ease(0.29, 0.454, p);
  const r = 4 + 6.1 * sin(pi * u);
  if (k < 0.005) return;
  for (let i = 1; i <= 19; i++) {
    const [a, b] = pos(Math.max(0, u - 0.009 * i));
    dot(c, a, b, (1 - i / 20) * r * 0.33, sunlight(), k * 0.48 * (1 - i / 20));
  }
  gem(c, x, y, r, k, pi * u * 0.5, true);
}
function scatter(c, n, st) {
  const u = st.wave,
    high = st.special;
  if (u <= 0 || u >= 1) return;
  const m = 1 - (1 - u) ** 2;
  const power = sin(pi * u) ** 0.8;
  const r = (high ? 180 : 103) * m + 17;
  const pulse = theme("#ed7714", "#ffb33b");
  c.save();
  c.translate(0, 5);
  c.scale(1, 0.163);
  c.strokeStyle = alpha(pulse, power * 0.52 * (1 - u));
  c.lineWidth = 1 + 4 * (1 - u);
  c.beginPath();
  c.arc(0, 0, r, 0, D);
  c.stroke();
  c.restore();
  const count = Math.round((n === 30 ? 29 : high ? 17 : n === 3 ? 11 : 7) * config.gold);
  for (let i = 0; i < count; i++) {
    const f = hash(47 + i),
      a = pi * (0.066 + 0.868 * hash(i + 23));
    const x = cos(a) * r * (0.7 + 0.35 * f),
      y = -(sin(a) * r * (0.71 + 0.51 * f)) - 31 - 15 * u + u * u * 21;
    const k = power * (0.57 + 0.43 * f);
    if (i % 4 === 0) gem(c, x, y, (3 + 3 * f) * k, k, -cos(a) * 0.16);
    else if (i % 3 === 0) dot(c, x, y, 2.5 * k, pulse, k);
    else spark(c, x, y, 2.45 * k, pi / 2 - a, ember(), k);
  }
}
function touch(c, n, p, st) {
  if (st.light > 0) {
    const y = st.first ? -22 : -42;
    glow(c, 0, y, 47, 51, 0.62 * st.light, theme("#ffdb5b", "#fffa92"));
    glow(c, 0, y, 18, 24, 0.74 * st.light, theme("#fff3b3", "#fffedb"));
  }
  if (n !== 3 && n !== 7 && n !== 30) return;
  const v = ease(st.special ? 0.449 : 0.24, st.special ? 0.828 : 0.76, p);
  if (v === 0 || v === 1) return;
  const alpha = sin(pi * v);
  for (const side of n === 30 ? [-1, 1] : n === 7 ? [1] : [-1]) {
    const w = n === 30 ? 72 : n === 7 ? 58 : 45,
      top = n === 30 ? 163 : n === 7 ? 129 : 122;
    const x = side * (17 * (1 - v) + w * v + 17 * sin(v * pi));
    const y = lerp(-35, -top, v);
    glow(c, x, y, 21, 28, alpha * 0.74, theme("#ffba32", "#ffdc61"));
    gem(c, x, y, 5 + 3 * alpha, alpha * 0.98, 0.35 * side);
  }
}
function mask(c, w, h) {
  c.save();
  c.globalCompositeOperation = "destination-in";
  c.fillStyle = grad(c.createLinearGradient(0, 0, 0, h), [
    [0, "#0000"],
    [0.067, "#000f"],
    [0.924, "#000f"],
    [1, "#0000"],
  ]);
  c.fillRect(0, 0, w, h);
  c.fillStyle = grad(c.createLinearGradient(0, 0, w, 0), [
    [0, "#0000"],
    [0.062, "#000f"],
    [0.938, "#000f"],
    [1, "#0000"],
  ]);
  c.fillRect(0, 0, w, h);
  c.restore();
}

function plumes(c, u, year, t, flash, mini, palette) {
  for (const side of [-1, 1]) {
    const a = ease(side === 1 ? 0.075 : 0.02, side === 1 ? 0.98 : 0.87, u);
    if (a < 0.005) continue;
    c.save();
    c.globalAlpha *= ease(0.01, 0.37, u);
    c.translate(14 * side * (1 - a), -7 * (1 - a));
    c.scale(side * (0.44 + 0.56 * a), a * (0.98 + 0.025 * sin(t * 2.36 + side)));
    const sway = sin(t * 3.2 + side) * 3.1,
      up = year * 6 + flash * 3;
    const wing = [
      22,
      -1,
      76,
      -5,
      109,
      -28,
      110 + sway,
      -68,
      110 + sway,
      -90,
      105 + sway,
      -99,
      121 + sway,
      -118 - up,
      86,
      -104 - up,
      89,
      -66,
      71,
      -54,
      70,
      -17,
      37,
      -5,
      22,
      -1,
    ];
    const inset = [
      43, -10, 78, -20, 98, -44, 99, -76, 91, -67, 86, -44, 70, -40, 63, -19, 50, -15, 43, -10,
    ];
    ribbon(c, wing, t, 0.4);
    c.fillStyle = grad(c.createLinearGradient(77, -123, 104, -10), [
      [0, theme("#ffbe2c", "#fff098")],
      [0.34, theme("#ff7617", "#ff9822")],
      [0.68, theme("#ff3e24", "#ff4924")],
      [1, theme("#dc2452", "#ee244f")],
    ]);
    c.fill();
    c.save();
    c.clip();
    if (year > 0.001) {
      c.save();
      c.globalAlpha *= year;
      c.fillStyle = grad(c.createLinearGradient(90, -125, 86, -1), [
        [0, theme("#ffd546", "#fff7ab")],
        [0.54, "#ffaa21"],
        [1, "#ff3a1e"],
      ]);
      c.fillRect(-4, -150, 152, 151);
      c.restore();
    }
    if (palette > 5) enamel(c, palette, true);
    ribbon(c, inset, t, 0.2);
    c.fillStyle = grad(c.createLinearGradient(100, -71, 82, -4), [
      [0, theme("#ffdd6d", "#fff5a8")],
      [0.65, "#ffb025"],
      [1, "#ff825a66"],
    ]);
    c.fill();
    ribbon(c, wing, t, 0.4);
    c.strokeStyle = grad(c.createLinearGradient(0, -111, 0, 0), [
      [0, "#ffffb8"],
      [0.62, "#ffd86170"],
      [1, "#fe363200"],
    ]);
    c.lineWidth = mini ? 4.5 : 2.1;
    c.stroke();
    c.restore();
    if (!mini) {
      glow(c, 113, -102 - up, 18, 24, 0.24, theme("#ff9d2f", "#ffd346"));
      spark(c, 98 + sway, -129 - up + 5 * cos(t * 2 + side), 3.2, 0.18, sunlight(), 0.94);
    }
    c.restore();
  }
}
function crystal(c, u, year, t, energy, mini) {
  const appear = ease(0.13, 0.84, u);
  if (appear < 0.001) return;
  c.save();
  const k = 1 + 0.023 * cos(t * 3.25) + energy * 0.07;
  c.translate(0, -36 - 27 * appear - 4 * year);
  c.scale(k * appear, k * appear);
  c.globalAlpha *= appear;
  glow(c, 0, 0, 58, 63, 0.83, theme("#ff9926", "#ffb71c"), 0.5);
  glow(c, 0, 1, 41, 49, 0.81, theme("#ff8220", "#ff8a10"));
  const shape = (w, h, bulge = 0.27) => {
    c.beginPath();
    c.moveTo(0, -h);
    c.bezierCurveTo(w * 0.14, -h * bulge, w * bulge, -h * 0.12, w, 0);
    c.bezierCurveTo(w * bulge, h * 0.12, w * 0.14, h * bulge, 0, h * 0.93);
    c.bezierCurveTo(-w * 0.14, h * bulge, -w * bulge, h * 0.12, -w, 0);
    c.bezierCurveTo(-w * bulge, -h * 0.12, -w * 0.14, -h * bulge, 0, -h);
    c.closePath();
  };
  const w = mini ? 39 : 34,
    h = mini ? 50 : 46;
  shape(w * 1.19, h * 1.21, 0.34);
  c.fillStyle = grad(c.createLinearGradient(0, -57, 0, 55), [
    [0, "#fff19d"],
    [0.35, "#ffb620"],
    [0.67, "#ffa01e"],
    [1, "#fff38b"],
  ]);
  c.fill();
  if (!mini) {
    c.save();
    c.rotate(pi / 4);
    shape(24 + 3 * year, 24 + 3 * year, 0.38);
    c.fillStyle = theme("#fff091", "#fff29e");
    c.fill();
    c.restore();
  }
  shape(w, h, 0.35);
  c.fillStyle = grad(c.createLinearGradient(-w, 8, w, -3), [
    [0, "#fff287"],
    [0.28, "#fffde7"],
    [0.62, "#ffffff"],
    [1, "#fff796"],
  ]);
  c.fill();
  c.save();
  c.clip();
  for (let i = 0; i < 4; i++) {
    const pts = [
        [0, -h],
        [w, 0],
        [0, h * 0.93],
        [-w, 0],
      ],
      col = i % 2 ? "#fff5a7" : "#ffffff";
    c.fillStyle = col;
    c.globalAlpha = appear * (i % 2 ? 0.69 : 0.95);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(...pts[i]);
    c.lineTo(...pts[i].map((v, j) => v + pts[(i + 1) % 4][j]));
    c.fill();
  }
  c.restore();
  glow(c, 0, 0, 27, 27, 0.9, "#ffffff", 0.52);
  if (energy > 0) {
    glow(c, 0, 0, 96, 9, 0.67 * energy, "#fffbc2");
    glow(c, 0, 0, 6, 106, 0.77 * energy, "#ffffff");
  }
  c.restore();
}
function cometPoint(side, v, width) {
  const rad = (1 - v) ** 0.81;
  const radius = width * (0.62 + 0.36 * sin(pi * v));
  const x = side * rad * radius * (0.94 + 0.32 * sin(pi * v));
  return [x, -67 - (1 - v) * 102 - 62 * sin(v * D + side * 0.26)];
}
function twin(c, p, t, half, front) {
  const split = ease(0.05, 0.467, p),
    glimmer = ease(0.004, 0.11, p) * (1 - ease(0.411, 0.499, p));
  const meadow = theme("#ff8d15", "#ffd55d");
  if (glimmer > 0.002) {
    for (const side of [-1, 1]) {
      const k = side === 1 ? 0.93 : 1;
      const v = clamp(split * k + ease(0.343, 0.455, p) * (1 - k));
      const start = Math.max(0, v - 0.39),
        width = Math.min(half * 0.96, 263);
      const curve = Array.from({ length: 34 }, (_, j) =>
        cometPoint(side, lerp(start, v, j / 33), width),
      );
      for (let i = 1; i < curve.length; i++) {
        const [x, y] = curve[i],
          a = i / 33;
        if (Math.abs(x) < 90 !== front) continue;
        const pts = [curve[i - 1], curve[i]];
        const opacity = glimmer * a * a;
        wire(c, pts, ember(), 9 * a, opacity * 0.17);
        wire(c, pts, meadow, 3.6 * a, opacity * 0.87);
        wire(c, pts, theme("#ffde72", "#fff9db"), 1.4 * a, opacity);
        if ((i + 1) % 3 === 0)
          dot(c, x + sin(i * 61) * 10, y + cos(i * 31) * 6, 1.75 * a, meadow, glimmer * a);
      }
      const [x, y] = curve[33];
      if (Math.abs(x) < 90 === front) {
        glow(c, x, y, 55, 55, 0.62 * glimmer, meadow, 0.23);
        gem(c, x, y, 10 + 4 * sin(v * pi), glimmer, side * (0.22 + t * 0.57), true);
        star(c, x, y, 8, theme("#fff9ad", "#ffffff"), glimmer, side * (0.22 + t * 0.57));
      }
    }
  }
  if (!front && p > 0.38) {
    const r = ease(0.383, 0.787, p),
      a = sin(pi * r);
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1;
      const path = Array.from({ length: 26 }, (_, j) => {
        const k = j / 25;
        return [sign * (42 + 130 * r) * sin(k * pi * 0.92), -8 - 93 * r * (1 - cos(k * pi))];
      });
      wire(c, path, meadow, 1.3, a * 0.47);
      for (let j = 0; j < 6; j++) {
        const [x, y] = path[j * 4 + 3];
        gem(c, x, y, 3 + (j % 3), a * 0.85);
      }
    }
  }
}
function sun(c, t, p, energy = 0, mini = false) {
  if (p <= 0) return;
  const reveal = ease(0.035, 0.57, p),
    intensity = ease(0.01, 0.12, p);
  const day = ease(0.4, 0.82, p);
  const pulse = sin(pi * ease(0.5, 0.958, p));
  const cx = 0,
    cy = -112,
    r = mini ? 152 : 150;
  const bright = theme("#e6810e", "#ffdc6a"),
    hot = theme("#ffa026", "#ffb338");
  const pos = (v, radius) => [cx + sin(v * D) * radius, cy - cos(v * D) * radius];
  c.save();
  c.globalAlpha *= intensity;
  if (!mini) {
    glow(c, cx, cy, 212, 154, 0.25 * day + 0.14 * energy, theme("#ffcd51", "#ff9b14"));
    glow(c, cx, cy, r + 11, r + 11, 0.35 * day, theme("#fdb831", "#ff7912"), 0.73);
    for (let i = 0; i < 48; i++) {
      const f = i / 48,
        visible = ease(f - 0.05, f + 0.026, reveal);
      if (visible <= 0) continue;
      const major = i % 4 === 0,
        rad = r + 4;
      const len =
        (major ? 13 : i % 2 === 0 ? 7 : 3.5) + pulse * (major ? 24 : 10) + sin(t * 2.25 + i) * 1.6;
      const [x, y] = pos(f, rad + len),
        [ax, ay] = pos(f - 0.0018, rad),
        [bx, by] = pos(f + 0.0018, rad);
      c.save();
      c.globalAlpha *= visible * (major ? 0.68 : 0.44) * (0.64 + 0.36 * day);
      c.fillStyle = bright;
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(x, y);
      c.lineTo(bx, by);
      c.fill();
      c.restore();
      if (major || i % 2 === 0) {
        c.save();
        c.globalAlpha *= visible * (0.58 + 0.42 * pulse);
        c.translate(...pos(f, r + 1));
        c.rotate(f * D);
        glow(c, 0, -3, major ? 12 : 6, major ? 33 : 19, major ? 0.53 : 0.26, hot);
        c.restore();
      }
    }
  }
  const circle = (radius, size, stroke, opacity, begin, end) => {
    if (end <= begin || opacity <= 0) return;
    c.save();
    c.globalAlpha *= clamp(opacity);
    c.strokeStyle = stroke;
    c.lineWidth = size;
    c.lineCap = "round";
    c.beginPath();
    c.arc(cx, cy, radius, begin * D - pi / 2, end * D - pi / 2);
    c.stroke();
    c.restore();
  };
  const gold = grad(c.createLinearGradient(-r, -236, r, 10), [
    [0, theme("#f5a614", "#ffe786")],
    [0.3, theme("#dc720f", "#f49b20")],
    [0.5, theme("#fdaf11", "#fff8a1")],
    [0.83, theme("#e97716", "#ff9939")],
    [1, theme("#ffbc27", "#fff284")],
  ]);
  circle(r, mini ? 10 : 7, hot, 0.12, 0, reveal);
  circle(r, mini ? 5.6 : 2.0, gold, 0.95, 0, reveal);
  if (!mini) {
    circle(r - 7, 1, bright, 0.44, 0, reveal);
    circle(r + 7, 0.65, hot, 0.3 + 0.34 * pulse, 0, reveal);
    circle(
      r,
      3.2,
      theme("#ffd556", "#fff9c3"),
      sin(pi * reveal),
      Math.max(0, reveal - 0.065),
      reveal,
    );
  }
  for (let j = 0; j < 12; j++) {
    const a = j / 12;
    const k = ease(a - 0.023, a + 0.038, reveal),
      jump = 1 - ease(a + 0.029, a + 0.154, reveal);
    const [x, y] = pos(a, r);
    const size =
      (j === 0 ? 10 : j % 3 === 0 ? 7.3 : 5.5) * (mini ? 1.47 : 1) + jump * 6 + pulse * 1.6;
    const lum = 0.92 + 0.08 * cos(t * 1.67 + j * 0.71);
    if (k < 0.005) continue;
    glow(c, x, y, size * 2.1, size * 2.1, 0.44 * k, hot);
    star(c, x, y, (size + 1.45) * k, theme("#dc6c0d", "#e88a18"), k * lum, a * D);
    star(c, x, y, size * k, theme("#ffbb1d", "#ffdf6a"), k, a * D);
    star(c, x, y, 0.67 * size * k, theme("#fff8c9", "#fffde1"), k, a * D);
  }
  if (reveal < 1) {
    const [x, y] = pos(reveal, r);
    const k = sin(pi * reveal) ** 0.42;
    glow(c, x, y, 45, 45, k, hot);
    gem(c, x, y, 13, k, pi * reveal);
  }
  c.restore();
}

function stardust(c, v, t, light, small = false) {
  const rise = ease(3, 4, v),
    sunrise = ease(4, 5, v);
  const active = rise * (1 - 0.54 * sunrise);
  if (active <= 0.001) return;
  const stars = [
    [-108, -168, 5.1],
    [-145, -99, 6.4],
    [-75, -203, 3.7],
    [62, -173, 6],
    [108, -145, 3.6],
    [149, -65, 4.7],
    [-109, -34, 3.3],
    [27, -214, 3],
  ];
  for (let [x, y, r] of stars) {
    const s = 0.8 + 0.19 * sin(t * 2.63 + x * 8.1);
    if (small && r < 4.7) continue;
    gem(
      c,
      x * (1 + 0.18 * sunrise),
      y + cos(t + y) * 3 - sunrise * 4,
      r * (small ? 1.56 : 1) * s * rise,
      active * s,
      0.05,
    );
  }
  if (small) return;
  for (let i = 0; i < Math.floor(23 * config.gold); i++) {
    const u = frac(t * (0.14 + 0.09 * hash(i)) + hash(i - 13));
    const x = (i % 2 ? 1 : -1) * (75 + 92 * hash(204 + i) + 37 * u) + sin(u * 4 + t * 2 + i) * 8;
    const y = -28 - (137 + 91 * hash(i + 78)) * u,
      opacity = active * sin(pi * u);
    if (i % 5 === 0) star(c, x, y, 3.5, sunlight(), opacity);
    else dot(c, x, y, 0.56 + hash(i + 15) * 1.3, i % 2 ? sunlight() : ember(), opacity);
  }
}

function enamel(c, level, outer) {
  const rose = clamp(level - 5),
    polar = clamp(level - 6),
    sunbird = clamp(level - 7);
  const coat = (a, colors) => {
    if (a <= 0.001) return;
    c.save();
    c.globalAlpha *= a;
    const g = c.createLinearGradient(outer ? 111 : -12, outer ? -126 : -202, outer ? 64 : 8, 0);
    c.fillStyle = grad(
      g,
      colors.map((color, i) => [i / (colors.length - 1), color]),
    );
    c.fillRect(-165, -240, 330, 245);
    c.restore();
  };
  coat(
    rose,
    outer
      ? [theme("#ffc035", "#fff197"), "#ff8338", "#fc3753", "#ba205c", "#ff6531"]
      : [theme("#ffda3c", "#fff59f"), "#ffb623", theme("#ff6125", "#ff7623"), "#ee293c", "#a92060"],
  );
  coat(
    polar,
    outer
      ? [theme("#00b7b0", "#8cfff1"), "#12d9d0", "#3181fd", "#8b46ef", "#5f42e5"]
      : [theme("#21bcd6", "#bafffd"), "#47c5fe", "#4e71f3", "#8f43eb", "#f455b6"],
  );
  coat(
    sunbird,
    outer
      ? [theme("#ffdb5f", "#fff9c7"), "#ffd04a", "#ff8d22", "#f8421b", "#b62747"]
      : [theme("#ffa514", "#ffed74"), "#ffb726", "#ff7c16", "#fb471d", "#f54c1b"],
  );
}
const amountOf = (v, k) => clamp(1 - Math.abs(v - k));
function withOpacity(c, op, draw) {
  if (op <= 0.001) return;
  c.save();
  c.globalAlpha *= clamp(op);
  draw();
  c.restore();
}
function jewel(c, x, y, r, body, tint, a) {
  if (r < 0.1 || a < 0.002) return;
  c.save();
  c.globalAlpha *= clamp(a);
  glow(c, x, y, r * 3.2, r * 3.2, 0.49, body);
  const g = grad(c.createRadialGradient(x - r * 0.38, y - r * 0.47, r * 0.04, x, y, 1.16 * r), [
    [0, "#fffce9"],
    [0.25, tint],
    [0.66, body],
    [0.98, theme("#a02152", "#b12543")],
  ]);
  dot(c, x, y, r, g);
  dot(c, x - r * 0.32, y - r * 0.44, r * 0.19, "#fffce5", 0.92);
  c.restore();
}
function lineTrail(c, points, base, tint, width, power) {
  if (points.length < 2 || power < 0.001) return;
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  for (let i = 1; i < points.length; i++) {
    const f = i / (points.length - 1);
    c.beginPath();
    c.moveTo(...points[i - 1]);
    c.lineTo(...points[i]);
    c.strokeStyle = base;
    c.lineWidth = width * f * 2.8;
    c.globalAlpha = clamp(power * 0.122 * f * f);
    c.stroke();
    c.lineWidth = width * f;
    c.globalAlpha = clamp(power * 0.69 * f);
    c.stroke();
    c.strokeStyle = tint;
    c.lineWidth = width * 0.43 * f;
    c.globalAlpha = clamp(power * f);
    c.stroke();
  }
  c.restore();
}
function orbit(c, alpha, t, moment, front, mini, unwind) {
  if (alpha < 0.001) return;
  const v = ease(0.04, 0.772, moment);
  const offset = -0.382 + 0.024 * cos(0.94 * t) + unwind * 0.36;
  const radius = (mini ? 201 : 216) * (1 + 0.12 * unwind),
    b = (mini ? 75 : 78) + unwind * 38;
  const pos = (u, a = 0, d = 0) => {
    const x = (radius + a) * cos(D * u),
      y = (b + a * 0.57) * sin(D * u);
    return [x * cos(offset) - y * sin(offset), -104 + x * sin(offset) + y * cos(offset) + d];
  };
  const phase = -0.5 + v;
  const bling = theme("#e55628", "#ff8941");
  const shine = theme("#ffac18", "#ffdf89");
  const roll = sin(pi * v);
  withOpacity(c, alpha, () => {
    const start = front ? 0 : -0.5,
      end = Math.min(front ? 0.5 : 0, phase);
    const limit = clamp((end - start) * 2);
    if (limit > 0) {
      const path = (add = 0, dy = 0) => {
        const pts = [];
        for (let j = 0; j <= 62; j++) pts.push(pos(lerp(start, end, j / 62), add, dy));
        return pts;
      };
      const ring = path();
      const g = grad(c.createLinearGradient(-radius, 0, radius, 0), [
        [0, theme("#eb4c2f", "#ff8865")],
        [0.19, theme("#ff7f09", "#ffcf60")],
        [0.43, theme("#ffb83a", "#fff5b6")],
        [0.7, theme("#ff790a", "#ffc14b")],
        [1, theme("#ee3053", "#ff626c")],
      ]);
      wire(c, ring, bling, mini ? 20 : 13, front ? 0.175 : 0.14);
      wire(c, ring, theme("#e94434", "#f0454b"), mini ? 13 : 5, front ? 0.9 : 0.76);
      wire(c, ring, g, mini ? 8.8 : 3.05, 0.99);
      if (!mini) {
        wire(c, ring, "#fff6b1", 1.2, front ? 0.93 : 0.57);
        wire(c, path(9, 0), theme("#ff6332", "#ff9958"), 0.95, 0.54);
        wire(c, path(-9, 1.5), theme("#ec5268", "#ffa45b"), 0.85, 0.5);
        for (let i = 0; i < 43; i++) {
          const arc = start + 0.5 * frac(i * 0.618 + sin(i + 1) * 0.006 + 0.013 * t);
          if (arc > end) continue;
          const [x, y] = pos(arc, lerp(-19, 20, hash(i + 1)), 3 * sin(t * 2 + i));
          dot(c, x, y, 0.45 + 0.86 * hash(i), i % 2 ? shine : bling, 0.76);
        }
      }
    }
    const sat = (loc, s, a) => {
      if (loc > phase || loc < start || loc > (front ? 0.5 : 0)) return;
      const [x, y] = pos(loc);
      jewel(
        c,
        x,
        y,
        s,
        theme("#e05223", "#fa462d"),
        theme("#ffc128", "#ffcd60"),
        a * ease(loc - 0.005, loc + 0.04, phase),
      );
    };
    if (front) sat(0.379 + 0.019 * sin(t * 0.57), mini ? 12 : 9, 1);
    else sat(-0.092 - 0.014 * cos(t * 0.66), mini ? 15 : 13, 1);
    if (!mini) {
      const track = [];
      for (let j = 0; j <= 24; j++) {
        const v = phase - 0.164 * (1 - j / 24);
        if (v >= start && v <= (front ? 0.5 : 0)) track.push(pos(v));
      }
      lineTrail(c, track, bling, "#fff4a6", 9, roll * alpha);
    }
    if (front === phase >= 0) {
      const [x, y] = pos(phase);
      const rad = (mini ? 10.5 : 6) + roll * 10;
      gem(c, x, y, rad, alpha, 0.18 + t * 0.17, true);
      dot(c, x, y, rad * 0.3, "#fffcee", alpha);
    }
    if (front && moment > 0.66) {
      const [x, y] = pos(0.05 + sin(t * 0.79) * 0.006);
      gem(c, x, y, mini ? 14 : 9.7, ease(0.66, 0.91, moment), 0.24);
    }
  });
}
function rainbow(c, a, b, x, y, colors) {
  return grad(
    c.createLinearGradient(a, b, x, y),
    colors.map((color, i) => [i / (colors.length - 1), color]),
  );
}
function aurora(c, op, t, lift, mini) {
  if (op < 0.003) return;
  const k = lift;
  withOpacity(c, op, () => {
    glow(c, 0, -132, 253, 150, 0.46, theme("#56a1ff", "#404df5"));
    glow(c, -112, -133, 97, 149, 0.34, theme("#27e0ba", "#3df0dc"));
    glow(c, 113, -135, 102, 149, 0.31, theme("#65b9ff", "#49b2ff"));
    if (!mini) {
      for (let j = 0; j < 2; j++) {
        const back = j === 0;
        const total = 99;
        const curve = (z) => {
          const x = z * 502 - 251;
          const y =
            -126 +
            38 * sin(9 * z + t * 0.55 + j * 1.6) +
            14 * sin(17 * z - t * 0.39 + j * 0.2) -
            j * 29 +
            62 * (1 - k);
          return [x, y];
        };
        const shade = back ? theme("#23cabb", "#30efab") : theme("#5d63dd", "#61c6ff");
        for (let i = 0; i < total; i++) {
          const z = i / total,
            [x, y] = curve(z),
            [nx, ny] = curve(z + 1 / total);
          const fade = sin(pi * z) ** 0.71;
          const h = (63 + 65 * hash(i + j * 99) + 14 * cos(t * 1.1 + i * 0.24)) * k;
          if (h <= 0.01) continue;
          const slant = 22 * sin(z * D + t * 0.23) + 11;
          const color = back ? theme("#6f4dff", "#7957fc") : theme("#457bee", "#6e42ed");
          const g = grad(c.createLinearGradient(x, y, x, y - h), [
            [0, alpha(shade, 0.42)],
            [0.17, alpha(shade, 0.34)],
            [0.56, alpha(color, 0.16)],
            [1, alpha(color, 0)],
          ]);
          c.save();
          c.globalAlpha *= fade * (0.52 + 0.46 * hash(i - 17)) * k;
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(nx + 0.6, ny);
          c.lineTo(nx + slant + 0.6, ny - h);
          c.lineTo(x + slant, y - h);
          c.closePath();
          c.fill();
          c.restore();
        }
        wire(
          c,
          Array.from({ length: 77 }, (_, i) => curve(0.035 + (0.93 * i) / 76)),
          shade,
          1.1,
          0.22 * k,
        );
      }
    }
    for (const side of [-1, 1]) {
      const w = sin(t * 1.36 + side) * 6;
      c.save();
      c.scale(side * (0.79 + 0.21 * k), 0.39 + 0.61 * k);
      c.translate(0, 3);
      const rim = [
        18,
        -6,
        108,
        1,
        174,
        -35,
        175,
        -98,
        176,
        -132,
        153,
        -165,
        167 + w,
        -204,
        120,
        -173,
        144,
        -118,
        108,
        -108,
        97,
        -143,
        119,
        -177,
        93 - w * 0.42,
        -217,
        105,
        -167,
        62,
        -158,
        54,
        -96,
        40,
        -57,
        42,
        -21,
        18,
        -6,
      ];
      const veil = rainbow(c, 100, -215, 135, -5, [
        theme("#009e9e", "#abfff5"),
        theme("#18cdb1", "#26ffbf"),
        "#08c5e9",
        "#2778fb",
        "#7335ef",
        "#af4bfe",
      ]);
      ribbon(c, rim, t, 1.1);
      c.fillStyle = veil;
      c.fill();
      c.save();
      c.clip();
      const tip = [
        61,
        -9,
        141,
        -38,
        175,
        -65,
        162 + w,
        -181,
        134,
        -129,
        181,
        -100,
        85,
        -60,
        55,
        -39,
        54,
        -25,
        61,
        -9,
      ];
      ribbon(c, tip, t, 1.8);
      c.fillStyle = rainbow(c, 157, -169, 85, -11, ["#c7ffeb", "#53e8ff", "#309bff", "#6a42f4"]);
      c.fill();
      const ray = [76, -50, 139, -145, 96, -148, 101, -209, 79, -156, 101, -119, 76, -50];
      ribbon(c, ray, t, 0.53);
      c.fillStyle = rainbow(c, 95, -207, 130, -40, ["#d8ffd6", "#83f8d9", "#4993ff"]);
      c.fill();
      glow(c, 130, -66, 69, 81, 0.61, theme("#5545d2", "#7a37f5"));
      ribbon(c, rim, t, 1.1);
      c.lineWidth = mini ? 5 : 2;
      c.strokeStyle = "#aefff786";
      c.stroke();
      c.restore();
      const arc = [
        41,
        -3,
        136,
        0,
        180,
        -27,
        191 + w,
        -89,
        149,
        -46,
        121,
        -43,
        94,
        -45,
        71,
        -33,
        63,
        -10,
        41,
        -3,
      ];
      ribbon(c, arc, t, 0.4);
      c.fillStyle = rainbow(c, 174, -77, 71, 2, [
        theme("#6ca2ff", "#95f9ff"),
        "#366df9",
        "#a353fc",
        "#ff5bfd",
      ]);
      c.fill();
      c.restore();
      if (!mini) {
        [
          [189, -147, 5.4],
          [120, -205, 4.2],
          [58, -219, 4],
          [211, -107, 3.8],
          [172, -36, 3.4],
        ].forEach(([x, y, r], i) => {
          const g = 0.9 + 0.1 * cos(t * 2.77 + i);
          const xx = side * (x + 3 * cos(t + i)),
            yy = y * k + 5 * sin(t * 1.3 + i);
          glow(c, xx, yy, 16, 16, 0.49, theme("#2ecee0", "#84ffe7"));
          star(c, xx, yy, g * r, theme("#00a3ad", "#d7fff3"), g);
        });
      }
    }
  });
}

function phoenix(c, v, t, k, flash, mini) {
  if (v < 0.001) return;
  const gold = theme("#ffaf18", "#ffde76");
  withOpacity(c, v, () => {
    glow(c, 0, -110, 271, 176, 0.42 + 0.31 * flash, theme("#ff9f2f", "#ec4d12"));
    const center = -109;
    for (let i = 0; i < (mini ? 14 : 36); i++) {
      const a = (i * D) / (mini ? 14 : 36);
      const r = mini ? 143 : 149;
      const d = r + (i % 3 === 0 ? 29 : 9) + 17 * flash;
      const pt = (r, a) => [r * sin(a), center - r * cos(a)];
      c.save();
      c.globalAlpha *= 0.36 + 0.31 * flash;
      const [x, y] = pt(d, a);
      c.fillStyle = grad(c.createLinearGradient(...pt(110, a), x, y), [
        [0, alpha(gold, 0.03)],
        [0.65, gold],
        [1, alpha(gold, 0.14)],
      ]);
      c.beginPath();
      c.moveTo(...pt(105, a - 0.048));
      c.lineTo(x, y);
      c.lineTo(...pt(105, a + 0.048));
      c.closePath();
      c.fill();
      c.restore();
    }
    c.save();
    c.beginPath();
    c.arc(0, center, 145, 0, D);
    c.strokeStyle = gold;
    c.globalAlpha *= 0.62;
    c.lineWidth = mini ? 5 : 1;
    c.stroke();
    c.restore();
    if (!mini) {
      const halo = ease(0.53, 0.92, k);
      for (const side of [-1, 1]) {
        const points = [];
        for (let i = 0; i < 5; i++) {
          const a = side * (0.195 + i * 0.227);
          const x = 161 * sin(a),
            y = center - 161 * cos(a);
          points.push([x, y]);
          gem(c, x, y, (i % 2 ? 4.8 : 2.3) * halo, halo, 0.17 * side);
        }
        wire(c, points, gold, 0.9, 0.49 * halo);
      }
    }
    const feathers = [
      [53, -37, 100, -123, 201, -135, 277, -222, 244, -95, 151, -81, 53, -37],
      [58, -24, 118, -96, 188, -88, 270, -154, 219, -58, 126, -45, 58, -24],
      [51, -16, 110, -59, 189, -47, 251, -86, 183, -17, 106, -24, 51, -16],
      [40, -10, 100, -31, 155, -17, 219, -39, 157, 7, 93, -9, 40, -10],
      [24, -4, 91, -15, 108, 1, 171, -7, 121, 17, 61, 5, 24, -4],
    ];
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      for (let j = 0; j < feathers.length; j++) {
        const [x, y, x1, y1, x2, y2, ex, ey, x3, y3, x4, y4] = feathers[j];
        const pose = ease(0.035 + 0.063 * j, 0.739 + 0.055 * j, k);
        if (pose < 0.002) continue;
        c.save();
        c.translate(58, -28);
        c.rotate(-0.68 * (1 - pose) + 0.012 * cos(t * 1.67 + j * 0.55) - 0.038 * flash);
        c.scale(0.12 + 0.88 * pose, 0.55 + 0.45 * pose);
        c.translate(-58, 28);
        const ty = ey + sin(t * 1.97 + j * 0.82) * 2.7 + 3.2 * cos(t * 1.2 + j * 0.6);
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x1, y1, x2, y2, ex, ty);
        c.bezierCurveTo(x3, y3, x4, y4, x, y);
        c.closePath();
        c.fillStyle = rainbow(c, 77, y - 4, ex, ty, [
          theme("#bd2b30", "#df3036"),
          "#fc4825",
          "#ff8117",
          "#ffc23d",
          theme("#ffc550", "#fffab6"),
        ]);
        c.fill();
        c.save();
        c.clip();
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo((x1 + x4) * 0.5, (y1 + y4) * 0.5, (x2 + x3) * 0.5, (y2 + y3) * 0.5, ex, ty);
        c.lineTo(ex + 10, ty - 120);
        c.lineTo(x1 - 45, y1 - 90);
        c.closePath();
        c.fillStyle = rainbow(c, x, y, ex, ty, [
          "#ff5316",
          "#ffac13",
          "#ffe362",
          theme("#ffcc23", "#fffed5"),
        ]);
        c.fill();
        glow(c, ex - 14, ty + 18, 77, 71, 0.37 + flash * 0.56, theme("#fff287", "#fff9c5"));
        c.restore();
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x1, y1, x2, y2, ex, ty);
        c.strokeStyle = theme("#ffb328", "#fff5ab");
        c.lineWidth = mini ? 3.2 : 1.25;
        c.stroke();
        c.restore();
      }
      if (!mini) {
        const gleam = ease(0.22, 0.88, k);
        for (let j = 0; j < 8; j++) {
          const h = frac(t * 0.21 + hash(j)),
            x = 147 + hash(j + 82) * 127 + 15 * h,
            y = -57 - 150 * h + 18 * cos(j * 0.77);
          gem(c, x, y, (j % 3 === 0 ? 4.8 : 1.9) * sin(pi * h) * gleam, gleam * 0.85);
        }
      }
      c.restore();
    }
    const tilt = ease(0.41, 0.93, k);
    const crown = tilt * (mini ? 16 : 13 + 1.3 * cos(t * 2.7) + flash * 6);
    if (crown > 0.01) {
      const cy = -266;
      glow(c, 0, cy, 41, 31, 0.6 * tilt, theme("#ffb921", "#ffc839"));
      star(c, 0, cy, crown * 0.8, theme("#e85c14", "#ffc332"), tilt, pi / 4);
      star(c, 0, cy, crown, theme("#ffad0a", "#ffec84"), tilt);
      star(c, 0, cy, crown * 0.66, theme("#fffeeb", "#fffff0"), tilt);
    }
  });
}
function burst(c, n, p, t) {
  if (n < 100 || !milestones.includes(n)) return;
  const v = ease(n === 365 ? 0.52 : 0.36, n === 365 ? 0.985 : 0.916, p);
  if (v <= 0 || v >= 1) return;
  const mix = sin(pi * v),
    polar = n === 200;
  for (let i = 0; i < Math.round((n === 365 ? 39 : 20) * config.gold); i++) {
    const a = (0.05 + 0.9 * hash(i + 23)) * pi;
    const dir = i % 2 === 1 ? -1 : 1;
    const r = 120 + v * (77 + 82 * hash(i * 0.87));
    const x = dir * (r * cos(a) + 8 * sin(t * 1.7 + i)),
      y = -49 - sin(a) * r * (0.64 + 0.39 * hash(i + 17)) + v * v * 56;
    const color = polar
      ? i % 2
        ? theme("#13bbb2", "#68ffe1")
        : theme("#704bfb", "#97a9ff")
      : sunlight();
    const s = (1.6 + hash(i + 43) * 2.1) * mix;
    if (i % 3 === 0) star(c, x, y, s * 1.67, color, mix, 0.25 * sin(i));
    else if (i % 2 === 0) dot(c, x, y, s * 0.61, color, mix);
    else spark(c, x, y, s * 0.97, -cos(a) * dir * 0.8, color, mix);
  }
}
function lay(c, n, k, t, st, mini = false, compact = false, half = 260) {
  const level = st.v,
    newer = ease(5, 6, level);
  const orbitAmount = amountOf(level, 6),
    aur = amountOf(level, 7),
    bird = amountOf(level, 8);
  const flameSize = 1 - 0.058 * orbitAmount - 0.092 * aur - 0.079 * bird;
  const rise = clamp(level - 6),
    sunbird = n === 365 ? ease(0.16, 0.89, k) : bird;
  const isBig = !mini && !compact;
  const warmth = ease(3, 4, level);
  if (mini) {
    glow(
      c,
      0,
      -95,
      144,
      139,
      [0.22, 0.26, 0.41, 0.45, 0.55, 0.65, 0.65, 0.5, 0.7][Math.round(level)],
      theme("#ffb92e", "#ff790e"),
    );
    glow(c, 0, -28, 73, 49, 0.4, theme("#ffbc35", "#ff651f"));
  } else {
    if (warmth > 0 && isBig) {
      glow(c, 0, -106, 292, 159, warmth * 0.22 * (1 - aur), theme("#ff925c", "#c03729"));
      glow(c, 0, -132, 218, 154, warmth * 0.11, theme("#ff6289", "#ed3567"));
    }
    haze(c, Math.min(3, level), t, st.scale, st.light, compact);
  }
  if (n >= 60 && level < 7) {
    const solar = level <= 5 ? 1 : lerp(1, 0.24, newer) * clamp(7 - level);
    withOpacity(c, solar, () => sun(c, t, n === 60 ? k : 1, st.light, mini));
  }
  if (!mini) {
    if (warmth < 1) drift(c, Math.min(3, level), t, st.scale * (1 - warmth), compact);
    withOpacity(c, 1 - 0.86 * rise, () => stardust(c, Math.min(level, 5), t, st.light, compact));
  }
  const cursor = n === 100 ? k : 1;
  const orbitOpacity = n === 100 ? ease(0.005, 0.21, k) : orbitAmount;
  if (orbitOpacity) orbit(c, orbitOpacity, t, cursor, false, mini, rise);
  if (aur > 0) aurora(c, aur, t, rise, mini);
  if (n >= 365 && sunbird > 0) phoenix(c, sunbird, t, sunbird, st.light, mini);
  if (isBig) {
    if (n === 45) twin(c, k, t, half, false);
    if (n === 7 || n === 30) sky(c, n, k, t);
    if (n < 100) scatter(c, n, st);
    else burst(c, n, k, t);
  }
  fire(c, st.a, st.b, st.u, t, flameSize * st.scale * (mini ? 1 : config.size), st.light, mini);
  if (orbitOpacity) orbit(c, orbitOpacity, t, cursor, true, mini, rise);
  if (isBig) {
    if (n === 45) twin(c, k, t, half, true);
    if (!st.special) catchLight(c, n, k);
    if (n < 45) touch(c, n, k, st);
  }
  if (mini && (level === 3 || level === 4)) {
    gem(c, -88, -155, 8, 1, 0.12);
    gem(c, 77, -183, 9, 0.95, -0.1);
  }
}
function still(n) {
  const a = grade(n);
  return { a, b: a, u: 1, v: a, light: 0, scale: 1, first: a === 0, wave: 1, pulse: 0 };
}
function mini(canvas, i) {
  paint(canvas, (c, w, h) => {
    const wide = i >= 6;
    const s = Math.min(w / (i === 8 ? 606 : wide ? 465 : 342), h / (wide ? 360 : 363));
    const n = levels[i];
    c.save();
    c.translate(w / 2, h * 0.5 + s * 104);
    c.scale(s, s);
    if (wide && w / h < 1.4) c.scale(1, Math.min(1.28, h / (308 * s)));
    lay(c, n, 1, 0.63, still(n), true, true);
    c.restore();
    mask(c, w, h);
  });
}

export { seconds, grade, levels };
export function drawStreak(canvas, n, p, elapsed, dark, compact) {
  night = dark;
  if (compact) {
    mini(canvas, grade(n));
    return 1;
  }
  const st = spec(n, p),
    t = p * seconds(n) + 0.51 + elapsed;
  paint(canvas, (c, w, h) => {
    const viewWidth = lerp(394, 489, ease(5, 6, st.v)) + 160 * ease(7, 8, st.v);
    const zoom = Math.min(w / viewWidth, h / lerp(311, 383, ease(1, 5, st.v)));
    c.save();
    c.translate(w / 2, h * 0.79);
    c.scale(zoom, zoom);
    lay(c, n, p, t, st, false, false, w / (2 * zoom));
    c.restore();
    mask(c, w, h);
  });
  return st.fade;
}
