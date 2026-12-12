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
// Tactile buttons inside the lessons: the section buttons and Back / Next step get the same hard shadow and springy
// lift as the site's tabs. The colour and sizes are copied from the --btn-* settings in globals.css when a lesson loads.
const BTN_VARS = ["--btn-shadow", "--btn-border-sm", "--btn-off", "--btn-lift", "--btn-raise", "--btn-focus", "--btn-move"];
const TACTILE_CSS = `html.db #dbsecs .dbsec,html.db #dbback,html.db #dbnext{border:var(--btn-border-sm) solid #17212d!important;
  box-shadow:var(--btn-off) var(--btn-off) 0 var(--btn-shadow)!important;transform:none!important;translate:0 0;transition:var(--btn-move)!important;touch-action:manipulation}
html.db #dbsecs .dbsec:hover:where(:not(.on):not(:disabled)),html.db :is(#dbback,#dbnext):hover:where(:not(:disabled)){translate:calc(var(--btn-lift) * -1) calc(var(--btn-lift) * -1);
  box-shadow:calc(var(--btn-off) + var(--btn-lift)) calc(var(--btn-off) + var(--btn-lift)) 0 var(--btn-shadow)!important}
html.db #dbsecs .dbsec.on{translate:calc(var(--btn-raise) * -1) calc(var(--btn-raise) * -1);box-shadow:calc(var(--btn-off) + var(--btn-raise)) calc(var(--btn-off) + var(--btn-raise)) 0 var(--btn-shadow)!important}
html.db #dbsecs .dbsec:active:not(:disabled),html.db :is(#dbback,#dbnext):active:not(:disabled){translate:var(--btn-off) var(--btn-off);box-shadow:0 0 0 var(--btn-shadow)!important;transition-duration:.05s!important}
html.db :is(#dbsecs .dbsec,#dbback,#dbnext):focus-visible{outline:3px solid var(--btn-focus);outline-offset:3px}
@media (prefers-reduced-motion:reduce){html.db :is(#dbsecs .dbsec,#dbback,#dbnext){translate:0 0!important}}
html.db :is(#dbback,#dbnext)::after{content:"";position:absolute;inset:calc(var(--btn-border-sm) * -1) calc((var(--btn-border-sm) + var(--btn-lift)) * -1) calc((var(--btn-border-sm) + var(--btn-lift)) * -1) calc(var(--btn-border-sm) * -1)}
#mobnav :is(#dbback,#dbnext)::after{display:none}`;
const tactileStyle = () => {
  const cs = getComputedStyle(document.documentElement);
  const vars = BTN_VARS.map((n) => `${n}:${cs.getPropertyValue(n).trim()}`).join(";");
  return `<style>:root{${vars}}${TACTILE_CSS}</style>`;
};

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
   "  // Callout labels: the text sits away from the model, underlined, joined to its point by a thin line ending in a dot.\n  // Each label tries spots further and further out (above the point if it is in the top half of the view, below if in the\n  // bottom half, then out to the side) and takes the first one that is clear of the other labels and of the text panels.\n  const CO_SVG = 'http://www.w3.org/2000/svg', CO_USED = [], CO_PREV = {}; let CO_UI = null;\n  const coUI = () => CO_UI || (CO_UI = ['dbhud', 'dbspecs', 'dbcard', 'dbctl', 'dbtop', 'dbnext', 'dbback', 'dbsecs', 'dbBuildGo']\n    .map(id => document.getElementById(id)).filter(e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')\n    .map(e => { const r = e.getBoundingClientRect(); return [r.left - 10, r.top - 10, r.right + 10, r.bottom + 10]; }));\n  const coHit = (r, list) => list.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);\n  const coOver = (r, list) => list.reduce((s, q) => s + Math.max(0, Math.min(r[2], q[2]) - Math.max(r[0], q[0])) * Math.max(0, Math.min(r[3], q[3]) - Math.max(r[1], q[1])), 0);\n  function placeTag(id, text, w, cls) {\n    const el = tag(id, text, (cls ? cls + ' ' : '') + 'co'); _p.copy(w).project(camera); const ok = _p.z < 1;\n    let ln = TAGS['co:' + id];\n    if (!ln) { ln = TAGS['co:' + id] = document.createElementNS(CO_SVG, 'svg'); ln.setAttribute('class', 'co-ln');\n      ln.innerHTML = '<line stroke-width=\"1.5\"/><circle r=\"3.6\" stroke-width=\"2\"/>'; tagLayer.insertBefore(ln, tagLayer.firstChild); }\n    ln.dataset.live = '1'; el.style.display = ln.style.display = ok ? '' : 'none'; if (!ok) return;\n    ln.setAttribute('class', 'co-ln ' + (cls || ''));\n    const W = innerWidth, H = innerHeight, ax = (_p.x + 1) / 2 * W, ay = (1 - _p.y) / 2 * H, lw = el.offsetWidth, lh = el.offsetHeight;\n    const up = ay <= H * 0.5, sx = ax < W * 0.5 ? -1 : 1, L = 58, ui = coUI();\n    // spots to try: straight out (up in the top half, down in the bottom half), then fanning round the point, further each ring\n    const side = !!window.__coSide;   // a value on a control-panel knob: put it out to the side, never straight up over the knob\n    const tries = [], base = side ? (sx < 0 ? Math.PI : 0) : (up ? -Math.PI / 2 : Math.PI / 2);\n    for (const k of [1, 1.35, 1.75, 2.2, 2.8, 3.5, 4.3, 5.2, 6.2])\n      for (const a of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5, 1.9, -1.9, 2.4, -2.4, Math.PI]) { const t = base + a * (sx > 0 ? -1 : 1) * (up ? 1 : -1);\n        if (side && Math.abs(Math.sin(t)) > 0.55) continue; tries.push([Math.cos(t) * L * k * 1.25, Math.sin(t) * L * k]); }\n    let pick = window.__coAt ? [window.__coAt[0], window.__coAt[1], window.__coAt[1] - lh, [window.__coAt[0] - lw / 2 - 4, window.__coAt[1] - lh - 4, window.__coAt[0] + lw / 2 + 4, window.__coAt[1] + 4]] : null, best = null;   // a spot given by the lesson (window.__coAt) is used as is\n    if (!pick) for (const [dx, dy] of tries) {\n      const ex = ax + dx, ey = ay + dy, top = dy <= 0 ? ey - lh : ey;            // the line meets the underline (above) or the top edge (below)\n      const r = [ex - lw / 2 - 4, top - 4, ex + lw / 2 + 4, top + lh + 4];\n      if (r[0] < 8 || r[2] > W - 8 || r[1] < 8 || r[3] > H - 8) continue;\n      const cost = coOver(r, CO_USED) * 2 + coOver(r, ui) * 8;   // covering a button or panel is worse than brushing a label\n      if (cost === 0) { pick = [ex, ey, top, r]; break; }\n      if (!best || cost < best.c) best = { c: cost, p: [ex, ey, top, r] }; }\n    if (!pick) pick = best ? best.p : [ax, ay - L, ay - L - lh, [ax - lw / 2, ay - L - lh, ax + lw / 2, ay - L]];   // nothing fully clear: the least crowded spot\n    // ease towards the chosen spot so labels glide rather than jump when the model turns\n    const pv = CO_PREV[id], k = pv && performance.now() - pv.t < 300 ? 0.22 : 1;\n    const ex = pv ? pv.x + (pick[0] - pv.x) * k : pick[0], ey = pv ? pv.y + (pick[1] - pv.y) * k : pick[1];\n    CO_PREV[id] = { x: ex, y: ey, t: performance.now() }; CO_USED.push(pick[3]);\n    const below = ey > ay, top = below ? ey : ey - lh;\n    el.style.transform = `translate(${(ex - lw / 2).toFixed(1)}px,${top.toFixed(1)}px)`;\n    const l = ln.firstChild, c = ln.lastChild;\n    l.setAttribute('x1', ax); l.setAttribute('y1', ay); l.setAttribute('x2', ex); l.setAttribute('y2', ey);\n    c.setAttribute('cx', ax); c.setAttribute('cy', ay);\n  }\n  function sweepTags() { CO_USED.length = 0; CO_UI = null; Object.values(TAGS).forEach(el => { if (el.dataset.live !== '1') el.style.display = 'none'; el.dataset.live = '0'; }); }"],
  ["  function sweepTags() { Object.values(TAGS).forEach(el => { if (el.dataset.live !== '1') el.style.display = 'none'; el.dataset.live = '0'; }); }", ""],
  ["</head>", "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100,800&display=swap\"><style>#dbtags div.co{background:rgba(250,250,248,.82)!important;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);border:0!important;border-bottom:2px solid currentColor!important;border-radius:3px 3px 0 0!important;box-shadow:0 0 10px 6px rgba(250,250,248,.55)!important;padding:3px 6px 3px!important;font:800 11.5px/1.15 Archivo,\"Arial Black\",system-ui,sans-serif!important;font-stretch:100%;letter-spacing:.07em;text-transform:uppercase;color:#17212d!important;text-shadow:0 0 3px #fff,0 0 6px rgba(255,255,255,.9),0 0 10px rgba(255,255,255,.7);white-space:nowrap}#dbtags div.co.green{color:#0b7a33!important}#dbtags div.co.red{color:#b8200f!important}#dbtags div.co.blue{color:#0b47b8!important}#dbtags svg.co-ln{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}#dbtags svg.co-ln line{stroke:#17212d}#dbtags svg.co-ln circle{fill:#fff;stroke:#17212d}#dbtags svg.co-ln.green line,#dbtags svg.co-ln.green circle{stroke:#0b7a33}#dbtags svg.co-ln.red line,#dbtags svg.co-ln.red circle{stroke:#b8200f}#dbtags svg.co-ln.blue line,#dbtags svg.co-ln.blue circle{stroke:#0b47b8}</style><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Barlow:wght@600;800&family=JetBrains+Mono:wght@700&display=swap\"><style>/* option rows (top and bottom): plain text, the chosen one bold with a yellow underline, a thin divider between groups */html #dbtop .pills,html #dbctl .pills{background:none!important;border:0!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border-radius:0!important;padding:2px 6px!important;gap:20px!important;align-items:center!important}html #dbtop .pills+.pills,html #dbctl .pills+.pills{border-left:2px solid #b4bac4!important;border-radius:0!important;padding-left:22px!important;margin-left:4px}html #dbtop .pills button,html #dbctl .pills button{position:relative;background:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;padding:4px 1px 7px!important;font:600 14px/1.1 system-ui,sans-serif!important;color:#5b6878!important;text-shadow:0 0 4px rgba(250,250,248,.95),0 0 10px rgba(250,250,248,.8)}html #dbtop .pills button:hover,html #dbctl .pills button:hover{color:#17212d!important}html #dbtop .pills button.on,html #dbctl .pills button.on{color:#17212d!important;font-weight:800!important;background:none!important}html #dbtop .pills button.on::after,html #dbctl .pills button.on::after{content:\"\";position:absolute;left:-7px;right:-7px;bottom:-3px;height:4px;border-radius:2px;background:#F6B027}html #dbtop .pills button:focus-visible,html #dbctl .pills button:focus-visible{outline:2px solid #2F6FE0;outline-offset:3px}html #dbtop .pills .lb,html #dbctl .pills .lb{font:700 11px \"JetBrains Mono\",ui-monospace,monospace!important;letter-spacing:.2em!important;text-transform:uppercase;color:#5b6878!important;padding:0 2px 0 0!important}</style><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Archivo:wght@900&display=swap\"><style>/* section buttons: numbered cards with a hard shadow; the current one yellow */html.db #dbsecs{counter-reset:dbsec;gap:6px 9px!important}html.db #dbsecs .dbsec{counter-increment:dbsec;position:relative;display:flex;flex-direction:column;justify-content:flex-start;align-items:flex-start;gap:2px;min-height:37px;padding:3px 9px 4px!important;background:#fff!important;color:#17212d!important;border:2px solid #17212d!important;border-radius:6px!important;box-shadow:3px 3px 0 #17212d!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;font:800 11px/1.15 system-ui,sans-serif!important;letter-spacing:.02em;text-transform:uppercase;text-align:left!important;transition:transform .1s ease,box-shadow .1s ease,background-color .15s}html.db #dbsecs .dbsec::before{content:counter(dbsec,decimal-leading-zero);display:block;font:900 15px/1 Archivo,\"Arial Black\",system-ui,sans-serif;letter-spacing:.01em;color:#9aa3ae}html.db #dbsecs .dbsec:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 #17212d!important}html.db #dbsecs .dbsec:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #17212d!important}html.db #dbsecs .dbsec.on{background:#F6B027!important;color:#17212d!important}html.db #dbsecs .dbsec.on::before{color:#17212d}html.db #dbsecs .dbsec small{display:none!important}html.db #dbsecs .dbsec:focus-visible{outline:3px solid #2F6FE0;outline-offset:3px}</style><style>/* step dots: small enough to stay on one line, so the section cards keep their room */html.db #dbhud .dots{flex-wrap:nowrap!important;gap:4px!important;margin-top:8px!important}html.db #dbhud .dots button{width:auto!important;flex:1 1 0;max-width:22px;min-width:8px}</style></head>"],
];

