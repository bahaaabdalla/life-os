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

export function propsSvg(props = []) {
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

// ——— المانيكان: أجسام بحجم وظل، ومفاصل كروية، والعضلة الشغالة منوّرة بالأحمر ———
const SKIN = { near: '#B4C6D5', nearDark: '#93AABE', far: '#D7E1E9', farDark: '#C3D1DC', joint: '#8AA2B6', line: 'rgba(19,40,60,.18)' };
const MUSCLE = '#E0484B';
const TORSO_FOCI = ['upperBack', 'chest', 'core', 'lowerBack', 'glutes'];
const f1 = (n) => n.toFixed(1);
const unit = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l, l }; };
const off = (p, n, d) => ({ x: p.x + n.x * d, y: p.y + n.y * d });

/** جزء من الجسم: كبسولة مسحوبة (أعرض من ناحية ورفيعة من التانية) + لمعة وظل تدي إحساس أسطواني */
function capsule(a, b, ra, rb, fill, shade = true, extra = '') {
  const u = unit(a, b);
  const n = { x: -u.y, y: u.x };
  const p1 = off(a, n, ra), p2 = off(b, n, rb), p3 = off(b, n, -rb), p4 = off(a, n, -ra);
  let s = `<path d="M${f1(p1.x)} ${f1(p1.y)}L${f1(p2.x)} ${f1(p2.y)}L${f1(p3.x)} ${f1(p3.y)}L${f1(p4.x)} ${f1(p4.y)}Z" fill="${fill}"${extra}/>`
    + `<circle cx="${f1(a.x)}" cy="${f1(a.y)}" r="${f1(ra)}" fill="${fill}"${extra}/><circle cx="${f1(b.x)}" cy="${f1(b.y)}" r="${f1(rb)}" fill="${fill}"${extra}/>`;
  if (shade) {
    // الضوء جاي من فوق-شمال: اللمعة على الناحية اللي الـ normal بتاعها بيبص لفوق
    const lightSide = (n.y < 0 || (n.y === 0 && n.x < 0)) ? 1 : -1;
    const h1 = off(a, n, ra * 0.42 * lightSide), h2 = off(b, n, rb * 0.42 * lightSide);
    const d1 = off(a, n, -ra * 0.55 * lightSide), d2 = off(b, n, -rb * 0.55 * lightSide);
    s += `<line x1="${f1(d1.x)}" y1="${f1(d1.y)}" x2="${f1(d2.x)}" y2="${f1(d2.y)}" stroke="#0E2236" stroke-opacity=".10" stroke-width="${f1(Math.min(ra, rb) * 0.7)}" stroke-linecap="round"/>`;
    s += `<line x1="${f1(h1.x)}" y1="${f1(h1.y)}" x2="${f1(h2.x)}" y2="${f1(h2.y)}" stroke="#fff" stroke-opacity=".45" stroke-width="${f1(Math.min(ra, rb) * 0.45)}" stroke-linecap="round"/>`;
  }
  return s;
}
const ellipse = (c, rx, ry, angDeg, fill, extra = '') => `<ellipse cx="${f1(c.x)}" cy="${f1(c.y)}" rx="${f1(rx)}" ry="${f1(ry)}" transform="rotate(${f1(angDeg)} ${f1(c.x)} ${f1(c.y)})" fill="${fill}"${extra}/>`;
const joint = (p, r, fill) => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(r)}" fill="${fill}"/><circle cx="${f1(p.x - r * 0.3)}" cy="${f1(p.y - r * 0.3)}" r="${f1(r * 0.35)}" fill="#fff" fill-opacity=".35"/>`;
const glow = (inner) => `<g opacity=".9">${inner}</g>`;

/** نقطة على منحنى العمود الفقري (من الحوض t=0 للرقبة t=1) واتجاهه */
function spineAt(pts, t) {
  const { hip: a, ctrl: c, neck: b } = pts;
  const m = 1 - t;
  const p = { x: m * m * a.x + 2 * m * t * c.x + t * t * b.x, y: m * m * a.y + 2 * m * t * c.y + t * t * b.y };
  const d = { x: 2 * m * (c.x - a.x) + 2 * t * (b.x - c.x), y: 2 * m * (c.y - a.y) + 2 * t * (b.y - c.y) };
  const ang = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  const l = Math.hypot(d.x, d.y) || 1;
  // normal ناحية الضهر (في الجانبي المجسم باصص يمين، الضهر على الشمال)
  const backN = { x: d.y / l, y: -d.x / l };
  return { p, ang, backN };
}

