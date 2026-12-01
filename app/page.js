"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { FALLBACK } from "../data/sections";

// Sections that show the 3D model viewer (full width, no header, no side panel).
// The file lives in the repo at public/mark5-fpv-drone.html
const MODEL_SRC = "/mark5-fpv-drone.html";
const MODEL_SLUGS = ["start-here"];

// MODEL_ZOOM: raise it to make the drone bigger (1.0 = original, 1.5 = very large), lower it to shrink.
// MODEL_LIFT: moves the drone up as a share of the viewer height. 0.09 centres it. 0 = original position.
const MODEL_ZOOM = 1.35;
const MODEL_LIFT = 0.09;

// Small changes applied to the viewer file when it loads (the uploaded file itself is not edited).
const MODEL_PATCHES = [
  // 1. bigger drone
  [
    "const wantW = half * 2 * 1.15, wantH = (H - 150) * 0.86;",
    `const wantW = half * 2 * 1.15 * ${MODEL_ZOOM}, wantH = (H - 150) * 0.86 * ${MODEL_ZOOM};`,
  ],
  // 2. reset any earlier camera offset before measuring
  [
    "function fitStudioCam() {",
    "function fitStudioCam() { camera.clearViewOffset();",
  ],
  // 3. move the drone to the visual centre of the frame
  [
    "camera.position.copy(controls.target).addScaledVector(dir, d); }",
    `camera.position.copy(controls.target).addScaledVector(dir, d); window.__vo = { x: 0, y: H * ${MODEL_LIFT} }; camera.setViewOffset(W, H, window.__vo.x, window.__vo.y, W, H); }`,
  ],
  // 4. switch the offset off while flying, back on afterwards
  [
    "controls.enabled = !on;",
    "if (on) camera.clearViewOffset(); else if (window.__vo) camera.setViewOffset(innerWidth, innerHeight, window.__vo.x, window.__vo.y, innerWidth, innerHeight); controls.enabled = !on;",
  ],
];

function ModelFrame() {
  const [doc, setDoc] = useState(undefined); // undefined = loading, null = failed, string = ready

  useEffect(() => {
    let alive = true;
    fetch(MODEL_SRC)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("load failed"))))
      .then((t) => {
        if (!alive) return;
        let out = t;
        MODEL_PATCHES.forEach(([a, b]) => { out = out.split(a).join(b); });
        setDoc(out);
      })
      .catch(() => alive && setDoc(null));
    return () => { alive = false; };
  }, []);

  if (doc === undefined) return null;
  const props = doc ? { srcDoc: doc } : { src: MODEL_SRC };
  return <iframe className="model" title="GEPRC Mark5 HD O3 3D model" {...props} />;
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

export default function Home() {
  const [sections, setSections] = useState(FALLBACK);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.from("sections").select("*").order("position").then(({ data }) => {
      if (data && data.length) setSections(data);
    });
  }, []);

  const x = sections[i];
  const showModel = MODEL_SLUGS.includes(x.slug);

  return (
    <>
      <header>
        <div className="hd pad">
          <div className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="#2a2210" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="5" r="3" /><circle cx="19" cy="5" r="3" /><circle cx="5" cy="19" r="3" /><circle cx="19" cy="19" r="3" /><path d="M7 7l10 10M17 7L7 17" /></svg>
          </div>
          <h1>Drones 101</h1>
          <div className="tabs" role="tablist">
            {sections.map((s, n) => (
              <button key={s.slug} type="button" role="tab" className="tab" aria-selected={n === i} onClick={() => setI(n)}>
                <span className="n">{n + 1}</span>{s.tab}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className={"pad" + (showModel ? " full" : "")}>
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
              <ModelFrame />
            ) : (
              <>
                <Drone />
                <div className="ctl">
                  <button type="button" aria-label="Pause rotors" onClick={() => setPaused(!paused)}>{paused ? "▶" : "❚❚"}</button>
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
      </main>
    </>
  );
}
