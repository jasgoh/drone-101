"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { FALLBACK } from "../data/sections";
import { CARDS } from "../data/cards";
import CardArt from "./CardArt";

// MODEL_ZOOM: raise it to make the drone bigger (1.0 = original, 1.5 = very large), lower it to shrink.
// MODEL_LIFT: moves the drone up as a share of the viewer height. 0.09 centres it. 0 = original position.
const MODEL_ZOOM = 0.95;
const MODEL_LIFT = 0.09;
// EXPLODE_ZOOM: how far the camera pulls back in Exploded view so every part and label fits.
// Raise it if parts are cut off, lower it to see the exploded drone bigger. (Original viewer: 0.45)
const EXPLODE_ZOOM = 0.95;
// Colour of every selected tab, including the sub tabs inside the viewer
// (Freestyle / Racing..., Showcase / X-Ray, PID sections). Keep it the same as --tab-active-bg in globals.css.
const SELECT_COLOR = "#F6B027";

// Small changes applied to the Mark5 viewer when it loads (the uploaded file itself is not edited).
const MARK5_PATCHES = [
  [
    "const wantW = half * 2 * 1.15, wantH = (H - 150) * 0.86;",
    `const wantW = half * 2 * 1.15 * ${MODEL_ZOOM}, wantH = (H - 150) * 0.86 * ${MODEL_ZOOM};`,
  ],
  [
    "function fitStudioCam() {",
    "function fitStudioCam() { camera.clearViewOffset();",
  ],
  [
    "camera.position.copy(controls.target).addScaledVector(dir, d); }",
    `camera.position.copy(controls.target).addScaledVector(dir, d); window.__vo = { x: 0, y: H * ${MODEL_LIFT} }; camera.setViewOffset(W, H, window.__vo.x, window.__vo.y, W, H); }`,
  ],
  [
    "</head>",
    `<style>#legend{display:none!important}#xfocus{top:auto!important;bottom:28px!important}@media (max-height:740px){#hud{top:22px!important}#hud h1{font-size:48px!important}#hud .tag{display:none!important}#builds{gap:6px!important}.build{min-height:30px!important;padding-block:4px!important}#specs{top:76px!important}.spec{padding:8px 0 6px!important}.spec b{font-size:34px!important}#specs .fine{display:none!important}#expBtn,#cta{bottom:18px!important;padding:10px 18px 10px 12px!important;gap:10px!important}#expBtn .t,#cta .t{font-size:17px!important}#expBtn .ic{width:30px!important;height:30px!important}}.build.on,#views button.on,#envs button.on{background:${SELECT_COLOR}!important;border-color:#111317!important;color:#17212d!important}.build.on .bn{color:#17212d!important}</style></head>`,
  ],
  // Exploded view: pull the camera back further and fade out the upward shift
  [
    "const z = 1 + 0.45 * expE, off =",
    `const z = 1 + ${EXPLODE_ZOOM} * expE, off =`,
  ],
  [
    "controls.target.y += 110 * (expE - prev); camera.position.copy(controls.target).add(off);",
    "controls.target.y += 110 * (expE - prev); camera.position.copy(controls.target).add(off); if (window.__vo) camera.setViewOffset(innerWidth, innerHeight, 0, window.__vo.y * (1 - expE), innerWidth, innerHeight);",
  ],
  [
    "controls.enabled = !on;",
    "if (on) camera.clearViewOffset(); else if (window.__vo) camera.setViewOffset(innerWidth, innerHeight, window.__vo.x, window.__vo.y, innerWidth, innerHeight); controls.enabled = !on;",
  ],
];

// Small changes applied to the PID lesson when it loads: selected buttons use the site's colour.
const PID_PATCHES = [
  [
    "</head>",
    `<style>html.db .dbsec.on,#views button.on,#envs button.on{background:${SELECT_COLOR}!important;color:#17212d!important;border-color:#111317!important}html.db .dbsec.on small{color:#17212d!important}</style></head>`,
  ],
];

// Tabs that show a full-width interactive viewer instead of the workbench and side panel.
// Each file lives in the repo's public folder.
const VIEWERS = {
  "start-here": { src: "/mark5-fpv-drone.html", title: "GEPRC Mark5 HD O3 3D model", patches: MARK5_PATCHES },
  "pid-tuning": { src: "/pid-tuning.html", title: "PID tuning lesson", patches: PID_PATCHES },
};

function ModelFrame({ src, title, patches }) {
  const [doc, setDoc] = useState(undefined); // undefined = loading, null = failed, string = ready

  useEffect(() => {
    let alive = true;
    fetch(src)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("load failed"))))
      .then((t) => {
        if (!alive) return;
        let out = t;
        patches.forEach(([a, b]) => { out = out.split(a).join(b); });
        setDoc(out);
      })
      .catch(() => alive && setDoc(null));
    return () => { alive = false; };
  }, [src, patches]);

  if (doc === undefined) return null;
  const props = doc ? { srcDoc: doc } : { src };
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

function CardGrid({ section, cards, onOpen }) {
  return (
    <div className="lgrid">
      {cards.map((c) => (
        <button key={c.slug} type="button" className="tac lcard" onClick={() => onOpen(c.slug)}>
          <div className="lpic"><CardArt slug={c.slug} /></div>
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
  const mainClass = "pad" + (showModel ? " full" : cards ? " cards" : "");

  return (
    <>
      <header>
        <div className="hd pad">
          <div className="brand">
            <div className="mark" aria-hidden="true" />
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
                  <ModelFrame key={x.slug} {...viewer} />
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
