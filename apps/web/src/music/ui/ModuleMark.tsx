import { BRAVURA_GLYPHS } from '../notation/bravura';
import type { MusicModuleId } from '../store/musicCourse';

function glyph(name: string, x: number, y: number, scale: number) {
  return (
    <path
      d={BRAVURA_GLYPHS[name]!.d}
      transform={`translate(${x} ${y}) scale(${scale} ${-scale})`}
      fill="currentColor"
      stroke="none"
    />
  );
}

function mark(id: MusicModuleId) {
  switch (id) {
    case 'note-reading':
      return glyph('gClef', 21, 31, 0.026);
    case 'key-signatures':
      return (
        <>
          {glyph('sharp', 14, 18, 0.034)}
          {glyph('sharp', 26, 27, 0.034)}
          {glyph('sharp', 38, 15, 0.034)}
        </>
      );
    case 'intervals':
      return (
        <>
          {glyph('whole', 9, 30, 0.032)}
          {glyph('whole', 35, 18, 0.032)}
        </>
      );
    case 'chords':
      return (
        <>
          {glyph('black', 23, 30, 0.023)}
          {glyph('black', 23, 24, 0.023)}
          {glyph('black', 23, 18, 0.023)}
          <path d="M30 30V4" />
        </>
      );
    case 'transposition':
      return (
        <>
          {glyph('black', 10, 33, 0.031)}
          {glyph('black', 38, 15, 0.031)}
          <path d="M14 24 30 13m-7 0h7l-2 7" />
        </>
      );
    case 'cadences':
      return (
        <>
          <path d="M41 12v24M46 12v24" strokeWidth="2.5" />
          {glyph('half', 18, 30, 0.024)}
          {glyph('half', 18, 24, 0.024)}
          {glyph('half', 18, 18, 0.024)}
          <path d="M25 30V5" />
        </>
      );
    case 'dictation':
      return (
        <>
          {glyph('black', 12, 33, 0.032)}
          {glyph('black', 33, 27, 0.032)}
          <path d="M21 33V11L42 5V27" />
          <path d="M21 13 42 7" strokeWidth="4" />
        </>
      );
    case 'terms':
      return (
        <text
          x="28"
          y="32"
          textAnchor="middle"
          stroke="none"
          fill="currentColor"
          fontFamily="Georgia, serif"
          fontSize="29"
          fontStyle="italic"
          fontWeight="bold"
        >
          mf
        </text>
      );
    case 'orchestral':
      return (
        <g transform="rotate(35 28 24)">
          <path d="M27 19V3h3v16M24 6h9m-9 4h9M26 16c-6-3-10 3-6 8 4-1 4 5 0 5-8 10 1 15 8 15s16-5 8-15c-4 0-4-6 0-5 4-5 0-11-6-8M28 18v21m-4-6h8M26 38l2 4 2-4z" />
        </g>
      );
    case 'world':
      return (
        <g transform="rotate(-12 28 24)">
          <ellipse cx="28" cy="10" rx="15" ry="5" />
          <path d="M13 10q0 10 10 17l-4 12q9 5 18 0l-4-12q10-7 10-17M16 19l4-5 3 9 5-8 5 8 3-9 4 5M22 27q6 3 12 0M21 35q7 4 14 0" />
        </g>
      );
  }
}

export function ModuleMark({ id }: { id: MusicModuleId }) {
  return (
    <svg
      className="module-mark"
      aria-hidden="true"
      viewBox="0 0 56 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M1 12H55M1 18H55M1 24H55M1 30H55M1 36H55" opacity=".26" strokeWidth="1" />
      {mark(id)}
    </svg>
  );
}
