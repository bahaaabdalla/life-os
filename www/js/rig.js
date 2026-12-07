// محرك أنيميشن التمارين: مجسم بمفاصل، بيتحرك بين أوضاع (keyframes).
// الزوايا كلها بالدرجات ومطلقة: 0 = لتحت، 90 = لقدام (يمين)، 180 = لفوق، 270 = لورا (شمال).
// view: 'side' (جانبي، المجسم باصص يمين) أو 'front' (قدامي / من فوق لتمارين النوم على البطن).

const L = { torso: 50, neck: 6, head: 10.5, upper: 27, fore: 25, thigh: 35, shin: 34, foot: 10 };
const GROUND = 188;
const W = 240;

const rad = (d) => (d * Math.PI) / 180;
const step = (p, ang, len) => ({ x: p.x + Math.sin(rad(ang)) * len, y: p.y + Math.cos(rad(ang)) * len });

export const BASE = {
  view: 'side', t: 180, bend: 0, h: 0, hx: 0,
  a1: 8, f1: 14, a2: -6, f2: 4,
  l1: 2, s1: 0, l2: -3, s2: -2,
  ft1: null, ft2: null,
};

/** يحسب نقط المفاصل لوضع معين */
export function solve(pose, opts = {}) {
  const p = { ...BASE, ...pose };
  const front = p.view === 'front';
  const hip = { x: 0, y: 0 };
  const neck = step(hip, p.t, L.torso);
  // انحناء العمود: نقطة تحكم عمودية على الجذع
  const mid = { x: (hip.x + neck.x) / 2, y: (hip.y + neck.y) / 2 };
  const back = p.t + 90; // ناحية ضهر المجسم (للواقف = شمال)
  const ctrl = step(mid, back, p.bend * 14); // bend موجب = ضهر مقوّس لورا (زي القطة)
  const sh = step(neck, p.t + 180, 4); // الكتف تحت الرقبة بشوية
  const headC = step(step(neck, p.t + p.h, L.neck + L.head), back, p.hx); // hx موجب = الراس لورا (سحب الدقن)

  const shOff = front ? 15 : 0;
  const hipOff = front ? 8 : 0;
  const side = (pt, ang, off) => step(pt, ang + 90, off);
  const shR = side(sh, p.t - 180, shOff), shL = side(sh, p.t - 180, -shOff);
  const hipR = side(hip, p.t - 180, hipOff), hipL = side(hip, p.t - 180, -hipOff);

  const limb = (root, a, b, la, lb) => { const j = step(root, a, la); return [root, j, step(j, b, lb)]; };
  const arm1 = limb(front ? shR : sh, p.a1, p.f1, L.upper, L.fore);
  const arm2 = limb(front ? shL : sh, p.a2, p.f2, L.upper, L.fore);
  const leg1 = limb(front ? hipR : hip, p.l1, p.s1, L.thigh, L.shin);
  const leg2 = limb(front ? hipL : hip, p.l2, p.s2, L.thigh, L.shin);
  const foot = (leg, s, ft) => (front ? null : step(leg[2], ft != null ? ft : s + 90, L.foot));
  const toe1 = foot(leg1, p.s1, p.ft1), toe2 = foot(leg2, p.s2, p.ft2);

  const pts = { hip, neck, ctrl, headC, sh, arm1, arm2, leg1, leg2, toe1, toe2, front };

  // نثبت الوضع على الأرض أو على الكرسي
  const all = [hip, neck, ...arm1, ...arm2, ...leg1, ...leg2, toe1, toe2, { x: headC.x, y: headC.y + L.head }].filter(Boolean);
  let dy;
  if (opts.anchorHipY != null) dy = opts.anchorHipY - hip.y;
  else if (opts.top) dy = 24 - Math.min(...all.map((q) => q.y)) + (opts.topPad || 0);
  else dy = GROUND - Math.max(...all.map((q) => q.y));
  const dx = (opts.hipX ?? W / 2) - hip.x;
  const move = (q) => q && ({ x: q.x + dx, y: q.y + dy });
  for (const k of Object.keys(pts)) {
    const v = pts[k];
    if (Array.isArray(v)) pts[k] = v.map(move);
    else if (v && typeof v === 'object' && 'x' in v) pts[k] = move(v);
  }
  return pts;
}

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function blend(A, B, t) {
  const a = { ...BASE, ...A }, b = { ...BASE, ...B };
  const out = { view: a.view };
  for (const k of Object.keys(BASE)) {
    if (k === 'view') continue;
    const va = a[k], vb = b[k];
    if (va == null || vb == null) { out[k] = t < 0.5 ? va : vb; continue; }
    out[k] = lerp(va, vb, t);
  }
  return out;
}