// Drone Basics: how close the camera sits in every section (1 = the lesson's own distance; smaller = bigger models)
const BASICS_CAM = 0.82;
const LIFT_PANEL_TURN = 16, LIFT_PANEL_SHIFT = 75;   // What is lift panel: degrees turned towards the camera, and how far it is moved right to centre it
const LIFT_SCENE_SHIFT = -45;   // moves the whole What is lift scene left (negative) or right
const LW_PANEL = [0.38, 1.3];   // Lift vs weight panel: size and how far in front of the drone (smaller = further back, fully on screen)
// How it moves: still-camera distance and height, top speed across the floor, climb rate, highest altitude,
// how far it may come towards / away from the camera, and the part of the screen it must stay inside
const MOVES = { cam: 1500, camY: 500, startAlt: 100, turn: 30, speed: 520, climb: 120, maxAlt: 400, depth: 110, box: [-0.3, -0.2, 0.35, 0.62] };   // box: the clear middle of the screen (-1..1 left→right, bottom→top)
const LIFT_CUT = [-0.52, -0.34, 0.42, 0.6];   // What is lift airflow: where it fades in (left) and out (right) on screen
const BASICS_ZOOM = [
  // How it moves: the camera stays still and the drone travels further and faster
  ["camGoal = { r: 760, phi: rad(64), y: 140, top: false, follow: true };", `camGoal = { r: ${MOVES.cam}, phi: rad(66), y: ${MOVES.camY}, top: false, theta: rad(${MOVES.turn}) };   /* still camera behind the drone, pulled back, so the drone visibly travels */`],
  ["s.yaw += yaw * 1.6 * dt; s.pitch += (pit * .45 - s.pitch) * Math.min(1, 4 * dt); s.roll += (rol * .45 - s.roll) * Math.min(1, 4 * dt);", `s.yaw += yaw * 2.4 * dt; s.pitch += (pit * .6 - s.pitch) * Math.min(1, 4 * dt); s.roll += (rol * .6 - s.roll) * Math.min(1, 4 * dt);`],
  ["Object.assign(s, { X: 0, Y: 0, alt: 60,", `Object.assign(s, { X: 0, Y: 0, alt: ${MOVES.startAlt},`],
  ["const fwd = Math.sin(s.pitch) * 170, right = Math.sin(s.roll) * 170;", `const fwd = Math.sin(s.pitch) * ${MOVES.speed}, right = Math.sin(s.roll) * ${MOVES.speed};`],
  ["s.X += s.vx * dt; s.Y += s.vy * dt; s.alt = clamp(s.alt + up * 45 * dt, 0, 110);", `{ /* move one axis at a time; a move that would take the drone outside the clear middle of the screen is undone, so it stops at the edge of the view */
        const out = () => { const q = V(s.X * 2.2, FOOT_MM + s.alt * 3.2, -s.Y * 2.2).project(camera); return Math.max(0, ${MOVES.box[0]} - q.x) + Math.max(0, q.x - ${MOVES.box[2]}) + Math.max(0, ${MOVES.box[1]} - q.y) + Math.max(0, q.y - ${MOVES.box[3]}); };
        let o = s.X, e = out(); s.X += s.vx * dt; if (out() > e) { s.X = o; s.vx = 0; }
        o = s.Y; e = out(); s.Y = clamp(s.Y + s.vy * dt, -${MOVES.depth}, ${MOVES.depth}); if (s.Y === o || out() > e) { s.Y = o; s.vy = 0; }
        o = s.alt; e = out(); s.alt = clamp(s.alt + up * ${MOVES.climb} * dt, 0, ${MOVES.maxAlt}); if (out() > e) s.alt = o; }`],
  ["controls.target.lerp(V(X, FOOT_MM + s.alt * 3.2, -Y), 1 - Math.exp(-dt * 3));", ``],
  // How it moves: no motor % labels on the drone (the motor speeds card on the right already lists them)
  [`out.forEach((o, i) => { const sp = spin[SPIN_OF[i]], w = sp.mg.getWorldPosition(V(0, 0, 0)).add(V(0, 46, 0)); placeTag('mv' + i, \`\${i + 1} · \${Math.round(o * 100)}%\`, w, 'c'); });`, ``],
  // What is lift: under the lift formula, a short key saying what each letter means, with its value right now
  [`× \${M.CL.toFixed(2)} = \${f0(M.LN)} N</div>`, `× \${M.CL.toFixed(2)} = \${f0(M.LN)} N</div><div class="lkey"><div class="kv lk"><span><i>L</i>lift: the upward push</span><b>\${f0(M.LN)} N</b></div><div class="kv lk"><span><i>ρ</i>air density: how thick the air is</span><b>\${st.rho.toFixed(3)} kg/m³</b></div><div class="kv lk"><span><i>V</i>airspeed</span><b>\${M.V.toFixed(0)} m/s</b></div><div class="kv lk"><span><i>S</i>wing area, seen from above</span><b>\${S_EX} m²</b></div><div class="kv lk"><span><i>C<sub>L</sub></i>lift coefficient: set by wing shape and angle</span><b>\${M.CL.toFixed(2)}</b></div></div>`],
  [`#dbcard .kv b { font-weight: 600; text-align: right; }`, `#dbcard .kv b { font-weight: 600; text-align: right; } #dbcard .lkey { margin: 8px 0 4px; } #dbcard .lk span { display: flex; gap: 8px; align-items: baseline; } #dbcard .lk i { font: 800 13px ui-monospace, Menlo, Consolas, monospace; font-style: normal; min-width: 26px; flex: none; color: #111317; } #dbcard .lk b { white-space: nowrap; font-variant-numeric: tabular-nums; } #dbcard.big .lk i { font-size: 16px; }`],
  // control-panel knob values sit out to the side of their knob, not on top of it
  ["placeTag('lf-a', fmt.aoa(st.aoa), b.add(V(0, 34, 0)), 'c');", "window.__coSide = true; placeTag('lf-a', fmt.aoa(st.aoa), b.add(V(0, 34, 0)), 'c'); window.__coSide = false;"],
  ["placeTag('lf-s', fmt.spd(st.spd), kn.add(V(0, 34, 0)), 'c');", "window.__coSide = true; placeTag('lf-s', fmt.spd(st.spd), kn.add(V(0, 34, 0)), 'c'); window.__coSide = false;"],
  ["tags(prefix, fmtOf) { o.widgets.forEach(w => placeTag(prefix + w.key, fmtOf(w.key, o.get(w.key)), w.anchor.getWorldPosition(_a).add(V(0, (w.type === 'battery' ? 40 : w.type === 'slide' ? 34 : 26) * root.scale.y + 12, 0)), 'c')); } };", "tags(prefix, fmtOf) { window.__coSide = true; o.widgets.forEach(w => placeTag(prefix + w.key, fmtOf(w.key, o.get(w.key)), w.anchor.getWorldPosition(_a).add(V(0, (w.type === 'battery' ? 40 : w.type === 'slide' ? 34 : 26) * root.scale.y + 12, 0)), 'c')); window.__coSide = false; } };"],
  ["const G = new THREE.Group(); G.visible = false; scene.add(G); G.position.y = 230;", `const G = new THREE.Group(); G.visible = false; scene.add(G); G.position.y = 230; G.position.x = ${LIFT_SCENE_SHIFT};`],
  // Lift vs weight: the control panel a little smaller and further back, so it sits fully on screen
  ["CONS.root.scale.setScalar(0.46 * sz / 179); CONS.root.position.set(0, 0, sz * 1.6);", `CONS.root.scale.setScalar(${LW_PANEL[0]} * sz / 179); CONS.root.position.set(0, 0, sz * ${LW_PANEL[1]});`],
  // What is lift: the control panel is turned to face the camera, so it reads straight on instead of slanted
  ["root.position.set(0, -230, SPAN / 2 + 95); root.scale.setScalar(0.62); G.add(root);", `root.position.set(0, -230, SPAN / 2 + 95); root.scale.setScalar(0.62); root.rotation.y = ${LIFT_PANEL_TURN} * Math.PI / 180; root.position.x += ${LIFT_PANEL_SHIFT}; G.add(root);   /* turned to face the camera */`],
  // What is lift: the airflow dots are cut short on screen (fading over LIFT_* in screen units, -1 = left edge, 1 = right edge),
  // so they stop before the paragraph on the left and the numbers on the right
  ["vA = uVis * smoothstep(2.0, 10.0, p.x) * (1.0 - smoothstep(float(NX) - 14.0, float(NX) - 3.0, p.x));", `vA = uVis * smoothstep(2.0, 10.0, p.x) * (1.0 - smoothstep(float(NX) - 14.0, float(NX) - 3.0, p.x)); { float sx = gl_Position.x / gl_Position.w; vA *= smoothstep(${LIFT_CUT[0]}, ${LIFT_CUT[1]}, sx) * (1.0 - smoothstep(${LIFT_CUT[2]}, ${LIFT_CUT[3]}, sx)); }   /* cut short on screen, before the text on each side */`],
["sph.radius += (camGoal.r - sph.radius) * k;", `sph.radius += (camGoal.r * (SEC && SEC.id === "time" ? 1 : ${BASICS_CAM}) - sph.radius) * k;`]];   // Flight time keeps its own size: its control board would cover the bottom options

