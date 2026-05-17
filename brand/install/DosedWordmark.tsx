/**
 * DOSED · Primary wordmark + D-mark React components
 *
 * Self-contained, fully inline SVG — no external assets required.
 * Drop into your /components directory and import.
 *
 * Examples:
 *   <DosedWordmark />                     // primary, dark-bg default
 *   <DosedWordmark variant="on-light" />
 *   <DosedWordmark width={280} />
 *
 *   <DosedDMark size={48} />              // squircle D-tile (favicon-style)
 *   <DosedDMark size={48} variant="on-light" />
 */

import type { CSSProperties } from 'react';

// ── Brand tokens ──────────────────────────────────────────────
const NEAR_BLACK = '#0C0C0F';
const WARM_WHITE = '#F0EEEB';
const GOLD       = '#DCC08C';

// ──────────────────────────────────────────────────────────────
// Wordmark
// ──────────────────────────────────────────────────────────────

type WordmarkVariant = 'on-dark' | 'on-light' | 'mono-white' | 'mono-black' | 'mono-gold';

type DosedWordmarkProps = {
  variant?: WordmarkVariant;
  width?: number | string;
  color?: string;
  dotColor?: string;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
};

const WORDMARK_PRESETS: Record<WordmarkVariant, { text: string; dot: string }> = {
  'on-dark':    { text: WARM_WHITE, dot: GOLD },
  'on-light':   { text: NEAR_BLACK, dot: GOLD },
  'mono-white': { text: WARM_WHITE, dot: 'transparent' },
  'mono-black': { text: NEAR_BLACK, dot: 'transparent' },
  'mono-gold':  { text: GOLD,       dot: 'transparent' },
};

export function DosedWordmark({
  variant = 'on-dark',
  width = 240,
  color,
  dotColor,
  ariaLabel = 'DOSED',
  className,
  style,
}: DosedWordmarkProps) {
  const preset = WORDMARK_PRESETS[variant];
  const textFill = color ?? preset.text;
  const dotFill  = dotColor ?? preset.dot;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      viewBox="0 0 6043.500 1964.800"
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={{ display: 'inline-block', ...style }}
    >
      <g transform="translate(1244.250,1328.400) scale(1,-1)"><path d="M270 -14C360 -14 403 22 426 60H444V0H568V700H442V439H424C403 474 360 510 270 510C150 510 46 418 46 256V240C46 78 151 -14 270 -14ZM308 96C231 96 172 147 172 243V253C172 349 230 400 308 400C386 400 444 349 444 253V243C444 147 385 96 308 96Z" fill={textFill}/></g><g transform="translate(1942.250,1328.400) scale(1,-1)"><path d="M306 -14C454 -14 566 80 566 240V256C566 416 454 510 306 510C158 510 46 416 46 256V240C46 80 158 -14 306 -14ZM306 98C229 98 172 150 172 243V253C172 346 228 398 306 398C384 398 440 346 440 253V243C440 150 383 98 306 98Z" fill={textFill}/></g><g transform="translate(2624.250,1328.400) scale(1,-1)"><path d="M276 -14C402 -14 484 45 484 149C484 253 396 285 284 305L256 310C210 318 182 331 182 363C182 392 208 410 256 410C304 410 338 391 349 340L466 376C443 456 367 510 256 510C138 510 60 455 60 357C60 259 146 220 250 201L278 196C337 185 362 171 362 140C362 109 334 86 276 86C218 86 171 108 158 178L42 148C59 44 146 -14 276 -14Z" fill={textFill}/></g><g transform="translate(3228.250,1328.400) scale(1,-1)"><path d="M296 -14C432 -14 491 63 519 116L416 170C399 132 370 96 300 96C230 96 177 143 174 211H535V254C535 406 440 510 294 510C146 510 46 410 46 254V242C46 86 147 -14 296 -14ZM175 305C184 362 225 400 293 400C358 400 401 362 407 305Z" fill={textFill}/></g><g transform="translate(3875.250,1328.400) scale(1,-1)"><path d="M270 -14C360 -14 403 22 426 60H444V0H568V700H442V439H424C403 474 360 510 270 510C150 510 46 418 46 256V240C46 78 151 -14 270 -14ZM308 96C231 96 172 147 172 243V253C172 349 230 400 308 400C386 400 444 349 444 253V243C444 147 385 96 308 96Z" fill={textFill}/></g>
<circle cx="4736.250" cy="1265.400" r="63.000" fill={dotFill}/>
    </svg>
  );
}

// ──────────────────────────────────────────────────────────────
// D-Mark (rounded-square tile — for buttons, favicons in-app, badges)
// ──────────────────────────────────────────────────────────────

type DMarkVariant = 'on-dark' | 'on-light' | 'gold-on-dark';

type DosedDMarkProps = {
  variant?: DMarkVariant;
  size?: number | string;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
};

const DMARK_PRESETS: Record<DMarkVariant, { text: string; bg: string }> = {
  'on-dark':       { text: WARM_WHITE, bg: NEAR_BLACK },
  'on-light':      { text: NEAR_BLACK, bg: WARM_WHITE },
  'gold-on-dark':  { text: GOLD,       bg: NEAR_BLACK },
};

export function DosedDMark({
  variant = 'on-dark',
  size = 48,
  ariaLabel = 'DOSED',
  className,
  style,
}: DosedDMarkProps) {
  const preset = DMARK_PRESETS[variant];
  const textFill = preset.text;
  const bgFill   = preset.bg;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={{ display: 'inline-block', ...style }}
    >
      <rect width="1024" height="1024" rx="225.280" ry="225.280" fill={bgFill}/>
<g transform="translate(269.840,782.557) scale(0.78880,-0.78880)"><path d="M270 -14C360 -14 403 22 426 60H444V0H568V700H442V439H424C403 474 360 510 270 510C150 510 46 418 46 256V240C46 78 151 -14 270 -14ZM308 96C231 96 172 147 172 243V253C172 349 230 400 308 400C386 400 444 349 444 253V243C444 147 385 96 308 96Z" fill={textFill}/></g>
    </svg>
  );
}

export default DosedWordmark;
