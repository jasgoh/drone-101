"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { FALLBACK } from "../data/sections";

// Sections that show the 3D model viewer (full width, no side panel).
// The file lives in the repo at public/mark5-fpv-drone.html
const MODEL_SRC = "/mark5-fpv-drone.html";
const MODEL_SLUGS = ["start-here"];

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
  const last = sections.length - 1;
  const showModel = MODEL_SLUGS.includes(x.slug);

  return (
    <>
      <header>
        <div className="hd pad">
          <div className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="#2a2210" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="5" r="3" /><circle cx="19" cy="5" r="3" /><circle cx="5" cy="19" r="3" /><circle cx="19" cy="19" r="3" /><path d="M7 7l10 10M17 7L7 17" /></svg>
          </div>
          <h1>Drone 101</h1>
          <span className="by">Build your first quadcopter</span>
          <span className="sp" />
          <span className="pill">Flight controller</span>
          <button className="pill on" type="button">Betaflight F4</button>
        </div>
      </header>

      <nav>
        <div className="tabs pad" role="tablist">
          {sections.map((s, n) => (
            <button key={s.slug} type="button" role="tab" className="tab" aria-selected={n === i} onClick={() => setI(n)}>
              <span className="n">{n + 1}</span>{s.tab}
            </button>
          ))}
        </div>
      </nav>

      <main className={"pad" + (showModel ? " full" : "")}>
        <section className="card stage" aria-label="Workbench">
          <div className="sh">
            <div className="ic" aria-hidden="true">✦</div>
            <div><h2>Workbench</h2><small>Section {i + 1} · {x.subtitle}</small></div>
            {showModel && (
              <a className="open-full" href={MODEL_SRC} target="_blank" rel="noreferrer">Open full screen ↗</a>
            )}
          </div>
          <div className={"view" + (paused ? " paused" : "") + (showModel ? " has-model" : "")}>
            {showModel ? (
              <iframe className="model" src={MODEL_SRC} title="GEPRC Mark5 HD O3 3D model" loading="lazy" />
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

      <footer>
        <div className="ft pad">
          <button className="btn back" type="button" style={{ visibility: i ? "visible" : "hidden" }} onClick={() => setI(i - 1)}>← Back</button>
          <div className="prog"><span>{i + 1} / {sections.length}</span><div className="bar"><i style={{ width: ((i + 1) / sections.length) * 100 + "%" }} /></div></div>
          <button className="btn next" type="button" onClick={() => setI(Math.min(last, i + 1))}>
            {i < last ? "Next: " + sections[i + 1].tab + " →" : "Finish ✓"}
          </button>
        </div>
      </footer>
    </>
  );
}