// the patches every card lesson gets (callout labels, site colours, bigger flight bar)
// Build it: the stopper lead's XT60 is always on the end of its wires; the receiver pad labels (G V T R) each point at their own pad, in the same order as the pads
const BUILD_PATCHES = [
  [`XF.visible = k >= 1; XF.position.copy(XOFF).add(mv(0, 0, 30 * (1 - p0)));`, `XF.visible = true; XF.position.copy(XOFF).add(mv(0, 0, 30 * (1 - p0))).add(SS.position);   /* the plug is always on the end of the stopper lead */`],
  [`if ((k === 1 || k === 2) && T > 0.2) RPX.forEach((x, i) => placeTag('rx-p' + i, WNAME[i], FA.localToWorld(toFA(RXA, mv(x, 7.6 + (i % 2) * 2.4, 4))), i === 1 ? 'red' : 'c'));`, `if ((k === 1 || k === 2) && T > 0.2) { const pw = RPX.map(x => FA.localToWorld(toFA(RXA, mv(x, 5.1, 1.2)))), sc = pw.map(w => { const q = w.clone().project(camera); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; });   /* dot on each pad, labels in a row above in the pads' own left-to-right order */ const ord = sc.map((_, i) => i).sort((a, b) => sc[a][0] - sc[b][0]), cx = sc.reduce((s, q) => s + q[0], 0) / 4, top = Math.min(...sc.map(q => q[1])) - 64; ord.forEach((i, n) => { window.__coAt = [cx + (n - 1.5) * 46, top]; placeTag('rx-p' + i, WNAME[i], pw[i], i === 1 ? 'red' : 'c'); }); window.__coAt = null; }`]];
