"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { FALLBACK } from "../data/sections";
import { CARDS } from "../data/cards";
import CardArt from "./CardArt";

// ---------------------------------------------------------------- Mark5 showcase viewer
// DRONE_SPAN: how wide the drone (propeller tips included) is, as a share of the panel width. 0.6 = 60%.
// KEEP_CLEAR: false = always use DRONE_SPAN, even if the propellers pass over text while it spins.
//   true = shrink the drone just enough that no part of it ever covers text or buttons.
// EXPLODE_ZOOM: how far the camera pulls back in Exploded view so every part and label fits.
//   Raise it if parts or labels get cut off, lower it to see the exploded drone bigger. (Original viewer: 0.45)
// SELECT_COLOR: every selected button inside the viewers. Keep it the same as --tab-active-bg in globals.css.
const DRONE_SPAN = 0.85;
// DRONE_DROP: how many pixels lower than centre the Start here drone sits.
const DRONE_DROP = 30;
// DRONE_HEIGHT_FIT: on wide, short screens the drone shrinks so its spin sweep fits this share of the free height.
const DRONE_HEIGHT_FIT = 1.25;
const KEEP_CLEAR = false;
const EXPLODE_ZOOM = 0.6;
const SELECT_COLOR = "#F6B027";

// Flight mode: the Grass / City / Exit flight bar at the top right, made bigger and easier to hit (shared by both viewers).
// Thickness of the black border on the smaller tabs inside each lesson (Build buttons, section buttons, pill switches).
const SUBTAB_BORDER = "2.5px";
const SUBTAB_CSS = `.build,.dbsec,html.db .dbsec,#views,#dbtop .pills,#dbctl .pills,#dbctl .sl,#dbctl .restart{border:${SUBTAB_BORDER} solid #111317!important}
#dbtop .pills button.on,#dbctl .pills button.on{background:${SELECT_COLOR}!important;color:#17212d!important}`;

const FLIGHT_BAR_CSS = `body.flying #bar{top:18px!important;right:18px!important;padding:8px!important;gap:12px!important}
body.flying #bar button{font-size:16px!important;padding:10px 20px!important;border-radius:22px!important}
body.flying #envs button:first-child{border-radius:22px 0 0 22px!important} body.flying #envs button:last-child{border-radius:0 22px 22px 0!important}
body.flying #bar button.fly{font-weight:700!important}`;

// Text and controls the drone must never cover (used when KEEP_CLEAR is true).
const PROTECT = "#hud .eyebrow, #hud h1, #hud .tag, #hud .sec, #swatches, .build, #views, .spec, #specs .fine, #expBtn, #cta, #bar";

