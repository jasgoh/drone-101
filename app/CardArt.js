// Simple line illustrations for the cards. Swap any of them for a real picture later.
const ink = "var(--ink)";
const acc = "var(--accent)";
const common = { fill: "none", stroke: ink, strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" };

const ART = {
  "flight-controller": (
    <g {...common}>
      <rect x="62" y="22" width="76" height="76" rx="8" fill="var(--card)" />
      <circle cx="74" cy="34" r="4" /><circle cx="126" cy="34" r="4" /><circle cx="74" cy="86" r="4" /><circle cx="126" cy="86" r="4" />
      <rect x="86" y="48" width="28" height="24" rx="3" fill={acc} />
      <path d="M62 50H46M62 60H46M62 70H46M138 50H154M138 60H154M138 70H154" />
    </g>
  ),
  esc: (
    <g {...common}>
      <rect x="64" y="34" width="72" height="52" rx="6" fill="var(--card)" />
      <rect x="76" y="46" width="22" height="16" rx="2" fill={acc} />
      <path d="M136 46H162M136 60H162M136 74H162" />
      <path d="M64 50H40M64 70H40" stroke="#e45b4f" />
    </g>
  ),
  "power-polarity": (
    <g {...common}>
      <rect x="50" y="36" width="100" height="48" rx="6" fill="var(--card)" />
      <rect x="150" y="50" width="10" height="20" fill={acc} />
      <path d="M72 60h18M81 51v18" /><path d="M112 60h18" />
    </g>
  ),
  "radio-antennas": (
    <g {...common}>
      <path d="M100 100V44" /><circle cx="100" cy="38" r="6" fill={acc} />
      <path d="M78 26a32 32 0 0 0 0 24M122 26a32 32 0 0 1 0 24M62 18a52 52 0 0 0 0 40M138 18a52 52 0 0 1 0 40" />
      <rect x="80" y="96" width="40" height="12" rx="3" fill="var(--card)" />
    </g>
  ),
  "gps-compass": (
    <g {...common}>
      <circle cx="100" cy="60" r="38" fill="var(--card)" />
      <path d="M100 30l12 30-12 30-12-30z" fill={acc} />
      <path d="M100 18v8M100 94v8M58 60h8M134 60h8" />
    </g>
  ),
  motors: (
    <g {...common}>
      <circle cx="100" cy="60" r="38" fill="var(--card)" />
      <circle cx="100" cy="60" r="22" fill={acc} />
      <circle cx="100" cy="60" r="6" fill="var(--card)" />
      <path d="M100 98v10M72 90l-8 8M128 90l8 8" />
    </g>
  ),
  propellers: (
    <g {...common}>
      <path d="M100 60C84 40 56 34 40 44c8 18 36 26 60 16z" fill={acc} />
      <path d="M100 60c16 20 44 26 60 16-8-18-36-26-60-16z" fill={acc} />
      <circle cx="100" cy="60" r="9" fill="var(--card)" />
    </g>
  ),
  "flight-batteries": (
    <g {...common}>
      <rect x="44" y="34" width="112" height="56" rx="8" fill="var(--card)" />
      <path d="M44 52h112" />
      <rect x="156" y="48" width="14" height="28" rx="2" fill={acc} />
      <path d="M62 74h28M62 82h40" />
    </g>
  ),
  "carbon-fibre": (
    <g {...common}>
      <rect x="40" y="26" width="120" height="68" rx="10" fill="var(--card)" />
      <path d="M52 38l32 32M72 38l32 32M92 38l32 32M112 38l32 32M52 58l12 12M52 78h0" strokeWidth="2.5" />
      <circle cx="56" cy="40" r="4" fill={acc} /><circle cx="144" cy="40" r="4" fill={acc} /><circle cx="56" cy="80" r="4" fill={acc} /><circle cx="144" cy="80" r="4" fill={acc} />
    </g>
  ),
};

export default function CardArt({ slug }) {
  return (
    <svg viewBox="0 0 200 120" role="img" aria-hidden="true" className="art">
      {ART[slug] || null}
    </svg>
  );
}