function limbShapes(limb, toe, kind, col, colDark) {
  const [root, mid, end] = limb;
  let s = '';
  if (kind === 'leg') {
    s += capsule(root, mid, 8.2, 6.2, col);
    s += capsule(mid, end, 6.0, 4.2, col);
    if (toe) s += capsule(end, toe, 4.0, 2.8, colDark, false);
    s += joint(mid, 4.6, colDark);
  } else {
    s += capsule(root, mid, 5.6, 4.4, col);
    s += capsule(mid, end, 4.2, 3.2, col);
    s += `<circle cx="${f1(end.x)}" cy="${f1(end.y)}" r="4.2" fill="${colDark}"/>`;
    s += joint(mid, 3.4, colDark);
  }
  return s;
}

function torsoShapes(pts, col, colDark) {
  const front = pts.front;
  const pel = spineAt(pts, 0.06), abd = spineAt(pts, 0.38), ch = spineAt(pts, 0.7);
  let s = '';
  if (front) {
    s += ellipse(pel.p, 12, 15, pel.ang, colDark);
    s += capsule(spineAt(pts, 0.12).p, spineAt(pts, 0.6).p, 13, 15.5, col);
    s += ellipse(ch.p, 16, 19, ch.ang, col);
    s += ellipse(off(ch.p, { x: 0, y: -1 }, 3), 9, 13, ch.ang, '#fff', ' fill-opacity=".22"');
  } else {
    s += ellipse(off(pel.p, pel.backN, 1.5), 11.5, 10.5, pel.ang, colDark);
    s += capsule(spineAt(pts, 0.14).p, spineAt(pts, 0.58).p, 9.2, 10.4, col);
    s += ellipse(off(ch.p, ch.backN, 0.5), 16.5, 12.5, ch.ang, col);
    s += ellipse(off(ch.p, ch.backN, -3), 10, 5, ch.ang, '#fff', ' fill-opacity=".25"');
    // خط العمود الفقري الخفيف على الضهر
    const sp1 = off(spineAt(pts, 0.15).p, spineAt(pts, 0.15).backN, 8.5), sp2 = off(spineAt(pts, 0.82).p, spineAt(pts, 0.82).backN, 10.5);
    s += `<path d="M${f1(sp1.x)} ${f1(sp1.y)}L${f1(sp2.x)} ${f1(sp2.y)}" stroke="${SKIN.line}" stroke-width="1.2" stroke-linecap="round" fill="none"/>`;
  }
  return { s, pel, abd, ch };
}

function headShapes(pts, col) {
  const neckBase = pts.neck;
  const u = unit(neckBase, pts.headC);
  const headAng = (Math.atan2(u.y, u.x) * 180) / Math.PI + 90;
  let s = capsule(neckBase, off(neckBase, u, 9), 4.6, 4.2, col, false);
  s += ellipse(pts.headC, pts.front ? 9.5 : 10, 11.5, headAng, col);
  if (!pts.front) {
    // الوش لقدام (يمين المجسم): أنف وفك بسيط، والودن عشان يبان اتجاه الراس
    const n = { x: -u.y, y: u.x }; // عمودي على اتجاه الرقبة
    const faceN = n.x > 0 ? n : { x: -n.x, y: -n.y };
    const nose = off(off(pts.headC, faceN, 10.2), u, -1);
    s += `<circle cx="${f1(nose.x)}" cy="${f1(nose.y)}" r="2.2" fill="${col}"/>`;
    const ear = off(pts.headC, faceN, -1.5);
    s += `<ellipse cx="${f1(ear.x)}" cy="${f1(ear.y)}" rx="2" ry="3" transform="rotate(${f1(headAng)} ${f1(ear.x)} ${f1(ear.y)})" fill="${SKIN.nearDark}"/>`;
  }
  s += `<ellipse cx="${f1(pts.headC.x - 3)}" cy="${f1(pts.headC.y - 4)}" rx="3.5" ry="4.5" fill="#fff" fill-opacity=".35"/>`;
  return s;
}