const LESSON_PATCHES = [...CALLOUT_PATCHES, ...BASICS_PATCHES];

// Tabs that show a full-width interactive viewer instead of the workbench and side panel.
// Each file lives in the repo's public folder.
const VIEWERS = {
  // Start here: the fly-in intro over the Highlands, landing on the Mark5 page (public/intro, with its images in hdri/ and env/).
  // It is already finished, so it loads as it is, with no patches. The old /mark5-fpv-drone.html is no longer used.
  "start-here": { src: "/intro/index.html", title: "GEPRC Mark5 HD O3 3D model", direct: true },
  "drone-basics": { src: "/drone-basics.html", title: "Drone basics lesson", patches: [...CALLOUT_PATCHES, ...BASICS_ZOOM, ...BASICS_PATCHES] },
  "build-it": { src: "/build.html", title: "Build it lesson", patches: [...LESSON_PATCHES, ...BUILD_PATCHES] },
  "pid-tuning": { src: "/pid-tuning.html", title: "PID tuning lesson", patches: [...CALLOUT_PATCHES, ...PID_PATCHES] },
  // Calculator: a plain page (public/calculator.html), shown as it is, with no lesson patches.
  calculator: { src: "/calculator.html", title: "Drone calculator", plain: true },
};

// Lesson text and buttons grow with the screen (and shrink a little on short laptop screens). At UI_REF_W x UI_REF_H (the viewer size on a 1440 x 900 window)
// they are their normal size; on bigger screens they scale up to fill it, up to UI_MAX times.
// Full-screen intro (first visit of a browser session): how long the zoom back into the Start here box takes,
// and the sessionStorage key that remembers it has played (layout.js reads the same key).
const INTRO_LAND_MS = 1100, INTRO_KEY = "d101-intro-full";
// a small copy of public/intro/enter.jpg built into the page, so the lake shows on the very first paint while the full still loads
const INTRO_TINY = "data:image/jpeg;base64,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";