const FOCUS_COLOR = '#E8463A';

function focusPoint(pts, focus) {
  const along = (f) => ({ x: lerp(pts.hip.x, pts.neck.x, f), y: lerp(pts.hip.y, pts.neck.y, f) });
  switch (focus) {
    case 'neck': return { ...pts.neck };
    case 'shoulders': return { ...pts.sh };
    case 'upperBack': return along(0.75);
    case 'chest': return along(0.72);
    case 'core': return along(0.35);
    case 'lowerBack': return along(0.2);
    case 'glutes': return { ...pts.hip };
    case 'legs': return { x: lerp(pts.leg1[0].x, pts.leg1[1].x, 0.55), y: lerp(pts.leg1[0].y, pts.leg1[1].y, 0.55) };
    case 'calves': return { x: lerp(pts.leg1[1].x, pts.leg1[2].x, 0.4), y: lerp(pts.leg1[1].y, pts.leg1[2].y, 0.4) };
    case 'arms': return { x: lerp(pts.arm1[0].x, pts.arm1[1].x, 0.6), y: lerp(pts.arm1[0].y, pts.arm1[1].y, 0.6) };
    case 'hips': return { ...pts.hip };
    default: return null;
  }
}

function propsSvg(props = []) {
  const out = [];
  for (const pr of props) {
    if (pr === 'mat') out.push(`<rect x="22" y="${GROUND}" width="196" height="5" rx="2" fill="#CFE8F7"/>`);
    if (pr === 'wall') out.push(`<rect x="70" y="30" width="7" height="${GROUND - 30}" fill="#DCE7EF"/>`);
    if (pr === 'wallR') out.push(`<rect x="196" y="30" width="7" height="${GROUND - 30}" fill="#DCE7EF"/>`);
    if (pr === 'doorL') out.push(`<rect x="92" y="26" width="7" height="${GROUND - 26}" fill="#DCE7EF"/><rect x="60" y="26" width="39" height="6" fill="#DCE7EF"/>`);
    if (pr === 'door') out.push(`<rect x="150" y="26" width="7" height="${GROUND - 26}" fill="#DCE7EF"/><rect x="150" y="26" width="40" height="6" fill="#DCE7EF"/>`);
    if (pr === 'chair') out.push(`<path d="M86 ${GROUND - 36} h44 M90 ${GROUND - 36} v36 M126 ${GROUND - 36} v36 M90 ${GROUND - 36} v-40" stroke="#C5D6E2" stroke-width="5" stroke-linecap="round" fill="none"/>`);
    if (pr === 'chairLow') out.push(`<path d="M70 ${GROUND - 36} h46 M74 ${GROUND - 36} v36 M112 ${GROUND - 36} v36" stroke="#C5D6E2" stroke-width="5" stroke-linecap="round" fill="none"/>`);
    if (pr === 'table') out.push(`<path d="M150 ${GROUND - 70} h70 M156 ${GROUND - 70} v70 M214 ${GROUND - 70} v70" stroke="#C5D6E2" stroke-width="5" stroke-linecap="round" fill="none"/>`);
    if (pr === 'step') out.push(`<rect x="132" y="${GROUND - 26}" width="70" height="26" fill="#DCE7EF"/>`);
  }
  return out.join('');
}