/** العضلة الشغالة: شكل أحمر على الجزء الصح من الجسم */
function muscleShapes(pts, focus, parts) {
  if (!focus) return '';
  const { pel, abd, ch } = parts;
  const front = pts.front;
  const leg = pts.leg1, arm = pts.arm1;
  const lerpP = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const fwd = (sp, d) => off(sp.p, sp.backN, -d), bck = (sp, d) => off(sp.p, sp.backN, d);
  switch (focus) {
    case 'neck': return glow(capsule(pts.neck, off(pts.neck, unit(pts.neck, pts.headC), 8), 4.2, 3.8, MUSCLE, false));
    case 'shoulders': return glow(`<circle cx="${f1(pts.arm1[0].x)}" cy="${f1(pts.arm1[0].y)}" r="6.5" fill="${MUSCLE}"/>`);
    case 'upperBack': return glow(front ? ellipse(off(ch.p, { x: 0, y: -1 }, 4), 13, 7, ch.ang + 90, MUSCLE) : ellipse(bck(ch, 6), 12, 6, ch.ang, MUSCLE));
    case 'chest': return glow(front ? ellipse(off(ch.p, { x: 0, y: -1 }, 5), 12, 6, ch.ang + 90, MUSCLE) : ellipse(fwd(ch, 6), 9, 5.5, ch.ang, MUSCLE));
    case 'core': return glow(front ? capsule(spineAt(pts, 0.18).p, spineAt(pts, 0.56).p, 7, 8, MUSCLE, false) : capsule(fwd(spineAt(pts, 0.18), 5), fwd(spineAt(pts, 0.56), 5.5), 4.5, 5, MUSCLE, false));
    case 'lowerBack': return glow(front ? capsule(spineAt(pts, 0.1).p, spineAt(pts, 0.36).p, 8, 8, MUSCLE, false) : capsule(bck(spineAt(pts, 0.12), 5), bck(spineAt(pts, 0.4), 5.5), 4.5, 4.8, MUSCLE, false));
    case 'glutes': return glow(front ? ellipse(pel.p, 10, 9, pel.ang, MUSCLE) : ellipse(bck(pel, 4), 8, 7.5, pel.ang, MUSCLE));
    case 'hips': {
      if (front) return glow(ellipse(pel.p, 9, 8, pel.ang, MUSCLE));
      // عضلة الحوض الأمامية (iliopsoas) في الرجل اللي راجعة لورا، وهي اللي بتتشد
      const back = pts.leg2[1].x < pts.leg1[1].x ? pts.leg2 : pts.leg1;
      return glow(capsule(fwd(pel, 3), lerpP(back[0], back[1], 0.45), 4.6, 4.2, MUSCLE, false));
    }
    case 'legs': return glow(capsule(lerpP(leg[0], leg[1], 0.12), lerpP(leg[0], leg[1], 0.86), 7, 5.4, MUSCLE, false) + (front ? capsule(lerpP(pts.leg2[0], pts.leg2[1], 0.12), lerpP(pts.leg2[0], pts.leg2[1], 0.86), 7, 5.4, MUSCLE, false) : ''));
    case 'hamstrings': {
      // خلفية الفخد: الناحية اللي ورا الرجل (اتجاه الفخد − 90°)
      const u = unit(leg[0], leg[1]);
      const ang = Math.atan2(u.x, u.y) - Math.PI / 2;
      const bn = { x: Math.sin(ang), y: Math.cos(ang) };
      return glow(capsule(off(lerpP(leg[0], leg[1], 0.12), bn, 3), off(lerpP(leg[0], leg[1], 0.9), bn, 2.4), 4.8, 3.8, MUSCLE, false));
    }
    case 'calves': return glow(capsule(lerpP(leg[1], leg[2], 0.12), lerpP(leg[1], leg[2], 0.62), 5.4, 4.4, MUSCLE, false));
    case 'arms': return glow(capsule(lerpP(arm[0], arm[1], 0.15), lerpP(arm[0], arm[1], 0.9), 4.8, 4, MUSCLE, false) + (front ? capsule(lerpP(pts.arm2[0], pts.arm2[1], 0.15), lerpP(pts.arm2[0], pts.arm2[1], 0.9), 4.8, 4, MUSCLE, false) : ''));
    default: return '';
  }
}