// Fits the camera so the drone spans DRONE_SPAN of the panel, centred in it. With KEEP_CLEAR it also backs off
// just enough that no part of the drone (at any angle of its spin) covers the text or buttons. Runs inside the viewer.
const MARK5_FIT = `
function fitPanel() {
  if (!XR) return;
  const W = innerWidth, H = innerHeight, root = document.documentElement, el = id => document.getElementById(id);
  // keep the footnote clear of Fly it and the build buttons clear of Exploded view: tighten the type if they would touch
  root.classList.remove('tight', 'tighter');
  const clash = () => { const s = el('specs').getBoundingClientRect(), c = el('cta').getBoundingClientRect(), h = el('hud').getBoundingClientRect(), x = el('expBtn').getBoundingClientRect();
    return s.bottom > c.top - 14 || h.bottom > x.top - 14; };
  if (clash()) { root.classList.add('tight'); if (clash()) root.classList.add('tighter'); }
  // centre: middle of the panel across, halfway between the top of the text and the hint down
  const hud = el('hud').getBoundingClientRect(), hint = el('bar').getBoundingClientRect();
  const cx = W / 2; let cy = (hud.top + hint.top) / 2; const midY = cy;
  // the drone spins about its vertical axis, so measure it that way: for each height band, its widest radius
  XR.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(XR).getCenter(new THREE.Vector3()), v = new THREE.Vector3(), pts = [];
  let y0 = 1e9, y1 = -1e9, rMax = 0;
  XR.traverseVisible(o => { const pos = o.isMesh && o.geometry && o.geometry.attributes.position; if (!pos) return;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(c);
      const r = Math.hypot(v.x, v.z); pts.push(v.y, r); if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y; if (r > rMax) rMax = r; } });
  if (!rMax) return;
  const NB = 16, bins = Array.from({ length: NB }, (_, i) => ({ lo: y0 + (y1 - y0) * i / NB, hi: y0 + (y1 - y0) * (i + 1) / NB, r: 0 }));
  for (let i = 0; i < pts.length; i += 2) { const b = bins[Math.min(NB - 1, Math.floor((pts[i] - y0) / (y1 - y0 + 1e-9) * NB))]; if (pts[i + 1] > b.r) b.r = pts[i + 1]; }
  const dir = camera.position.clone().sub(controls.target).normalize(), sinP = Math.max(0, dir.y), cosP = Math.sqrt(1 - sinP * sinP);
  const tanF = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const prot = [...document.querySelectorAll(${JSON.stringify(PROTECT)})].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
  // seen from the camera, each height band of the spinning drone sweeps a ring; project those rings exactly
  // (perspective included) and make sure none of them touches a protected box
  const cam = camera.clone(), P = new THREE.Vector3(), N = 48;
  const segHits = (x1, y1, x2, y2, L, T, R, B) => {                                   // does a segment cross a box?
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    for (const [pp, qq] of [[-dx, x1 - L], [dx, R - x1], [-dy, y1 - T], [dy, B - y1]]) {
      if (pp === 0) { if (qq < 0) return false; } else { const r = qq / pp; if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } }
    return true; };
  const clear = k => { const d = (H / 2) / (k * tanF);
    cam.clearViewOffset(); cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    for (const bn of bins) { if (!bn.r) continue;
      for (const h of [bn.lo, bn.hi]) {
        const pts = [];
        for (let i = 0; i < N; i++) { const th = i / N * Math.PI * 2; P.set(c.x + bn.r * Math.cos(th), c.y + h, c.z + bn.r * Math.sin(th)).project(cam);
          pts.push([cx + P.x * W / 2, cy - P.y * H / 2]); }
        for (const q of prot) {
          const L = q.left - 6, R = q.right + 6, T = q.top - 6, B = q.bottom + 6;
          for (let i = 0; i < N; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % N]; if (segHits(x1, y1, x2, y2, L, T, R, B)) return false; }
          // box completely inside the ring?
          const mx = (L + R) / 2, my = (T + B) / 2; let inside = false;
          for (let i = 0, j = N - 1; i < N; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > my) !== (yj > my) && mx < (xj - xi) * (my - yi) / (yj - yi) + xi) inside = !inside; }
          if (inside) return false; } } }
    return true; };
  let k = ${DRONE_SPAN} * W / (2 * rMax);
  if (${KEEP_CLEAR} && !clear(k)) { let lo = k * 0.2, hi = k; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (clear(m)) lo = m; else hi = m; } k = lo; }
  // centre the drone's real height (propellers included) on that middle line, rather than its centre point,
  // so the tall battery and the low front propeller sit evenly above and below it
  const ext = kk => { const d0 = (H / 2) / (kk * tanF); cam.clearViewOffset(); cam.position.copy(c).addScaledVector(dir, d0); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    let yMin = 1e9, yMax = -1e9;
    for (const bn of bins) { if (!bn.r) continue; for (const h of [bn.lo, bn.hi]) for (let i = 0; i < N; i++) { const th = i / N * Math.PI * 2;
      P.set(c.x + bn.r * Math.cos(th), c.y + h, c.z + bn.r * Math.sin(th)).project(cam); const y = H / 2 - P.y * H / 2; if (y < yMin) yMin = y; if (y > yMax) yMax = y; } }
    return [yMin, yMax]; };
  // wide, short screens (big monitors): never let the drone be taller than the room between the text top and the hint
  const room = (hint.top - hud.top) * ${DRONE_HEIGHT_FIT};
  for (let it = 0; it < 3; it++) { const [a, b] = ext(k); if (b - a > room) k *= room / (b - a); else break; }
  // centre the drone's real height (propellers included) on that middle line, rather than its centre point
  { const [yMin, yMax] = ext(k); if (yMax > yMin) cy = midY - ((yMin + yMax) / 2 - H / 2); window.__ext = (yMax - yMin) / (hint.top - hud.top); }
  cy += ${DRONE_DROP};                                                                      // nudge it down a little
  const d = (H / 2) / (k * tanF);
  controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, d);
  controls.minDistance = Math.min(160, d * 0.5); controls.maxDistance = Math.max(1300, d * 2.5);
  window.__vo = { x: W / 2 - cx, y: H / 2 - cy }; camera.setViewOffset(W, H, window.__vo.x, window.__vo.y, W, H);
  window.__fit = { W, H, d, spanPx: 2 * rMax * k, span: 2 * rMax * k / W };
}
const resetFit = () => { if (!flying && expTarget === 0 && expP === 0 && FOCUS < 0) { camTw = null; fitStudioCam(); } };
renderer.domElement.addEventListener('dblclick', resetFit);
if (document.fonts) document.fonts.ready.then(() => setTimeout(resetFit, 50));
// Exploded view: labels on/off. With labels off, clicking a part zooms to it and shows just its label.
const lblBtn = document.getElementById('lblBtn');
let lblOn = true; try { lblOn = localStorage.getItem('d101-labels') !== 'off'; } catch (e) {}
const setLbl = on => { lblOn = on; document.documentElement.classList.toggle('nolabels', !on); lblBtn.setAttribute('aria-pressed', String(on));
  lblBtn.querySelector('b').textContent = on ? 'On' : 'Off'; try { localStorage.setItem('d101-labels', on ? 'on' : 'off'); } catch (e) {} };
lblBtn.addEventListener('click', e => { setLbl(!lblOn); e.currentTarget.blur(); });
setLbl(lblOn);
function fitStudioCam() { return fitPanel();`;

// Layout rules added to the viewer: description and footnote always shown, slightly tighter type when the
// viewer is short (so the footnote stays above Fly it), and the selected-button colour.
const MARK5_CSS = `<style>
#legend{display:none!important}
#xfocus{top:auto!important;bottom:28px!important}
#hud .tag{display:block!important}
#specs .fine{display:block!important}
html.tight #hud{top:22px!important} html.tight #hud h1{font-size:48px!important} html.tight #hud .tag{margin-top:8px!important}
html.tight #builds{gap:6px!important} html.tight .build{min-height:30px!important;padding-block:4px!important}
html.tight #specs{top:72px!important} html.tight .spec{padding:8px 0 6px!important} html.tight .spec b{font-size:34px!important}
html.tight #expBtn,html.tight #cta{bottom:18px!important;padding:10px 18px 10px 12px!important;gap:10px!important}
html.tight #expBtn .t,html.tight #cta .t{font-size:17px!important} html.tight #expBtn .ic{width:30px!important;height:30px!important}
html.tighter #hud h1{font-size:40px!important} html.tighter #hud .tag{font-size:11.5px!important;line-height:1.35!important}
html.tighter #hud .sec{margin:10px 0 6px!important;padding-top:8px!important} html.tighter .build{min-height:26px!important}
html.tighter .spec b{font-size:28px!important} html.tighter .spec{padding:6px 0 4px!important} html.tighter #specs .fine{margin-top:6px!important}
.build.on,#views button.on,#envs button.on{background:${SELECT_COLOR}!important;border-color:#111317!important;color:#17212d!important}
.build.on .bn{color:#17212d!important}
#lblBtn{position:fixed;top:30px;right:44px;z-index:6;display:none;align-items:center;gap:8px;padding:7px 8px 7px 14px;border:1px solid #111317;border-radius:999px;background:#fff;color:#111317;font:600 12.5px system-ui,-apple-system,Segoe UI,sans-serif;cursor:pointer}
#lblBtn b{min-width:34px;padding:3px 9px;border-radius:999px;background:#e6e7ea;font-weight:700;text-align:center}
#lblBtn[aria-pressed="true"] b{background:${SELECT_COLOR};color:#17212d}
#lblBtn:focus-visible{outline:3px solid #2F6FE0;outline-offset:3px}
body.exploded:not(.flying) #lblBtn{display:inline-flex}
html.nolabels #xlabels:not(:has(#xfocus.on)) :is(.xl,path,circle){opacity:0!important;pointer-events:none!important}
${FLIGHT_BAR_CSS}
${SUBTAB_CSS}
</style></head>`;