// card tabs: every card is the width of one of CARD_COLS columns, so all cards are the same size on every tab;
// a tab with fewer cards uses fewer columns (4 cards = 2 x 2), centred
const CARD_COLS = 3;

// Morse code under the "Drones 101" title. Standard spacing: dot 1, dash 3, 1 between marks, 3 between letters, 7 between words
const MORSE_CODE = "-.. . ... .. --. -. . -.. / -... -.-- / .--- .- ...";   // DESIGNED BY JAS
const MORSE = (() => { const parts = []; let x = 0; const toks = MORSE_CODE.split(" ");
  toks.forEach((t, i) => { if (t === "/") { x += 4; return; }
    [...t].forEach((c, j) => { parts.push([x, c === "-"]); x += c === "-" ? 3 : 1; if (j < t.length - 1) x += 1; });
    if (i < toks.length - 1) x += 3; });
  return { parts, w: x }; })();

// the loading bar shows for at least this long (ms), so the drone always gets to fly across
const LOAD_MIN_MS = 900;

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
if(document.documentElement.classList.contains('mob')){c.style.removeProperty('max-height');c.style.removeProperty('bottom');return;}
if(c.classList.contains('big')){c.style.removeProperty('max-height');c.style.removeProperty('bottom');return;}
var z=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--k'))||1,H=innerHeight,top=sp.getBoundingClientRect().bottom+12,nt=nx.getBoundingClientRect().top-12;
if(!sp.getBoundingClientRect().height)top=nt-(H*0.6);
c.style.setProperty('bottom',((H-nt)/z).toFixed(1)+'px','important');c.style.setProperty('max-height',(Math.max(80,nt-top)/z).toFixed(1)+'px','important');}
addEventListener('resize',fitCard);setInterval(fitCard,250);})();</script></head>`;

// Phones: every lesson is laid out top-to-bottom instead of over the 3D view. The 3D view takes the top MOB_VIEW of
// the screen; the text, numbers, controls, info card and sections sit in a scrolling panel underneath, with Back /
// Next step pinned to the bottom. (The lesson's own code is told the screen is only as tall as the 3D view, so its
// camera and labels fit that area.)
const MOB_W = 640, MOB_VIEW = 0.46;
const MOBILE_LESSON = `<script>(function(){if(innerWidth>${MOB_W})return;var d=document.documentElement;d.classList.add('mob');
var full=function(){return d.clientHeight||screen.height},vh=function(){return Math.round(full()*${MOB_VIEW})};
try{Object.defineProperty(window,'innerHeight',{configurable:true,get:vh});}catch(e){}
var setVar=function(){d.style.setProperty('--vh',vh()+'px')};setVar();addEventListener('resize',setVar);
var t0=Date.now();function build(){var hud=document.getElementById('dbhud');if(!hud||!document.getElementById('dbnext')){if(Date.now()-t0<30000)requestAnimationFrame(build);return;}
var P=document.createElement('div');P.id='mobpanel';document.body.appendChild(P);var put=function(id){var e=typeof id==='string'?document.getElementById(id):id;if(e)P.appendChild(e);return e;};
put('dbtop');put(hud);put('dbspecs');put('dbctl');put('dbcard');put('dbdim');
var sec=hud.querySelector('.sec'),secs=document.getElementById('dbsecs');if(sec)put(sec);if(secs)put(secs);
var nav=document.createElement('div');nav.id='mobnav';P.appendChild(nav);['dbback','dbnext'].forEach(function(id){var e=document.getElementById(id);if(e)nav.appendChild(e);});
document.getElementById('dbnext').addEventListener('click',function(){P.scrollTo({top:0,behavior:'smooth'});});
secs&&secs.addEventListener('click',function(){P.scrollTo({top:0,behavior:'smooth'});});}
build();})();</script>
<style>
html.mob,html.mob body{overflow:hidden!important;height:100%}
html.mob body>canvas{position:fixed!important;left:0;top:0}
html.mob #dbtags{bottom:auto!important;height:var(--vh);overflow:hidden}
#mobpanel{position:fixed;left:0;right:0;top:var(--vh);bottom:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;z-index:5;box-sizing:border-box;
  display:flex;flex-direction:column;gap:12px;padding:12px 14px 0;background:#f4f4f1;border-top:2px solid #17212d;border-radius:14px 14px 0 0;box-shadow:0 -6px 18px rgba(17,19,23,.10)}
