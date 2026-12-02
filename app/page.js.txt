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

// Tabs that show a full-width interactive viewer instead of the workbench and side panel.
// Each file lives in the repo's public folder.
const VIEWERS = {
  // Start here: the fly-in intro over the Highlands, landing on the Mark5 page (public/intro, with its images in hdri/ and env/).
  // It is already finished, so it loads as it is, with no patches. The old /mark5-fpv-drone.html is no longer used.
  "start-here": { src: "/intro/index.html", title: "GEPRC Mark5 HD O3 3D model", direct: true },
  "drone-basics": { src: "/drone-basics.html", title: "Drone basics lesson", patches: BASICS_PATCHES },
  "pid-tuning": { src: "/pid-tuning.html", title: "PID tuning lesson", patches: PID_PATCHES },
};

// Lesson text and buttons grow with the screen (and shrink a little on short laptop screens). At UI_REF_W x UI_REF_H (the viewer size on a 1440 x 900 window)
// they are their normal size; on bigger screens they scale up to fill it, up to UI_MAX times.
// Full-screen intro (first visit of a browser session): how long the zoom back into the Start here box takes,
// and the sessionStorage key that remembers it has played (layout.js reads the same key).
const INTRO_LAND_MS = 1100, INTRO_KEY = "d101-intro-full";
// a tiny blurred copy of public/intro/poster.jpg, shown while the full still loads
const INTRO_TINY = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAARACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwChpniJopQlwyvGeCxQEj3zV+bXTGwFs4dP9jHWrcdjp0S/urK3XH+wDTsR9o0/BRWqUupyPFU11M2QWt0vny3IDNz93p9feq81/pUCeVGQ5OAWBOPritZhCQQ0KH22iqdzpGmXK5a2VCcHMfyn9KcnU6ErF0m9zQ7U3tRRVniSI26mhaKKoyjuf//Z";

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
          <ModelFrame key={card.slug} src={card.lesson} title={card.name + " lesson"} patches={BASICS_PATCHES} />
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

  // Full-screen intro. On the first visit of a browser session the Start here intro fills the whole screen.
  // layout.js marks <html data-intro="full"> before the first paint, so a still of the lake (poster.jpg) shows at once.
  // The live 3D frame is laid out at its normal Start here size and blown up evenly to cover the screen (no squeeze);
  // when the drone starts flying the still fades away, and on "landing" the frame zooms evenly back into its box while
  // the header and the box's frame fade in, so the drone flies straight into the tab. Any other time the intro is
  // skipped straight to its landed view.
  useEffect(() => {
    const root = document.documentElement;
    let phase = root.dataset.intro === "full" ? "full" : "off", started = false, done = false, landed = false, finished = false, anim = null;
    const frame = () => introFrame.current;
    const tell = () => { try { frame() && frame().contentWindow.postMessage({ type: "d101-intro-skip" }, "*"); } catch (e) {} };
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
      if (anim) anim.cancel();
      const f = frame(); if (f) f.style.transform = "";
      delete root.dataset.intro; setIntroOn(false);
      try { sessionStorage.setItem(INTRO_KEY, "seen"); } catch (e) {}
    };
    const maybeFinish = () => { if (landed && done) finish(); };
    const land = () => {
      if (phase !== "full" && phase !== "live") return;
      const f = frame(); if (!f || !f.animate) { finish(); return; }
      const from = f.style.transform || cover(); phase = "land"; root.dataset.intro = "land";
      anim = f.animate([{ transform: from }, { transform: "translate(0px, 0px) scale(1)" }], { duration: INTRO_LAND_MS, easing: "ease-in-out", fill: "forwards" });
      f.style.transform = "";
      anim.onfinish = () => { landed = true; maybeFinish(); setTimeout(() => { done = true; maybeFinish(); }, 3000); };   // never wait more than 3 s for "done"
    };
    const skip = () => { if (phase === "off") return; tell(); finish(); };
    introSkip.current = skip;
    let noFly = null;
    const onMessage = (e) => {
      const f = frame(), d = e.data || {};
      if (!f || e.source !== f.contentWindow || d.type !== "d101-intro") return;
      if (d.state === "start") {
        started = true;
        if (phase === "off") tell();                                                   // not the first visit: jump straight to the landed view
        else if (!noFly) noFly = setTimeout(() => { if (phase === "full") skip(); }, 12000);   // it never got going: show the normal page
      }
      else if (d.state === "flying") { if (phase === "full") { phase = "live"; root.dataset.intro = "live"; place(); } }
      else if (d.state === "landing") land();
      else if (d.state === "done") { done = true; if (phase === "full" || phase === "live") land(); maybeFinish(); }
    };
    const onKey = () => skip();
    const onResize = () => place();
    window.addEventListener("message", onMessage); window.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
    if (phase === "full") { setIntroOn(true); requestAnimationFrame(place); }
    const noStart = setTimeout(() => { if (!started && phase === "full") finish(); }, 4000);   // the intro did not load: show the normal page
    const safety = setTimeout(() => { if (phase !== "off") skip(); }, 30000);                 // never stay stuck in the intro
    return () => { window.removeEventListener("message", onMessage); window.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize);
      clearTimeout(noStart); clearTimeout(safety); clearTimeout(noFly); };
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

      <div className="intro-poster" aria-hidden="true" style={{ backgroundImage: `url(/intro/poster.jpg), url(${INTRO_TINY})` }} />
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