// Small changes applied to the Mark5 viewer when it loads (the uploaded file itself is not edited).
const MARK5_PATCHES = [
  ["function fitStudioCam() {", MARK5_FIT],
  ["</head>", MARK5_CSS],
  // Exploded view: the labels on/off switch (top right, where Showcase / X-Ray sits), kept clear of the labels
  ['<div id="views">', '<button id="lblBtn" type="button" aria-pressed="true">Labels <b>On</b></button><div id="views">'],
  ["const ui = [expBtnEl, xFocusEl].map(", "const ui = [expBtnEl, xFocusEl, document.getElementById('lblBtn')].map("],
  // X-Ray / Showcase switch: refit once the view has changed
  [
    "document.querySelectorAll('#views button').forEach(b => (b.onclick = () => { setView(b.dataset.view); b.blur(); }));",
    "document.querySelectorAll('#views button').forEach(b => (b.onclick = () => { setView(b.dataset.view); b.blur(); setTimeout(() => { if (!flying && expTarget === 0 && expP === 0 && FOCUS < 0) fitStudioCam(); }, 420); }));",
  ],
  // Exploded view: pull the camera back further, fade the centring offset out, and refit once it has closed
  [
    "const z = 1 + 0.45 * expE, off =",
    `const z = 1 + ${EXPLODE_ZOOM} * expE, off =`,
  ],
  [
    "controls.target.y += 110 * (expE - prev); camera.position.copy(controls.target).add(off);",
    "controls.target.y += 110 * (expE - prev); camera.position.copy(controls.target).add(off); if (window.__vo) camera.setViewOffset(innerWidth, innerHeight, window.__vo.x * (1 - expE), window.__vo.y * (1 - expE), innerWidth, innerHeight); if (expP === 0 && expTarget === 0) fitStudioCam();",
  ],
  // Flying: no centring offset in flight, back on afterwards
  [
    "controls.enabled = !on;",
    "if (on) camera.clearViewOffset(); else if (window.__vo) camera.setViewOffset(innerWidth, innerHeight, window.__vo.x, window.__vo.y, innerWidth, innerHeight); controls.enabled = !on;",
  ],
];

// ---------------------------------------------------------------- PID tuning lesson
// PID_ZOOM: how close the camera sits to each scene. 1 = original, smaller = closer, so the animation looks bigger.
// PID_RIGHT_TOP: where the numbers on the right start, in px from the top (original 70).
const PID_ZOOM = 0.8;
const PID_RIGHT_TOP = 20;
const PID_CARD_WIDTH = 228; // width of the white explainer card on the right (original 262)
const PID_CHART_H = 140;   // height of the charts inside that card (original 96)

// Small changes applied to the PID lesson when it loads: the right-hand numbers moved up, a narrower and taller
// white explainer card with taller charts, the camera distance setting, and the site's colour on selected buttons.
const PID_PATCHES = [
  // taller charts in the white card (original heights 96 and 112)
  ["const W = 236, Hh = 96,", `const W = 236, Hh = ${PID_CHART_H},`],
  ["const W = 236, Hh = 112,", `const W = 236, Hh = ${PID_CHART_H + 16},`],
  [
    "sph.radius += (camGoal.r - sph.radius) * k;",
    `sph.radius += (camGoal.r * ${PID_ZOOM} - sph.radius) * k;`,
  ],
  [
    "</head>",
    `<style>html.db .dbsec.on,#views button.on,#envs button.on{background:${SELECT_COLOR}!important;color:#17212d!important;border-color:#111317!important}html.db .dbsec.on small{color:#17212d!important}
#dbspecs{top:${PID_RIGHT_TOP}px!important} #dbspecs .spec{padding:7px 0 6px!important} #dbspecs .spec b{font-size:34px!important}
#dbcard{width:${PID_CARD_WIDTH}px!important;max-height:calc(100vh - ${PID_RIGHT_TOP + 376}px)!important}
html:has(#dbtop:not(:empty)) #dbspecs{top:${PID_RIGHT_TOP + 52}px!important} html:has(#dbtop:not(:empty)) #dbcard{max-height:calc(100vh - ${PID_RIGHT_TOP + 428}px)!important}
${FLIGHT_BAR_CSS}
${SUBTAB_CSS}</style></head>`,
  ],
];

// Drone Basics lesson: only the site's colour on selected buttons and the larger flight bar.
const BASICS_PATCHES = [
  [
    "</head>",
    `<style>/* How it moves: controller, sliders and level horizon in one row along the bottom, so the drone stays clear */
html.db #dbctl:has(#dbRadio){flex-wrap:nowrap!important;max-width:none!important;align-items:flex-end!important;gap:18px!important;bottom:18px!important}
#dbctl:has(#dbRadio) .radio{order:0;width:189px!important;height:203px!important;flex:none}
#dbctl:has(#dbRadio) #keys{transform:scale(.7)!important}
#dbctl:has(#dbRadio) > div[style*="grid"]{order:1;flex:none}
#dbctl:has(#dbRadio) .hz{order:2;align-self:flex-end!important;margin-bottom:6px}
#dbctl:has(#dbRadio) .hz canvas{width:120px!important;height:120px!important}
html.db .dbsec.on,#views button.on,#envs button.on{background:${SELECT_COLOR}!important;color:#17212d!important;border-color:#111317!important}html.db .dbsec.on small{color:#17212d!important}
${FLIGHT_BAR_CSS}
${SUBTAB_CSS}</style></head>`,
  ],
];

