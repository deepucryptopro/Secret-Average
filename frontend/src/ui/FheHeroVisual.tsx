import { useState } from "react";
import { LockKeyhole } from "lucide-react";

const INPUTS = [
  { id: "a", num: "27", cipher: "0x9f3a", y: 66 },
  { id: "b", num: "73", cipher: "0x4c18", y: 155 },
  { id: "c", num: "50", cipher: "0x7e22", y: 244 },
] as const;

export function FheHeroVisual() {
  const [showCipher, setShowCipher] = useState(false);

  return (
    <div
      className="fhe-visual"
      role="img"
      aria-label="Illustrative diagram showing three encrypted player numbers 27, 73, and 50 flowing into an FHE compute cube and producing an encrypted average and encrypted 2/3 target."
    >
      <div className="fhe-glow" aria-hidden="true" />

      {/* Connecting Gold Fiber SVG Layer */}
      <svg className="fhe-wires" viewBox="0 0 540 310" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="wireIn" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F5C842" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#F5C842" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="wireOut" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F5C842" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#F5C842" stopOpacity="0.4" />
          </linearGradient>
          <linearGradient id="cubeTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2B2412" />
            <stop offset="100%" stopColor="#14130F" />
          </linearGradient>
          <linearGradient id="cubeLeft" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1F1A0D" />
            <stop offset="100%" stopColor="#0E0F12" />
          </linearGradient>
          <linearGradient id="cubeRight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B3014" />
            <stop offset="100%" stopColor="#111216" />
          </linearGradient>
        </defs>

        {/* Left curved paths: 3 inputs -> FHE cube */}
        <path d="M 118 66 C 170 66, 168 128, 212 136" stroke="url(#wireIn)" strokeWidth="1.6" />
        <path d="M 118 155 L 212 155" stroke="url(#wireIn)" strokeWidth="1.8" />
        <path d="M 118 244 C 170 244, 168 182, 212 174" stroke="url(#wireIn)" strokeWidth="1.6" />

        {/* Subtle glowing input dots */}
        <circle cx="118" cy="66" r="3" fill="#F5C842" />
        <circle cx="118" cy="155" r="3" fill="#F5C842" />
        <circle cx="118" cy="244" r="3" fill="#F5C842" />

        {/* Right curved paths: FHE cube -> 2 encrypted outputs */}
        <path d="M 318 140 C 356 132, 356 105, 392 105" stroke="url(#wireOut)" strokeWidth="1.6" />
        <path d="M 318 172 C 356 180, 356 205, 392 205" stroke="url(#wireOut)" strokeWidth="1.6" />
        <circle cx="392" cy="105" r="3" fill="#F5C842" />
        <circle cx="392" cy="205" r="3" fill="#F5C842" />

        {/* Isometric Glowing FHE Compute Cube */}
        <g transform="translate(265, 155)">
          {/* Soft floor shadow */}
          <ellipse cx="0" cy="70" rx="56" ry="12" fill="rgba(245,200,66,0.16)" />

          {/* Cube Top Face */}
          <polygon
            points="0,-60 54,-30 0,0 -54,-30"
            fill="url(#cubeTop)"
            stroke="#F5C842"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Top inner circuit traces */}
          <path d="M -26 -29 L 0 -43 L 26 -29" stroke="#F5C842" strokeOpacity="0.45" strokeWidth="1" />
          <path d="M -14 -22 L 0 -30 L 14 -22" stroke="#F5C842" strokeOpacity="0.3" strokeWidth="1" />

          {/* Cube Left Face */}
          <polygon
            points="-54,-30 0,0 0,62 -54,32"
            fill="url(#cubeLeft)"
            stroke="#F5C842"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Left circuit trace lines */}
          <path d="M -42 -12 L -14 3 L -14 26" stroke="#F5C842" strokeOpacity="0.28" strokeWidth="1" />
          <path d="M -42 12 L -28 20 L -28 38" stroke="#F5C842" strokeOpacity="0.28" strokeWidth="1" />

          {/* Cube Right Face */}
          <polygon
            points="0,0 54,-30 54,32 0,62"
            fill="url(#cubeRight)"
            stroke="#F5C842"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Right circuit traces */}
          <path d="M 14 14 L 40 0 L 40 22" stroke="#F5C842" strokeOpacity="0.32" strokeWidth="1" />
          <path d="M 14 36 L 30 27 L 30 42" stroke="#F5C842" strokeOpacity="0.25" strokeWidth="1" />
          <circle cx="40" cy="22" r="2" fill="#F5C842" opacity="0.8" />
          <circle cx="14" cy="36" r="2" fill="#F5C842" opacity="0.6" />

          {/* Center Front Vertical Highlight Edge */}
          <line x1="0" y1="0" x2="0" y2="62" stroke="#FFDA66" strokeWidth="2" />

          {/* Crisp FHE Monogram on Left Face */}
          <text
            x="-27"
            y="21"
            textAnchor="middle"
            fill="#F5C842"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="16"
            fontWeight="600"
            letterSpacing="1"
            transform="skewY(28) translate(0, 14)"
          >
            FHE
          </text>
        </g>
      </svg>

      {/* Left 3 Interactive Floating Input Tiles */}
      <div className="fhe-inputs">
        {INPUTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`fhe-node ${showCipher ? "is-cipher" : ""}`}
            onClick={() => setShowCipher((v) => !v)}
            title="Click to toggle illustrative plaintext vs ciphertext"
          >
            <span className="fhe-node-icon" aria-hidden="true">
              <LockKeyhole size={14} strokeWidth={1.9} />
            </span>
            <span className="fhe-node-val" translate="no">
              {showCipher ? item.cipher : item.num}
            </span>
          </button>
        ))}
      </div>

      {/* Right 2 Encrypted Output Tiles */}
      <div className="fhe-outputs">
        <div className="fhe-out-node">
          <span className="fhe-node-icon" aria-hidden="true">
            <LockKeyhole size={14} strokeWidth={1.9} />
          </span>
          <span className="fhe-out-copy">
            <strong>Average</strong>
            <span>(Encrypted)</span>
          </span>
        </div>
        <div className="fhe-out-node">
          <span className="fhe-node-icon" aria-hidden="true">
            <LockKeyhole size={14} strokeWidth={1.9} />
          </span>
          <span className="fhe-out-copy">
            <strong>2/3 Target</strong>
            <span>(Encrypted)</span>
          </span>
        </div>
      </div>

      <span className="fhe-caption">Illustrative example · Tap numbers to view ciphertext</span>
    </div>
  );
}