#mobpanel>*,#mobpanel #dbhud>*{position:static!important;inset:auto!important;transform:none!important;width:auto!important;max-width:none!important;zoom:1!important;margin:0!important;flex:none}
#mobpanel>#dbcard:not(.big){max-height:none!important;box-sizing:border-box}
#mobpanel #dbcard.big{position:fixed!important;left:50%!important;top:50%!important;transform:translate(-50%,-50%)!important;width:92vw!important;max-height:80vh!important;zoom:1!important}
#mobpanel #dbhud{background:none!important;box-shadow:none!important;padding:0!important;backdrop-filter:none!important}
#mobpanel #dbhud h1{font-size:30px!important;line-height:1.02!important;margin:4px 0 6px!important}
#mobpanel #dbhud .tag{font-size:14px!important;line-height:1.5!important;text-align:left!important;margin-bottom:8px!important}
#mobpanel #dbhud .try{font-size:13px!important;margin-bottom:8px!important}
#mobpanel #dbspecs{display:flex!important;gap:10px;text-align:left!important}
#mobpanel #dbspecs .spec{flex:1 1 0;min-width:0;padding:6px 0 4px!important;border-bottom-width:0!important;border-top:1.5px solid rgba(17,19,23,.22)}
#mobpanel #dbspecs .spec b{font-size:24px!important}#mobpanel #dbspecs .spec b.txt{font-size:17px!important}
#mobpanel #dbtop{display:flex!important;flex-wrap:wrap;gap:6px!important;justify-content:flex-start!important}
html.mob.mob #mobpanel #dbctl{display:grid!important;max-width:none!important;bottom:auto!important;grid-template-columns:162px 1fr;justify-content:center!important;align-items:center;gap:8px 10px!important}
html.mob.mob #mobpanel #dbctl>*{max-width:100%;min-width:0}
html.mob.mob #mobpanel #dbctl>:not(.radio):not(.hz){grid-column:1/-1}
html.mob.mob #mobpanel #dbctl .radio{grid-column:1!important;grid-row:1!important;width:162px!important;height:174px!important}
html.mob.db #mobpanel #dbctl #keys{transform:scale(.6)!important}
html.mob.mob #mobpanel #dbctl .hz{width:auto!important;grid-column:2!important;grid-row:1!important;order:0!important;align-self:center!important;margin:0!important}html.mob.mob #mobpanel #dbctl .hz canvas{width:118px!important;height:118px!important}
html.mob.mob #mobpanel #dbctl .sl{width:100%;box-sizing:border-box;justify-content:space-between}
html.mob.mob #mobpanel #dbctl input[type=range]{flex:1;width:auto!important;min-width:0}
#mobpanel #dbsecs{display:grid!important;grid-template-columns:1fr 1fr!important}
#mobpanel .sec{margin-bottom:-4px!important}
#mobpanel>#mobnav{position:sticky!important;z-index:10!important;top:auto!important;bottom:0!important;left:auto!important;right:auto!important;display:flex;justify-content:space-between;align-items:center;gap:10px;margin:auto -14px 0!important;padding:8px 14px calc(10px + env(safe-area-inset-bottom,0px));
  background:#f4f4f1;border-top:1px solid rgba(17,19,23,.12)}