// Callout labels in the lessons: each 3D label becomes underlined text away from the model, joined to its point by a thin
// line ending in a dot, placed clear of the other labels and the text panels (replaces the lesson's own placeTag).
const CALLOUT_PATCHES = [
  ["  function placeTag(id, text, w, cls) { const el = tag(id, text, cls); _p.copy(w).project(camera); const ok = _p.z < 1; el.style.display = ok ? '' : 'none';\n    el.style.transform = `translate(${((_p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - _p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; }",
   "  // Callout labels: the text sits away from the model, underlined, joined to its point by a thin line ending in a dot.\n  // Each label tries spots further and further out (above the point if it is in the top half of the view, below if in the\n  // bottom half, then out to the side) and takes the first one that is clear of the other labels and of the text panels.\n  const CO_SVG = 'http://www.w3.org/2000/svg', CO_USED = [], CO_PREV = {}; let CO_UI = null;\n  const coUI = () => CO_UI || (CO_UI = ['dbhud', 'dbspecs', 'dbcard', 'dbctl', 'dbtop', 'dbnext', 'dbback', 'dbsecs', 'dbBuildGo']\n    .map(id => document.getElementById(id)).filter(e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')\n    .map(e => { const r = e.getBoundingClientRect(); return [r.left - 10, r.top - 10, r.right + 10, r.bottom + 10]; }));\n  const coHit = (r, list) => list.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);\n  const coOver = (r, list) => list.reduce((s, q) => s + Math.max(0, Math.min(r[2], q[2]) - Math.max(r[0], q[0])) * Math.max(0, Math.min(r[3], q[3]) - Math.max(r[1], q[1])), 0);\n  function placeTag(id, text, w, cls) {\n    const el = tag(id, text, (cls ? cls + ' ' : '') + 'co'); _p.copy(w).project(camera); const ok = _p.z < 1;\n    let ln = TAGS['co:' + id];\n    if (!ln) { ln = TAGS['co:' + id] = document.createElementNS(CO_SVG, 'svg'); ln.setAttribute('class', 'co-ln');\n      ln.innerHTML = '<line stroke-width=\"1.5\"/><circle r=\"3.6\" stroke-width=\"2\"/>'; tagLayer.insertBefore(ln, tagLayer.firstChild); }\n    ln.dataset.live = '1'; el.style.display = ln.style.display = ok ? '' : 'none'; if (!ok) return;\n    ln.setAttribute('class', 'co-ln ' + (cls || ''));\n    const W = innerWidth, H = innerHeight, ax = (_p.x + 1) / 2 * W, ay = (1 - _p.y) / 2 * H, lw = el.offsetWidth, lh = el.offsetHeight;\n    const up = ay <= H * 0.5, sx = ax < W * 0.5 ? -1 : 1, L = 58, ui = coUI();\n    // spots to try: straight out (up in the top half, down in the bottom half), then fanning round the point, further each ring\n    const tries = [], base = up ? -Math.PI / 2 : Math.PI / 2;\n    for (const k of [1, 1.35, 1.75, 2.2, 2.8, 3.5, 4.3, 5.2, 6.2])\n      for (const a of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5, 1.9, -1.9, 2.4, -2.4, Math.PI]) { const t = base + a * (sx > 0 ? -1 : 1) * (up ? 1 : -1);\n        tries.push([Math.cos(t) * L * k * 1.25, Math.sin(t) * L * k]); }\n    let pick = null, best = null;\n    for (const [dx, dy] of tries) {\n      const ex = ax + dx, ey = ay + dy, top = dy <= 0 ? ey - lh : ey;            // the line meets the underline (above) or the top edge (below)\n      const r = [ex - lw / 2 - 4, top - 4, ex + lw / 2 + 4, top + lh + 4];\n      if (r[0] < 8 || r[2] > W - 8 || r[1] < 8 || r[3] > H - 8) continue;\n      const cost = coOver(r, CO_USED) * 2 + coOver(r, ui) * 8;   // covering a button or panel is worse than brushing a label\n      if (cost === 0) { pick = [ex, ey, top, r]; break; }\n      if (!best || cost < best.c) best = { c: cost, p: [ex, ey, top, r] }; }\n    if (!pick) pick = best ? best.p : [ax, ay - L, ay - L - lh, [ax - lw / 2, ay - L - lh, ax + lw / 2, ay - L]];   // nothing fully clear: the least crowded spot\n    // ease towards the chosen spot so labels glide rather than jump when the model turns\n    const pv = CO_PREV[id], k = pv && performance.now() - pv.t < 300 ? 0.22 : 1;\n    const ex = pv ? pv.x + (pick[0] - pv.x) * k : pick[0], ey = pv ? pv.y + (pick[1] - pv.y) * k : pick[1];\n    CO_PREV[id] = { x: ex, y: ey, t: performance.now() }; CO_USED.push(pick[3]);\n    const below = ey > ay, top = below ? ey : ey - lh;\n    el.style.transform = `translate(${(ex - lw / 2).toFixed(1)}px,${top.toFixed(1)}px)`;\n    const l = ln.firstChild, c = ln.lastChild;\n    l.setAttribute('x1', ax); l.setAttribute('y1', ay); l.setAttribute('x2', ex); l.setAttribute('y2', ey);\n    c.setAttribute('cx', ax); c.setAttribute('cy', ay);\n  }\n  function sweepTags() { CO_USED.length = 0; CO_UI = null; Object.values(TAGS).forEach(el => { if (el.dataset.live !== '1') el.style.display = 'none'; el.dataset.live = '0'; }); }"],
  ["  function sweepTags() { Object.values(TAGS).forEach(el => { if (el.dataset.live !== '1') el.style.display = 'none'; el.dataset.live = '0'; }); }", ""],
  ["</head>", "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100,800&display=swap\"><style>#dbtags div.co{background:rgba(250,250,248,.82)!important;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);border:0!important;border-bottom:2px solid currentColor!important;border-radius:3px 3px 0 0!important;box-shadow:0 0 10px 6px rgba(250,250,248,.55)!important;padding:3px 6px 3px!important;font:800 11.5px/1.15 Archivo,\"Arial Black\",system-ui,sans-serif!important;font-stretch:100%;letter-spacing:.07em;text-transform:uppercase;color:#17212d!important;text-shadow:0 0 3px #fff,0 0 6px rgba(255,255,255,.9),0 0 10px rgba(255,255,255,.7);white-space:nowrap}#dbtags div.co.green{color:#0b7a33!important}#dbtags div.co.red{color:#b8200f!important}#dbtags div.co.blue{color:#0b47b8!important}#dbtags svg.co-ln{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}#dbtags svg.co-ln line{stroke:#17212d}#dbtags svg.co-ln circle{fill:#fff;stroke:#17212d}#dbtags svg.co-ln.green line,#dbtags svg.co-ln.green circle{stroke:#0b7a33}#dbtags svg.co-ln.red line,#dbtags svg.co-ln.red circle{stroke:#b8200f}#dbtags svg.co-ln.blue line,#dbtags svg.co-ln.blue circle{stroke:#0b47b8}</style></head>"],
];

