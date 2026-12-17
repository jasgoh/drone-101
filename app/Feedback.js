"use client";
// Feedback / Say hi: an amber tab on the right edge of every page. It opens a small form; Send posts the message to
// Web3Forms, which emails it to the site owner. The owner's address is kept by Web3Forms and never appears in the page:
// the access key below only says which inbox to use, and Web3Forms says it is safe to be public.
import { useEffect, useRef, useState } from "react";

const TOPICS = ["Idea", "Bug", "Question", "Say hi"];
const MAX = 3000;
const ACCESS_KEY = "c5137a50-5a6f-407c-adef-ea1840d53c37";   // from Web3Forms; public by design, it does not reveal the inbox
const sent = [];   // times of this visit's sends, to stop a flood of messages

const CSS = `
.fbk-tab{position:fixed;right:0;top:50%;z-index:950;display:flex;align-items:center;gap:9px;margin:0;padding:16px 9px;
  writing-mode:vertical-rl;transform:translateY(-50%) rotate(180deg);background:var(--accent);color:var(--accent-fg);
  border:3px solid var(--line);border-left:none;box-shadow:-4px -4px 0 var(--btn-shadow);cursor:pointer;
  font:800 .82rem/1 var(--display);letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;
  transition:right .28s cubic-bezier(.2,.7,.3,1),padding .12s ease,box-shadow .12s ease;touch-action:manipulation}
.fbk-tab svg{flex:none;rotate:90deg}
.fbk-tab:hover{padding-bottom:20px;box-shadow:-6px -4px 0 var(--btn-shadow)}
.fbk-tab:focus-visible{outline:3px solid var(--btn-focus);outline-offset:3px}
.fbk-tab[aria-expanded="true"]{right:380px}
.fbk{position:fixed;right:0;top:50%;z-index:951;width:380px;max-height:calc(100% - 24px);overflow-y:auto;
  transform:translate(calc(100% + 12px),-50%);visibility:hidden;transition:transform .28s cubic-bezier(.2,.7,.3,1),visibility 0s linear .28s;
  background:var(--card);color:var(--ink);border:3px solid var(--line);border-right:none;box-shadow:-7px 7px 0 var(--btn-shadow);font-family:var(--body)}
.fbk.open{transform:translate(0,-50%);visibility:visible;transition:transform .28s cubic-bezier(.2,.7,.3,1),visibility 0s}
.fbk-hd{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;background:var(--header-bg);color:#fff;border-bottom:4px solid var(--header-line)}
.fbk-hd h2{margin:0;display:flex;align-items:center;gap:9px;font:900 1.05rem/1 var(--display);font-stretch:115%;letter-spacing:-.01em;text-transform:uppercase}
.fbk-hd h2 svg{color:var(--header-line)}
.fbk-x{flex:none;width:32px;height:32px;display:grid;place-items:center;padding:0;background:var(--tab-bg);color:#fff;border:2.5px solid #fff;box-shadow:3px 3px 0 var(--btn-shadow);cursor:pointer;font:800 1rem/1 var(--display)}
.fbk-x:hover{background:var(--tab-bg-hover)}
.fbk-x:focus-visible{outline:3px solid #fff;outline-offset:2px}
.fbk form{display:flex;flex-direction:column;gap:11px;padding:14px 16px 16px;margin:0}
.fbk p{margin:0;font-size:.95rem;line-height:1.4}
.fbk-lab{display:block;margin-bottom:-5px;font:700 .7rem/1.2 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}
.fbk-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;border:0}
.fbk-chip{padding:7px 10px;background:var(--card);color:var(--ink);border:2.5px solid var(--line);box-shadow:3px 3px 0 var(--btn-shadow);cursor:pointer;
  font:800 .74rem/1 var(--display);letter-spacing:.02em;text-transform:uppercase;transition:translate .12s var(--spring),box-shadow .12s ease,background-color .15s}
.fbk-chip[aria-checked="true"]{background:var(--accent);color:var(--accent-fg);translate:-2px -2px;box-shadow:5px 5px 0 var(--btn-shadow)}
.fbk-chip:focus-visible{outline:3px solid var(--btn-focus);outline-offset:2px}
.fbk textarea,.fbk input{width:100%;margin:0;padding:9px 10px;background:var(--bg);color:var(--ink);border:2.5px solid var(--line);border-radius:0;font:500 .95rem/1.35 var(--body)}
.fbk textarea{height:110px;resize:vertical;min-height:70px}
.fbk textarea:focus,.fbk input:focus{outline:3px solid var(--btn-focus);outline-offset:0}
.fbk-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.fbk-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.fbk-send{padding:11px 16px;background:var(--accent);color:var(--accent-fg);border:3px solid var(--line);box-shadow:4px 4px 0 var(--btn-shadow);cursor:pointer;
  font:800 .85rem/1 var(--display);letter-spacing:.02em;text-transform:uppercase;transition:translate .12s var(--spring),box-shadow .12s ease}
.fbk-send:hover:not(:disabled){translate:-2px -2px;box-shadow:6px 6px 0 var(--btn-shadow)}
.fbk-send:active:not(:disabled){translate:4px 4px;box-shadow:0 0 0 var(--btn-shadow)}
.fbk-send:disabled{opacity:.6;cursor:default}
.fbk-send:focus-visible{outline:3px solid var(--btn-focus);outline-offset:3px}
.fbk-count{font:500 .72rem/1 var(--mono);color:var(--mute)}
.fbk-msg{margin:0;padding:8px 10px;border:2.5px solid var(--line);font:600 .88rem/1.35 var(--body)}
.fbk-msg.err{background:#fde8e6;color:#8a1c12;border-color:#8a1c12}
.fbk-msg.ok{background:#e3f5e8;color:#145c2c;border-color:#145c2c}
.fbk-note{font:500 .72rem/1.4 var(--mono);color:var(--mute)}
.fbk-dim{display:none}
html[data-intro] .fbk-tab,html[data-intro] .fbk{display:none}
@media (prefers-reduced-motion:reduce){.fbk-tab,.fbk,.fbk.open,.fbk-chip,.fbk-send{transition:none}}
/* phones: a slimmer tab, and the form comes up from the bottom as a sheet */
@media (max-width:820px){
  .fbk-tab{gap:7px;padding:12px 7px;font-size:.7rem}
  .fbk-tab svg{width:18px;height:18px}
  .fbk-tab[aria-expanded="true"]{right:0;visibility:hidden}
  .fbk{top:auto;bottom:0;left:0;right:0;width:auto;max-height:88%;transform:translateY(calc(100% + 12px));border-right:3px solid var(--line);border-bottom:none;box-shadow:0 -6px 0 var(--btn-shadow);
    padding-bottom:env(safe-area-inset-bottom,0px)}
  .fbk.open{transform:translateY(0)}
  .fbk-dim{display:block;position:fixed;inset:0;z-index:949;background:rgba(15,20,30,.45);opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s linear .2s}
  .fbk-dim.open{opacity:1;visibility:visible;transition:opacity .2s}
}
`;