#mobpanel>#dbdim{position:fixed!important;inset:0!important;width:auto!important}
#mobnav #dbback,#mobnav #dbnext{position:static!important;inset:auto!important;transform:none!important;zoom:1!important;padding:8px 16px 8px 10px!important;gap:10px!important}
#mobnav #dbnext{padding:8px 10px 8px 18px!important}
#mobnav .t{font-size:16px!important}#mobnav svg{width:18px;height:18px;padding:6px!important}
</style>`;

// Lesson files are downloaded once and kept in memory, so opening a tab or card a second time needs no download.
// After the page has settled, every lesson is fetched quietly in the background (one at a time), so even the first
// visit to a tab skips the download.
const DOC_CACHE = new Map();
const getDoc = (src) => {
  if (!DOC_CACHE.has(src)) DOC_CACHE.set(src, fetch(src).then((r) => (r.ok ? r.text() : Promise.reject(new Error("load failed")))).catch((e) => { DOC_CACHE.delete(src); throw e; }));
  return DOC_CACHE.get(src);
};
function prefetchLessons() {
  const list = [...Object.values(VIEWERS).filter((v) => !v.direct && !v.plain).map((v) => v.src), ...Object.values(CARDS).flat().filter((c) => c.lesson).map((c) => c.lesson)];
  let i = 0;
  const next = () => { if (i >= list.length) return; const src = list[i++]; getDoc(src).catch(() => {}).finally(() => setTimeout(next, 150)); };
  next();
}

// Loading bar shown over a 3D frame until it is ready ("ready" goes true). A side-on racing drone flies above it.
function Loader({ ready, label = "Loading the 3D lesson" }) {
  const [gone, setGone] = useState(false);
  const barRef = useRef(null), shownRef = useRef(false);
  shownRef.current = ready;
  // The fill, the trail and the drone are moved by the browser's own animation engine (transform only), which keeps
  // running smoothly even while the page is busy building the 3D scene. They all share one timing, so they stay together:
  // first they ease towards 90 %; once the lesson is ready (and the bar has shown for at least LOAD_MIN_MS) they glide
  // on from wherever they are to 100 %, then the bar fades.
  useEffect(() => {
    if (gone) return;
    const el = barRef.current; if (!el) return;
    const parts = [[".fl-fill", (v) => `scaleX(${Math.max(0.02, v)})`], [".fl-trail", (v) => `scaleX(${v})`], [".fl-rider", (v) => `translateX(${v * 100}%)`]]
      .map(([q, tf]) => [el.querySelector(q), tf]).filter(([n]) => n && n.animate);
    if (!parts.length) return;
    const t0 = performance.now(), EASE = "cubic-bezier(.15,.7,.3,1)", RUN = 3200;
    const first = parts.map(([n, tf]) => n.animate([{ transform: tf(0) }, { transform: tf(0.9) }], { duration: RUN, easing: EASE, fill: "forwards" }));
    let stop = false, timer = 0;
    const finish = () => {
      if (stop) return;
      // where are we now? read it from the running animation, then fly on from exactly there
      const k = Math.min(1, (performance.now() - t0) / RUN), x = 1 - Math.pow(1 - k, 2.4), now = 0.9 * Math.min(1, x);
      const ms = Math.max(250, (1 - now) * 650);
      first.forEach((a) => a.cancel());
      const last = parts.map(([n, tf]) => n.animate([{ transform: tf(now) }, { transform: tf(1) }], { duration: ms, easing: "ease-in", fill: "forwards" }));
      last[0].onfinish = () => { el.classList.add("done"); timer = setTimeout(() => setGone(true), 420); };
    };
    const wait = () => { if (stop) return; if (shownRef.current && performance.now() - t0 >= LOAD_MIN_MS) finish(); else timer = setTimeout(wait, 60); };
    wait();
    return () => { stop = true; clearTimeout(timer); first.forEach((a) => a.cancel()); };
  }, [gone]);
  // loading bar: fills while the 3D scene builds, with a side-on racing drone flying above its edge, leaving a dashed trail
  return !gone ? (
    <div ref={barRef} className="frame-loading" role="status" aria-label="Loading the lesson">
      <div className="fl-track">
        <div className="fl-fill" />
        <div className="fl-trail" />
        <div className="fl-rider"><svg className="fl-drone" viewBox="0 0 120 60" aria-hidden="true">
          <ellipse className="fl-prop" cx="22" cy="14" rx="20" ry="3.2" fill="#8fd18f" /><ellipse className="fl-prop" cx="98" cy="14" rx="20" ry="3.2" fill="#8fd18f" style={{ animationDelay: ".06s" }} />
          <rect x="19" y="15" width="6" height="12" rx="2" fill="#17212d" /><rect x="95" y="15" width="6" height="12" rx="2" fill="#17212d" />
          <rect x="8" y="26" width="104" height="7" rx="3" fill="#17212d" />
          <rect x="40" y="12" width="34" height="15" rx="4" fill="#F6B027" stroke="#17212d" strokeWidth="3" /><rect x="50" y="5" width="12" height="8" rx="2" fill="#17212d" />
          <rect x="78" y="18" width="14" height="10" rx="3" fill="#2a2f36" /><circle cx="90" cy="23" r="3.4" fill="#3d6fd6" />
        </svg></div>
      </div>
      <div className="fl-text">{label}</div>
    </div>
  ) : null;
}

// A plain page in the viewer (the calculator): no patches or lesson scaling, just the site's loading bar until it is ready.
function PlainFrame({ src, title }) {
  const [shown, setShown] = useState(false);
  return <><Loader key={src} ready={shown} label="Loading the calculator" /><iframe className="model" title={title} src={src} onLoad={() => setShown(true)} /></>;
}

function ModelFrame({ src, title, patches, cover }) {
  const [doc, setDoc] = useState(undefined); // undefined = loading, null = failed, string = ready
  const [shown, setShown] = useState(false);  // the lesson page has loaded inside the frame

  useEffect(() => {
    let alive = true; setShown(false);
    getDoc(src)
      .then((t) => {
        if (!alive) return;
        let out = t;
        patches.forEach(([a, b]) => { out = out.split(a).join(b); });
        out = out.replace("</head>", UI_SCALE + tactileStyle()).replace("<head>", "<head>" + MOBILE_LESSON);
        setDoc(out);
      })
      .catch(() => alive && setDoc(null));
    return () => { alive = false; };
  }, [src, patches]);

  const spinner = !cover ? <Loader key={src} ready={shown} /> : null;
  if (doc === undefined) return spinner;
  const props = doc ? { srcDoc: doc } : { src };
  if (cover) return <iframe className="cover" title="" aria-hidden="true" tabIndex={-1} loading="lazy" {...props} />;
  return <>{spinner}<iframe className="model" title={title} onLoad={() => setShown(true)} {...props} /></>;
}

// Start here: the intro page in its frame, with the same loading bar until the page has loaded
function IntroFrame({ src, title, frameRef }) {
  const [shown, setShown] = useState(false);
  // the frame can finish loading before this code starts up, so also check it directly, listen for the intro's own
  // messages, and give up on the bar after 15 s at the most
  useEffect(() => {
    const f = frameRef.current, done = () => setShown(true);
    try { if (f && f.contentDocument && f.contentDocument.readyState === "complete" && f.contentWindow.location.href.includes("/intro/")) done(); } catch (e) {}
    const onMsg = (e) => { if (f && e.source === f.contentWindow && e.data && e.data.type === "d101-intro") done(); };
    window.addEventListener("message", onMsg); const t = setTimeout(done, 15000);
    return () => { window.removeEventListener("message", onMsg); clearTimeout(t); };
  }, [frameRef]);
  return <><Loader ready={shown} label="Loading the 3D drone" /><iframe ref={frameRef} className="model intro-frame" title={title} src={src} onLoad={() => setShown(true)} /></>;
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

// Card covers: a card that has its own lesson shows a still of that lesson's 3D scene (public/covers/<slug>.jpg).
// (The settings below were for the old live covers and are no longer used.)
// Card covers (old): a card that has its own lesson shows that lesson's 3D animation in its picture box,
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
    <div className="lgrid" style={{ "--cols": Math.min(CARD_COLS, Math.ceil(cards.length / 2)) }}>
      {cards.map((c) => (
        <button key={c.slug} type="button" className="tac lcard" onClick={() => onOpen(c.slug)}>
          <div className="lpic">{c.lesson ? <img className="cover-img" src={`/covers/${c.slug}.jpg`} alt="" decoding="async" /> : <CardArt slug={c.slug} />}</div>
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
      <section className="card stage lesson" aria-label={card.name + " lesson"}>
        {/* small round back arrow on the box's top-left corner, so the lesson box is the same size as the other tabs */}
        <button type="button" className="tac lesson-back" onClick={onBack} aria-label={"Back to " + section.tab} title={"Back to " + section.tab}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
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
  // the "New" badge on the Calculator tab: shown until this browser has opened the Calculator once
  const [calcNew, setCalcNew] = useState(false);
  useEffect(() => { try { setCalcNew(localStorage.getItem("d101-calc-seen") !== "1"); } catch (e) {} }, []);

  // download every lesson in the background once the page has settled (after the intro has had its turn)
  useEffect(() => {
    const go = () => prefetchLessons();
    const t = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 4000 }) : go()), 3500);
    return () => clearTimeout(t);
  }, []);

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
    const post = (type, extra) => { try { frame() && frame().contentWindow.postMessage({ type, ...(extra || {}) }, "*"); } catch (e) {} };
    // the even "cover" zoom that makes the boxed frame fill the screen, in the page's own pixels (the page may be zoomed to fit)
    const cover = () => {
      const f = frame(); if (!f || !f.offsetWidth) return "none";
      const zoom = parseFloat(root.style.zoom) || 1, r = f.getBoundingClientRect(), k = r.width / f.offsetWidth;
      const bw = r.width / k, bh = r.height / k, bl = r.left / k, bt = r.top / k, vw = window.innerWidth / zoom, vh = window.innerHeight / zoom;
      const s = Math.max(vw / bw, vh / bh) * 1.002, tx = vw / 2 - (bl + bw / 2), ty = vh / 2 - (bt + bh / 2);
      post("d101-intro-scale", { s });   // tell the intro how much it is blown up, so it draws sharper
      return `translate(${tx}px, ${ty}px) scale(${s})`;
    };
    const place = () => { const f = frame(); if (f && (phase === "full" || phase === "live")) { f.style.transform = "none"; f.style.transform = cover(); } };
    const finish = () => {
      if (finished) return; finished = true; phase = "off"; post("d101-intro-scale", { s: 1 });
      if (anim) anim.cancel(); clearTimeout(waitReady); clearTimeout(safety);
      const f = frame(); if (f) f.style.transform = "";
      delete root.dataset.intro; delete root.dataset.introWait; delete root.dataset.introGo; setIntroOn(false);
      try { sessionStorage.setItem(INTRO_KEY, "seen"); } catch (e) {}
    };
    const maybeFinish = () => { if (landed && done) finish(); };
    const go = () => {                                                                  // entered and the 3D is ready: fly
      if (phase !== "full") return;
      clearTimeout(waitReady); phase = "live"; root.dataset.intro = "live"; delete root.dataset.introWait; place(); post("d101-intro-go");
      safety = setTimeout(() => { if (phase !== "off") skip(); }, 20000);               // never stay stuck in the intro
    };
    const enter = () => {
      if (phase !== "full" || entered) return; entered = true; root.dataset.introGo = "1";   // the title and button fade at once
      if (ready) go();
      else { root.dataset.introWait = "1"; waitReady = setTimeout(() => { post("d101-intro-skip"); finish(); }, 12000); }   // 3D not loaded yet: the start screen pushes in on the drone until it is   // still loading: ring, then fly when ready (or give up)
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
    const onWheel = (e) => { if (phase === "full" && e.deltaY !== 0) enter(); };   // scrolling up or down
    let ty0 = null;
    const onTouchStart = (e) => { ty0 = e.touches[0] ? e.touches[0].clientY : null; };
    const onTouchMove = (e) => { if (phase === "full" && ty0 !== null && e.touches[0] && Math.abs(ty0 - e.touches[0].clientY) > 30) { ty0 = null; enter(); } };   // swipe up or down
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
      // the Calculator tab is always added after the lessons, even if the database does not list it
      if (data && data.length) setSections(data.some((s) => s.slug === "calculator") ? data : [...data, FALLBACK.find((s) => s.slug === "calculator")]);
    });
  }, []);

  const x = sections[i];
  const viewer = VIEWERS[x.slug];
  const showModel = !!viewer;
  const cards = CARDS[x.slug];
  const openCard = cards && open ? cards.find((c) => c.slug === open) : null;

  const pick = (n) => { setI(n); setOpen(null); };
  useEffect(() => { if (x.slug === "calculator") { setCalcNew(false); try { localStorage.setItem("d101-calc-seen", "1"); } catch (e) {} } }, [x.slug]);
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
            <div className="title-wrap">
              <h1>Drones 101</h1>
              {/* Morse code underline: "DESIGNED BY JAS" */}
              <svg className="morse" viewBox={`0 -0.25 ${MORSE.w} 1.5`} role="img" aria-label="Designed by Jas">
                <title>Designed by Jas</title>
                {MORSE.parts.map(([x, dash], i) => dash
                  ? <rect key={i} x={x} y="0" width="3" height="1" rx="0.5" />
                  : <circle key={i} cx={x + 0.5} cy="0.5" r="0.5" />)}
              </svg>
            </div>
          </div>
          <div className="tabs" role="tablist">
            {sections.map((s, n) => (
              <button key={s.slug} type="button" role="tab" className="tac tab" aria-selected={n === i} aria-current={n === i ? "page" : undefined} onClick={() => pick(n)}>
                {s.tab}{s.slug === "calculator" && calcNew && <span className="new">New</span>}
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
          <img className="ie-drone" src="/intro/enter-drone.png" alt="" width="900" height="331" />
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
                  viewer.direct ? <IntroFrame key={x.slug} frameRef={introFrame} title={viewer.title} src={viewer.src} /> : viewer.plain ? <PlainFrame key={x.slug} src={viewer.src} title={viewer.title} /> : <ModelFrame key={x.slug} {...viewer} />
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