// the patches every card lesson gets (callout labels, site colours, bigger flight bar)
const LESSON_PATCHES = [...CALLOUT_PATCHES, ...BASICS_PATCHES];

// Tabs that show a full-width interactive viewer instead of the workbench and side panel.
// Each file lives in the repo's public folder.
const VIEWERS = {
  // Start here: the fly-in intro over the Highlands, landing on the Mark5 page (public/intro, with its images in hdri/ and env/).
  // It is already finished, so it loads as it is, with no patches. The old /mark5-fpv-drone.html is no longer used.
  "start-here": { src: "/intro/index.html", title: "GEPRC Mark5 HD O3 3D model", direct: true },
  "drone-basics": { src: "/drone-basics.html", title: "Drone basics lesson", patches: [...CALLOUT_PATCHES, ...BASICS_PATCHES] },
  "pid-tuning": { src: "/pid-tuning.html", title: "PID tuning lesson", patches: [...CALLOUT_PATCHES, ...PID_PATCHES] },
};

// Lesson text and buttons grow with the screen (and shrink a little on short laptop screens). At UI_REF_W x UI_REF_H (the viewer size on a 1440 x 900 window)
// they are their normal size; on bigger screens they scale up to fill it, up to UI_MAX times.
// Full-screen intro (first visit of a browser session): how long the zoom back into the Start here box takes,
// and the sessionStorage key that remembers it has played (layout.js reads the same key).
const INTRO_LAND_MS = 1100, INTRO_KEY = "d101-intro-full";
// a small copy of public/intro/enter.jpg built into the page, so the lake shows on the very first paint while the full still loads
const INTRO_TINY = "data:image/jpeg;base64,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";

const UI_REF_W = 1120, UI_REF_H = 720, UI_MAX = 1.6, UI_MIN = 0.8;   // UI_MIN: smallest it shrinks to on short laptop screens
// Lessons: how many numbers show on the right at once, and how far Back / Next step sit from the bottom
const SPEC_ROWS = 3, NAV_BOTTOM = 18;
const UI_SCALE = `<style>:is(#hud,#specs,#cta,#expBtn,#views,#bar,#hint,#legend,#lblBtn,#xfocus,#dbhud,#dbspecs,#dbtop,#dbcard,#dbctl,#dbnext,#dbback){zoom:var(--k,1)}
#dbspecs .spec:nth-child(n+${SPEC_ROWS + 1}){display:none!important} #dbcard{box-sizing:border-box!important}
html.db #dbnext,html.db #dbback{bottom:${NAV_BOTTOM}px!important}</style>
<script>(function(){function k(){var v=Math.min(innerWidth/${UI_REF_W},innerHeight/${UI_REF_H});document.documentElement.style.setProperty('--k',Math.max(${UI_MIN},Math.min(${UI_MAX},v)).toFixed(3));}
k();addEventListener('resize',k);
/* lessons: at most SPEC_ROWS numbers on the right, and the white card fits between them and Next step (it scrolls inside if needed) */
function fitCard(){var c=document.getElementById('dbcard'),sp=document.getElementById('dbspecs'),nx=document.getElementById('dbnext');if(!c||!sp||!nx)return;
if(c.classList.contains('big')){c.style.removeProperty('max-height');c.style.removeProperty('bottom');return;}
var z=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--k'))||1,H=innerHeight,top=sp.getBoundingClientRect().bottom+12,nt=nx.getBoundingClientRect().top-12;
if(!sp.getBoundingClientRect().height)top=nt-(H*0.6);
c.style.setProperty('bottom',((H-nt)/z).toFixed(1)+'px','important');c.style.setProperty('max-height',(Math.max(80,nt-top)/z).toFixed(1)+'px','important');}
addEventListener('resize',fitCard);setInterval(fitCard,250);})();</script></head>`;