/** يرسم وضع واحد كـ SVG (أجزاء جوه <g>) */
export function drawPose(pose, anim = {}) {
  const pts = solve(pose, anim.solve || {});
  let s = '';
  // ظل على الأرض تحت الجسم
  const lows = [...pts.leg1, ...pts.leg2, ...pts.arm1, ...pts.arm2, pts.hip, pts.toe1, pts.toe2].filter((q) => q && q.y > GROUND - 14);
  if (lows.length && !anim.solve?.anchorHipY && !anim.overhead) {
    const xs = lows.map((q) => q.x);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, rx = Math.max(18, (Math.max(...xs) - Math.min(...xs)) / 2 + 12);
    s += `<ellipse cx="${f1(cx)}" cy="${GROUND + 1}" rx="${f1(rx)}" ry="4" fill="#13283C" fill-opacity=".09"/>`;
  }
  if (!pts.front) {
    // الناحية البعيدة الأول (أفتح، كأنها ورا)
    s += limbShapes(pts.leg2, pts.toe2, 'leg', SKIN.far, SKIN.farDark);
    s += limbShapes(pts.arm2, null, 'arm', SKIN.far, SKIN.farDark);
  }
  const torso = torsoShapes(pts, SKIN.near, SKIN.nearDark);
  if (pts.front) {
    s += limbShapes(pts.leg2, null, 'leg', SKIN.near, SKIN.nearDark) + limbShapes(pts.leg1, null, 'leg', SKIN.near, SKIN.nearDark);
    s += torso.s;
    s += limbShapes(pts.arm2, null, 'arm', SKIN.near, SKIN.nearDark) + limbShapes(pts.arm1, null, 'arm', SKIN.near, SKIN.nearDark);
    s += headShapes(pts, SKIN.near);
  } else {
    s += torso.s;
    if (TORSO_FOCI.includes(anim.focus)) s += muscleShapes(pts, anim.focus, torso);
    s += limbShapes(pts.leg1, pts.toe1, 'leg', SKIN.near, SKIN.nearDark);
    s += headShapes(pts, SKIN.near);
    s += joint(pts.sh, 5.2, SKIN.nearDark);
    s += limbShapes(pts.arm1, null, 'arm', SKIN.near, SKIN.nearDark);
  }
  if (pts.front || !TORSO_FOCI.includes(anim.focus) || anim.focus === 'neck') s += muscleShapes(pts, anim.focus, torso);
  return s;
}

/** الأرضية: خط أرض للجانبي، أو مرتبة من فوق لتمارين النوم على البطن */
export function groundSvg(anim) {
  if (anim.overhead) return `<rect x="66" y="6" width="108" height="190" rx="14" fill="#C9DCEA" fill-opacity=".55"/><rect x="66" y="6" width="108" height="190" rx="14" fill="none" stroke="#13283C" stroke-opacity=".06"/>`;
  return `<line x1="10" y1="${GROUND + 0.5}" x2="230" y2="${GROUND + 0.5}" stroke="#13283C" stroke-opacity=".08" stroke-width="1.5"/>`;
}

/** بيشغّل أنيميشن تمرين جوه عنصر. يرجع دالة إيقاف. */
export function playExercise(el, anim, { size = '100%', paused = false } = {}) {
  if (!anim || !anim.keys || !anim.keys.length) { el.innerHTML = ''; return () => {}; }
  el.innerHTML = `<svg viewBox="0 0 ${W} 200" width="${size}" role="img" aria-label="أنيميشن التمرين" style="display:block;max-width:100%">
    ${groundSvg(anim)}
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
  return `<svg viewBox="0 0 ${W} 200" aria-hidden="true">${groundSvg(anim)}${propsSvg(anim.props)}<g>${drawPose(k, anim)}</g></svg>`;
}