const seg = (pts, color, w) => `<polyline points="${pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** يرسم وضع واحد كـ SVG (أجزاء جوه <g>) */
export function drawPose(pose, anim = {}) {
  const pts = solve(pose, anim.solve || {});
  const near = '#1A6FB0', far = '#8CC8EE';
  const limbW = 8.5;
  let s = '';
  // الأطراف البعيدة الأول
  if (!pts.front) {
    s += seg(pts.leg2.concat(pts.toe2 ? [pts.toe2] : []), far, limbW);
    s += seg(pts.arm2, far, limbW - 1);
  }
  // الجذع
  s += `<path d="M${pts.hip.x.toFixed(1)} ${pts.hip.y.toFixed(1)} Q${pts.ctrl.x.toFixed(1)} ${pts.ctrl.y.toFixed(1)} ${pts.neck.x.toFixed(1)} ${pts.neck.y.toFixed(1)}" fill="none" stroke="${near}" stroke-width="${pts.front ? 22 : 15}" stroke-linecap="round"/>`;
  if (pts.front) {
    s += seg(pts.leg2, near, limbW + 1) + seg(pts.leg1, near, limbW + 1);
    s += seg(pts.arm2, near, limbW) + seg(pts.arm1, near, limbW);
  } else {
    s += seg(pts.leg1.concat(pts.toe1 ? [pts.toe1] : []), near, limbW);
  }
  s += `<circle cx="${pts.headC.x.toFixed(1)}" cy="${pts.headC.y.toFixed(1)}" r="${L.head}" fill="${near}"/>`;
  if (!pts.front) s += seg(pts.arm1, near, limbW - 0.5);
  const fp = anim.focus ? focusPoint(pts, anim.focus) : null;
  if (fp) s += `<circle cx="${fp.x.toFixed(1)}" cy="${fp.y.toFixed(1)}" r="7" fill="${FOCUS_COLOR}" opacity=".9"/><circle cx="${fp.x.toFixed(1)}" cy="${fp.y.toFixed(1)}" r="13" fill="${FOCUS_COLOR}" opacity=".18"/>`;
  return s;
}

/** بيشغّل أنيميشن تمرين جوه عنصر. يرجع دالة إيقاف. */
export function playExercise(el, anim, { size = '100%', paused = false } = {}) {
  if (!anim || !anim.keys || !anim.keys.length) { el.innerHTML = ''; return () => {}; }
  el.innerHTML = `<svg viewBox="0 0 ${W} 200" width="${size}" role="img" aria-label="أنيميشن التمرين" style="display:block;max-width:100%">
    <line x1="10" y1="${GROUND + 0.5}" x2="230" y2="${GROUND + 0.5}" stroke="#E3EAF0" stroke-width="1.5"/>
    ${propsSvg(anim.props)}<g class="fig"></g></svg>`;
  const g = el.querySelector('.fig');
  const keys = anim.keys;
  const tempo = anim.tempo || 1100;
  const hold = anim.hold ?? 350;
  const n = keys.length;
  let raf = 0, start = performance.now(), stopped = false;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = (now) => {
    if (stopped) return;
    const cyc = tempo + hold;
    const total = cyc * n;
    const tt = (now - start) % total;
    const i = Math.floor(tt / cyc);
    const local = tt - i * cyc;
    const a = keys[i], b = keys[(i + 1) % n];
    const t = local < hold ? 0 : ease(Math.min(1, (local - hold) / tempo));
    g.innerHTML = drawPose(n === 1 ? a : blend(a, b, t), anim);
    raf = requestAnimationFrame(frame);
  };
  if (paused || reduce) g.innerHTML = drawPose(keys[Math.min(1, n - 1)], anim);
  else raf = requestAnimationFrame(frame);
  return () => { stopped = true; cancelAnimationFrame(raf); };
}

/** صورة ثابتة صغيرة (للقوايم) */
export function thumbSvg(anim) {
  if (!anim) return '';
  const k = anim.keys[Math.min(1, anim.keys.length - 1)];
  return `<svg viewBox="0 0 ${W} 200" aria-hidden="true"><line x1="10" y1="${GROUND + 0.5}" x2="230" y2="${GROUND + 0.5}" stroke="#E3EAF0" stroke-width="2"/>${propsSvg(anim.props)}<g>${drawPose(k, anim)}</g></svg>`;
}