function ModelFrame({ src, title, patches, cover }) {
  const [doc, setDoc] = useState(undefined); // undefined = loading, null = failed, string = ready

  useEffect(() => {
    let alive = true;
    fetch(src)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("load failed"))))
      .then((t) => {
        if (!alive) return;
        let out = t;
        patches.forEach(([a, b]) => { out = out.split(a).join(b); });
        out = out.replace("</head>", UI_SCALE);
        setDoc(out);
      })
      .catch(() => alive && setDoc(null));
    return () => { alive = false; };
  }, [src, patches]);

  if (doc === undefined) return null;
  const props = doc ? { srcDoc: doc } : { src };
  if (cover) return <iframe className="cover" title="" aria-hidden="true" tabIndex={-1} loading="lazy" {...props} />;
  return <iframe className="model" title={title} {...props} />;
}

function Drone() {
  return (
    <svg className="drone" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Top-down quadcopter diagram">
      <g stroke="#2b3a4d" strokeWidth="14" strokeLinecap="round"><path d="M300 190L160 100M300 190L440 100M300 190L160 290M300 190L440 290" /></g>
      <g stroke="#f2b134" strokeWidth="5" strokeLinecap="round"><path d="M300 190L160 100M300 190L440 100M300 190L160 290M300 190L440 290" /></g>
      <g fill="#27415f"><circle cx="160" cy="100" r="16" /><circle cx="440" cy="100" r="16" /><circle cx="160" cy="290" r="16" /><circle cx="440" cy="290" r="16" /></g>
      <g fill="#4b6785" fillOpacity=".35" stroke="#4b6785" strokeWidth="2">
        <g className="prop"><ellipse cx="160" cy="100" rx="62" ry="9" transform="rotate(30 160 100)" /></g>
        <g className="prop"><ellipse cx="440" cy="100" rx="62" ry="9" transform="rotate(-30 440 100)" /></g>
        <g className="prop"><ellipse cx="160" cy="290" rx="62" ry="9" transform="rotate(-30 160 290)" /></g>
        <g className="prop"><ellipse cx="440" cy="290" rx="62" ry="9" transform="rotate(30 440 290)" /></g>
      </g>
      <rect x="248" y="150" width="104" height="92" rx="14" fill="#3b5576" />
      <rect x="262" y="162" width="76" height="52" rx="6" fill="#1c2c42" />
      <rect x="270" y="170" width="28" height="18" rx="3" fill="#2f8f5b" />
      <rect x="304" y="170" width="26" height="8" rx="2" fill="#f2b134" />
      <circle cx="318" cy="198" r="5" fill="#e45b4f" />
      <rect x="262" y="222" width="76" height="10" rx="5" fill="#f2b134" />
      <circle cx="300" cy="140" r="9" fill="#1c2c42" /><circle cx="300" cy="140" r="4" fill="#8fb4e0" />
      <text x="300" y="262" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fill="#27415f">FRONT ▲ 250 mm</text>
    </svg>
  );
}

// Card covers: a card that has its own lesson shows that lesson's 3D animation in its picture box,
// with all of the lesson's text and buttons hidden. Clicks go straight through to the card.
const COVER_ZOOM = 0.52;   // how close the camera comes in the card covers (smaller = closer); a card can set its own coverZoom in data/cards.js
const COVER_CACHE = {};
const coverPatches = (z) => COVER_CACHE[z] || (COVER_CACHE[z] = [
  ["sph.radius += (camGoal.r - sph.radius) * k;", `sph.radius += (camGoal.r * ${z} - sph.radius) * k;`],
  [
    "</head>",
    `<style>:is(#dbhud,#dbspecs,#dbtop,#dbcard,#dbctl,#dbnext,#dbback,#dbtags,#dbsecs,#dbdim,#hud,#specs,#cta,#bar,#views,#expBtn,#legend,#hint,#keys,#xlabels,#lblBtn,#vignette,#msg){display:none!important}
canvas{pointer-events:none!important;cursor:default!important}</style></head>`,
  ],
]);