const Icon = ({ size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
    <path d="M4 4h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M8 8.5h8M8 11.5h5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export default function Feedback() {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [hp, setHp] = useState("");          // a hidden field only bots fill in
  const [state, setState] = useState({ kind: "idle", text: "" });   // idle | sending | ok | err
  const tabRef = useRef(null), panelRef = useRef(null), textRef = useRef(null);

  // Esc closes; a click outside the form closes it too (what was typed is kept)
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") { setOpen(false); tabRef.current && tabRef.current.focus(); } };
    const onDown = (e) => { if (panelRef.current && !panelRef.current.contains(e.target) && tabRef.current && !tabRef.current.contains(e.target)) setOpen(false); };
    // the lessons run in frames, and a click inside a frame never reaches this page: close when the focus moves into the
    // frame under the pointer (a frame that takes the focus by itself, e.g. while it loads, leaves the form open)
    let over = null;
    const onOver = (e) => { over = e.target && e.target.tagName === "IFRAME" ? e.target : null; };
    const onBlur = () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === "IFRAME" && a === over) setOpen(false); }, 0);
    document.addEventListener("keydown", onKey); document.addEventListener("pointerdown", onDown); document.addEventListener("pointerover", onOver); window.addEventListener("blur", onBlur);
    const t = setTimeout(() => textRef.current && textRef.current.focus({ preventScroll: true }), 120);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); document.removeEventListener("pointerover", onOver); window.removeEventListener("blur", onBlur); clearTimeout(t); };
  }, [open]);

  const close = () => { setOpen(false); tabRef.current && tabRef.current.focus(); };

  const send = async (e) => {
    e.preventDefault();
    if (state.kind === "sending") return;
    const msg = message.trim(), mail = email.trim();
    if (!msg) { setState({ kind: "err", text: "Write a message first." }); textRef.current && textRef.current.focus(); return; }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setState({ kind: "err", text: "That email address doesn't look right. Check it, or leave it empty." }); return; }
    const now = Date.now();
    while (sent.length && now - sent[0] > 600000) sent.shift();
    if (sent.length >= 5) { setState({ kind: "err", text: "Thanks! You've sent a few already. Please wait a few minutes before sending another." }); return; }
    const done = () => { sent.push(now); setState({ kind: "ok", text: "Thanks! Your message is on its way." }); setMessage(""); setTopic(""); setEmail(""); };
    if (hp) { done(); return; }   // a bot filled the hidden field: act as if sent, send nothing
    setState({ kind: "sending", text: "" });
    const cur = document.querySelector('.hd .tab[aria-current="page"]');
    const page = cur ? cur.textContent.replace(/new$/i, "").trim() : "";
    const body = new FormData();   // plain form data: the browser sends it straight away, with no extra permission check first
    body.append("access_key", ACCESS_KEY);
    body.append("subject", `Drones 101 feedback: ${topic || "General"}`);
    body.append("from_name", "Drones 101 feedback tab");
    body.append("Topic", topic || "General");
    body.append("Page", page || "(unknown)");
    body.append("message", msg);
    if (mail) body.append("email", mail);   // Web3Forms makes this the reply-to address
    try {
      const r = await fetch("https://api.web3forms.com/submit", { method: "POST", headers: { Accept: "application/json" }, body });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) { done(); return; }
      setState({ kind: "err", text: "Sorry, it didn't send. Please try again in a moment." });
    } catch (err) {
      setState({ kind: "err", text: "Sorry, it didn't send. Check your connection and try again." });
    }
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <button ref={tabRef} type="button" className="fbk-tab" aria-expanded={open} aria-controls="fbk-panel"
        onClick={() => (open ? close() : setOpen(true))}>
        <Icon />Feedback / Say hi
      </button>
      <div className={"fbk-dim" + (open ? " open" : "")} aria-hidden="true" />
      <div ref={panelRef} id="fbk-panel" className={"fbk" + (open ? " open" : "")} role="dialog" aria-labelledby="fbk-title" inert={open ? undefined : ""}>
        <div className="fbk-hd">
          <h2 id="fbk-title"><Icon />Feedback &amp; contact</h2>
          <button type="button" className="fbk-x" aria-label="Close" onClick={close}>✕</button>
        </div>
        <form onSubmit={send} noValidate>
          <p>Spotted a mistake, got an idea, or just want to say hi? Send me a note.</p>
          <span className="fbk-lab" id="fbk-topic">What&apos;s it about?</span>
          <div className="fbk-chips" role="radiogroup" aria-labelledby="fbk-topic">
            {TOPICS.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={topic === t} className="fbk-chip"
                onClick={() => setTopic(topic === t ? "" : t)}>{t}</button>
            ))}
          </div>
          <label className="fbk-lab" htmlFor="fbk-text">Message</label>
          <textarea ref={textRef} id="fbk-text" value={message} maxLength={MAX} placeholder="Type your message here"
            onChange={(e) => { setMessage(e.target.value); if (state.kind !== "sending") setState({ kind: "idle", text: "" }); }} />
          <label className="fbk-lab" htmlFor="fbk-mail">Your email (optional, if you&apos;d like a reply)</label>
          <input id="fbk-mail" type="email" value={email} maxLength={200} autoComplete="email" placeholder="you@example.com"
            onChange={(e) => { setEmail(e.target.value); if (state.kind === "err") setState({ kind: "idle", text: "" }); }} />
          <div className="fbk-hp" aria-hidden="true">
            <label>Leave this empty<input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label>
          </div>
          {state.text && <p className={"fbk-msg " + state.kind} role={state.kind === "err" ? "alert" : "status"}>{state.text}</p>}
          <div className="fbk-row">
            <button type="submit" className="fbk-send" disabled={state.kind === "sending"}>{state.kind === "sending" ? "Sending…" : "Send message"}</button>
            {message.length > MAX - 300 && <span className="fbk-count">{message.length} / {MAX}</span>}
          </div>
          <span className="fbk-note">Goes straight to me. Nothing you send is shown on the site.</span>
        </form>
      </div>
    </>
  );
}
