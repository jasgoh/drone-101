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