function CardGrid({ section, cards, onOpen }) {
  return (
    <div className="lgrid">
      {cards.map((c) => (
        <button key={c.slug} type="button" className="tac lcard" onClick={() => onOpen(c.slug)}>
          <div className="lpic">{c.lesson ? <ModelFrame src={c.lesson} title="" patches={coverPatches(c.coverZoom || COVER_ZOOM)} cover /> : <CardArt slug={c.slug} />}</div>
          <div className="lbody">
            <div className="lmeta">{section.tab} · {c.sections} {c.sections === 1 ? "section" : "sections"}</div>
            <h3 className="lname">{c.name}</h3>
            <div className="lsub">{c.sub}</div>
            <span className="lcta">Let&apos;s look inside →</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function CardDetail({ section, card, onBack }) {
  // a card with its own interactive lesson opens it full width, with Back above it
  if (card.lesson) return (
    <>
      <button type="button" className="tac back" onClick={onBack}>← Back to {section.tab}</button>
      <section className="card stage lesson" aria-label={card.name + " lesson"}>
        <div className="view has-model" style={{ marginTop: 12 }}>
          <ModelFrame key={card.slug} src={card.lesson} title={card.name + " lesson"} patches={LESSON_PATCHES} />
        </div>
      </section>
    </>
  );
  return (
    <>
      <button type="button" className="tac back" onClick={onBack}>← Back</button>
      <article className="card detail">
        <div className="lpic"><CardArt slug={card.slug} /></div>
        <div className="lbody">
          <div className="lmeta">{section.tab} · {card.sections} {card.sections === 1 ? "section" : "sections"}</div>
          <h2>{card.name}</h2>
          <div className="lsub">{card.sub}</div>
          <p>{card.body}</p>
        </div>
      </article>
    </>
  );
}

export default function Home() {
  const [sections, setSections] = useState(FALLBACK);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState(null); // slug of the card being read
  const [introOn, setIntroOn] = useState(false); // the full-screen intro is playing (shows the click-to-skip layer)
  const introFrame = useRef(null), introSkip = useRef(() => {});

  // Enter screen + full-screen intro. On the first visit of a browser session layout.js marks <html data-intro="full">
  // before the first paint, so the enter screen (a still of the lake, the title and "Tap or scroll to fly in") shows at once.
  // The live 3D intro loads behind it, laid out at its normal Start here size and blown up evenly to cover the screen, and
  // waits on its first frame. A tap, scroll or key sends it "go": the enter screen fades, the drone flies, and on "landing"
  // the frame zooms evenly back into its box while the header and the box's frame fade in. Any other time the intro is
  // skipped straight to its landed view.
  useEffect(() => {
    const root = document.documentElement;
    let phase = root.dataset.intro === "full" ? "full" : "off", ready = false, entered = false, done = false, landed = false, finished = false, anim = null, waitReady = null, safety = null;
    const frame = () => introFrame.current;
    const post = (type) => { try { frame() && frame().contentWindow.postMessage({ type }, "*"); } catch (e) {} };
    // the even "cover" zoom that makes the boxed frame fill the screen, in the page's own pixels (the page may be zoomed to fit)
    const cover = () => {
      const f = frame(); if (!f || !f.offsetWidth) return "none";
      const zoom = parseFloat(root.style.zoom) || 1, r = f.getBoundingClientRect(), k = r.width / f.offsetWidth;
      const bw = r.width / k, bh = r.height / k, bl = r.left / k, bt = r.top / k, vw = window.innerWidth / zoom, vh = window.innerHeight / zoom;
      const s = Math.max(vw / bw, vh / bh) * 1.002, tx = vw / 2 - (bl + bw / 2), ty = vh / 2 - (bt + bh / 2);
      return `translate(${tx}px, ${ty}px) scale(${s})`;
    };
    const place = () => { const f = frame(); if (f && (phase === "full" || phase === "live")) { f.style.transform = "none"; f.style.transform = cover(); } };
    const finish = () => {
      if (finished) return; finished = true; phase = "off";
      if (anim) anim.cancel(); clearTimeout(waitReady); clearTimeout(safety);
      const f = frame(); if (f) f.style.transform = "";
      delete root.dataset.intro; delete root.dataset.introWait; setIntroOn(false);
      try { sessionStorage.setItem(INTRO_KEY, "seen"); } catch (e) {}
    };
    const maybeFinish = () => { if (landed && done) finish(); };
    const go = () => {                                                                  // entered and the 3D is ready: fly
      if (phase !== "full") return;
      clearTimeout(waitReady); phase = "live"; root.dataset.intro = "live"; delete root.dataset.introWait; place(); post("d101-intro-go");
      safety = setTimeout(() => { if (phase !== "off") skip(); }, 20000);               // never stay stuck in the intro
    };
    const enter = () => {
      if (phase !== "full" || entered) return; entered = true;
      if (ready) go();
      else { root.dataset.introWait = "1"; waitReady = setTimeout(() => { post("d101-intro-skip"); finish(); }, 12000); }   // still loading: ring, then fly when ready (or give up)
    };
    const land = () => {
      if (phase !== "live") return;
      const f = frame(); if (!f || !f.animate) { finish(); return; }
      const from = f.style.transform || cover(); phase = "land"; root.dataset.intro = "land";
      anim = f.animate([{ transform: from }, { transform: "translate(0px, 0px) scale(1)" }], { duration: INTRO_LAND_MS, easing: "ease-in-out", fill: "forwards" });
      f.style.transform = "";
      anim.onfinish = () => { landed = true; maybeFinish(); setTimeout(() => { done = true; maybeFinish(); }, 3000); };   // never wait more than 3 s for "done"
    };
    const skip = () => { if (phase === "off") return; post("d101-intro-skip"); finish(); };
    introSkip.current = () => (phase === "full" ? enter() : skip());
    const onMessage = (e) => {
      const f = frame(), d = e.data || {};
      if (!f || e.source !== f.contentWindow || d.type !== "d101-intro") return;
      if (d.state === "start") { if (phase === "off") post("d101-intro-skip"); }       // not the first visit: jump straight to the landed view
      else if (d.state === "ready") { ready = true; place(); if (entered) go(); }
      else if (d.state === "landing") land();
      else if (d.state === "done") { done = true; if (phase === "live") land(); else if (phase === "full") { ready = true; if (entered) finish(); } maybeFinish(); }
    };
    // tap / click, scroll down, swipe up or any key: enter (before the flight) or skip (during it)
    const act = () => (phase === "full" ? enter() : skip());
    const onKey = (e) => { if (e.key === "Tab" || e.altKey || e.ctrlKey || e.metaKey) return; act(); };
    const onWheel = (e) => { if (phase === "full" && e.deltaY > 0) enter(); };
    let ty0 = null;
    const onTouchStart = (e) => { ty0 = e.touches[0] ? e.touches[0].clientY : null; };
    const onTouchMove = (e) => { if (phase === "full" && ty0 !== null && e.touches[0] && ty0 - e.touches[0].clientY > 30) { ty0 = null; enter(); } };
    const onResize = () => place();
    window.addEventListener("message", onMessage); window.addEventListener("keydown", onKey); window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true }); window.addEventListener("touchmove", onTouchMove, { passive: true }); window.addEventListener("resize", onResize);
    if (phase === "full") { setIntroOn(true); requestAnimationFrame(place); }
    return () => { window.removeEventListener("message", onMessage); window.removeEventListener("keydown", onKey); window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart); window.removeEventListener("touchmove", onTouchMove); window.removeEventListener("resize", onResize);
      clearTimeout(waitReady); clearTimeout(safety); };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.from("sections").select("*").order("position").then(({ data }) => {
      if (data && data.length) setSections(data);
    });
  }, []);

  const x = sections[i];
  const viewer = VIEWERS[x.slug];
  const showModel = !!viewer;
  const cards = CARDS[x.slug];
  const openCard = cards && open ? cards.find((c) => c.slug === open) : null;

  const pick = (n) => { setI(n); setOpen(null); };
  const mainClass = "pad" + (showModel ? " full" : openCard && openCard.lesson ? " lessonview" : cards ? " cards" : "");

  return (
    <>
      <header>
        <div className="hd pad">
          <div className="brand">
            {/* logo: a little top-down quad with the old round face as its body */}
            <svg className="mark" viewBox="0 0 64 64" aria-hidden="true">
              <path d="M12 12L52 52M52 12L12 52" stroke="#17212d" strokeWidth="9" strokeLinecap="round" />
              <path d="M12 12L52 52M52 12L12 52" stroke="var(--logo)" strokeWidth="4" strokeLinecap="round" />
              <g fill="var(--logo)" stroke="#17212d" strokeWidth="3">
                <circle cx="11" cy="11" r="9" /><circle cx="53" cy="11" r="9" /><circle cx="11" cy="53" r="9" /><circle cx="53" cy="53" r="9" />
              </g>
              <g fill="#17212d"><circle cx="11" cy="11" r="2.4" /><circle cx="53" cy="11" r="2.4" /><circle cx="11" cy="53" r="2.4" /><circle cx="53" cy="53" r="2.4" /></g>
              <rect x="21" y="23" width="22" height="18" rx="7" fill="var(--logo)" stroke="#17212d" strokeWidth="3" />
              <circle cx="28" cy="32" r="2.6" fill="#17212d" /><circle cx="36" cy="32" r="2.6" fill="#17212d" />
            </svg>
            <h1>Drones 101</h1>
          </div>
          <div className="tabs" role="tablist">
            {sections.map((s, n) => (
              <button key={s.slug} type="button" role="tab" className="tac tab" aria-selected={n === i} aria-current={n === i ? "page" : undefined} onClick={() => pick(n)}>
                {s.tab}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* enter screen: shown before the first-visit intro (see the effect above); hidden the rest of the time */}
      <div className="intro-enter" role="button" tabIndex={-1} aria-label="Enter Drones 101" onClick={() => introSkip.current()}
        style={{ backgroundImage: `url(/intro/enter.jpg), url(${INTRO_TINY})` }}>
        <div className="ie-brand">
          <svg className="ie-logo" viewBox="0 0 64 64" aria-hidden="true">
            <path d="M12 12L52 52M52 12L12 52" stroke="#17212d" strokeWidth="9" strokeLinecap="round" />
            <path d="M12 12L52 52M52 12L12 52" stroke="#F6B027" strokeWidth="4" strokeLinecap="round" />
            <g fill="#F6B027" stroke="#17212d" strokeWidth="3"><circle cx="11" cy="11" r="9" /><circle cx="53" cy="11" r="9" /><circle cx="11" cy="53" r="9" /><circle cx="53" cy="53" r="9" /></g>
            <g fill="#17212d"><circle cx="11" cy="11" r="2.4" /><circle cx="53" cy="11" r="2.4" /><circle cx="11" cy="53" r="2.4" /><circle cx="53" cy="53" r="2.4" /></g>
            <rect x="21" y="23" width="22" height="18" rx="7" fill="#F6B027" stroke="#17212d" strokeWidth="3" />
            <circle cx="28" cy="32" r="2.6" fill="#17212d" /><circle cx="36" cy="32" r="2.6" fill="#17212d" />
          </svg>
          <div className="ie-title">Drones 101</div>
          <p className="ie-sub">Build and fly your first quadcopter</p>
        </div>
        <div className="ie-cta">
          <div className="ie-pill"><span className="ie-dot" /><span className="ie-ring" /><span className="ie-go">Tap or scroll to fly in</span><span className="ie-wait">Getting the drone ready</span></div>
          <svg className="ie-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
          <span className="ie-hint">Any key works too</span>
        </div>
      </div>
      {introOn && <button type="button" className="intro-skip" aria-label="Skip the intro" onClick={() => introSkip.current()} />}
      <main className={mainClass}>
        {cards ? (
          openCard ? (
            <CardDetail section={x} card={openCard} onBack={() => setOpen(null)} />
          ) : (
            <CardGrid section={x} cards={cards} onOpen={setOpen} />
          )
        ) : (
          <>
            <section className="card stage" aria-label="Workbench">
              {!showModel && (
                <div className="sh">
                  <div className="ic" aria-hidden="true">✦</div>
                  <div><h2>Workbench</h2><small>Section {i + 1} · {x.subtitle}</small></div>
                </div>
              )}
              <div
                className={"view" + (paused ? " paused" : "") + (showModel ? " has-model" : "")}
                style={showModel ? { marginTop: 12 } : undefined}
              >
                {showModel ? (
                  viewer.direct ? <iframe key={x.slug} ref={introFrame} className="model intro-frame" title={viewer.title} src={viewer.src} /> : <ModelFrame key={x.slug} {...viewer} />
                ) : (
                  <>
                    <Drone />
                    <div className="ctl">
                      <button type="button" className="tac" aria-label="Pause rotors" onClick={() => setPaused(!paused)}>{paused ? "▶" : "❚❚"}</button>
                    </div>
                  </>
                )}
              </div>
            </section>

            <aside className="card panel" aria-live="polite" hidden={showModel}>
              <div className="ph">
                <div className="bn">{String(i + 1).padStart(2, "0")}</div>
                <div><div className="eyebrow">Section {i + 1} of {sections.length}</div><h2>{x.title}</h2></div>
              </div>
              <p>{x.body}</p>
              <div className="lbl">{x.label}</div>
              <div className="rows">
                {(x.items || []).map((r, j) => (
                  <div key={j} className={"row" + (j === x.highlight ? " hi" : "")}>
                    <span>{r.text}</span><span className="tag">{r.tag}</span>
                  </div>
                ))}
              </div>
            </aside>
          </>
        )}
      </main>
    </>
  );
}
