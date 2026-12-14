import { BRAVURA_GLYPHS } from './bravura';
import { staffStep, type Accidental } from '../theory/pitch';
import { KEY_SIG_FLAT_STEPS, KEY_SIG_SHARP_STEPS, keyAccidentalForLetter } from '../theory/keys';
import type { CadenceQuestion } from '../theory/cadences';

export interface CadenceMelodyStaveProps {
  readonly question: CadenceQuestion;
  /** Index of the chord currently sounding during playback, or null when idle. */
  readonly activeIndex?: number | null;
  /** Optional outcome tint applied to the final two cadence notes after answering. */
  readonly cadenceState?: 'correct' | 'wrong' | null;
  readonly className?: string;
}

const S = 14;
const K = S / 250;
const HALF_STEP = S / 2;
const TOP_LINE_Y = 44; // step 8 = F5, leaves room above for ledger lines + cadence bracket
const SVG_HEIGHT = 136;

const NOTE_SPACE: Readonly<Record<1 | 2 | 4, number>> = {
  1: 30,
  2: 48,
  4: 0,
};

function stepY(step: number): number {
  return TOP_LINE_Y + (8 - step) * HALF_STEP;
}

function glyphTransform(x: number, y: number): string {
  return `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${K.toFixed(5)},${(-K).toFixed(5)})`;
}

function accidentalGlyphKey(acc: Accidental): 'sharp' | 'flat' | 'natural' | null {
  if (acc === 1) return 'sharp';
  if (acc === -1) return 'flat';
  if (acc === 0) return 'natural';
  return null;
}

/**
 * Four-bar 4/4 soprano melody stave with bar-scoped accidentals, barlines,
 * final double barline, cadence bracket over the last two chords, and live playback highlight.
 */
export function CadenceMelodyStave({
  question,
  activeIndex = null,
  cadenceState = null,
  className,
}: CadenceMelodyStaveProps) {
  const { key, chords } = question;
  const fifths = key.fifths;
  const isSharp = fifths > 0;
  const sigCount = Math.min(7, Math.abs(fifths));
  const sigSteps = isSharp ? KEY_SIG_SHARP_STEPS.treble : KEY_SIG_FLAT_STEPS.treble;
  const sigGlyph = BRAVURA_GLYPHS[isSharp ? 'sharp' : 'flat']!;
  const sigSpacing = isSharp ? 11 : 10;

  const leftPad = 14;
  const clefX = leftPad + 4;
  const sigStartX = clefX + 38;
  const tsX = sigStartX + sigCount * sigSpacing + (sigCount > 0 ? 5 : 0);
  let x = tsX + 30;

  const barXs: number[] = [];
  interface LaidOutNote {
    readonly index: number;
    readonly x: number;
    readonly step: number;
    readonly beats: 1 | 2 | 4;
    readonly accKey: 'sharp' | 'flat' | 'natural' | null;
    readonly headWidth: number;
  }
  const laidOut: LaidOutNote[] = [];

  for (let bar = 0; bar < 4; bar++) {
    x += 14;
    const barState = new Map<string, Accidental>();
    for (let i = 0; i < chords.length; i++) {
      const chord = chords[i]!;
      if (Math.floor(chord.startBeat / 4) !== bar) continue;
      const pitch = chord.soprano;
      const step = staffStep(pitch, 'treble');
      const pitchKey = `${pitch.letter}${pitch.octave}`;
      const currentAcc = barState.get(pitchKey) ?? keyAccidentalForLetter(fifths, pitch.letter);
      let accKey: 'sharp' | 'flat' | 'natural' | null = null;
      if (pitch.accidental !== currentAcc) {
        accKey = accidentalGlyphKey(pitch.accidental);
        barState.set(pitchKey, pitch.accidental);
      }
      if (accKey) {
        x += BRAVURA_GLYPHS[accKey]!.w * K + 4;
      }
      const headKey = chord.beats === 4 ? 'whole' : chord.beats === 2 ? 'half' : 'black';
      const headWidth = BRAVURA_GLYPHS[headKey]!.w * K;
      laidOut.push({
        index: i,
        x,
        step,
        beats: chord.beats,
        accKey,
        headWidth,
      });
      x += chord.beats === 4 ? headWidth + 24 : NOTE_SPACE[chord.beats];
    }
    barXs.push(x);
  }

  const width = Math.ceil(x + 12);
  const bottomLineY = TOP_LINE_Y + 4 * S;

  const penNote = laidOut[laidOut.length - 2];
  const finNote = laidOut[laidOut.length - 1];
  const bracketY = TOP_LINE_Y - 22;

  return (
    <svg
      viewBox={`0 0 ${width} ${SVG_HEIGHT}`}
      role="img"
      aria-label={`Four-bar melody stave with ${fifths === 0 ? 'no sharps or flats' : `${Math.abs(fifths)} ${fifths > 0 ? 'sharps' : 'flats'}`}`}
      className={`h-auto w-full select-none ${className ?? ''}`}
    >
      {/* Five staff lines */}
      {[0, 1, 2, 3, 4].map((lineIdx) => {
        const y = TOP_LINE_Y + lineIdx * S;
        return (
          <line
            key={`line-${lineIdx}`}
            x1={leftPad}
            x2={width - 8}
            y1={y}
            y2={y}
            stroke="hsl(var(--ink) / 0.52)"
            strokeWidth={1.2}
          />
        );
      })}

      {/* Internal barlines */}
      {barXs.slice(0, 3).map((bx, i) => (
        <line
          key={`bar-${i}`}
          x1={bx}
          x2={bx}
          y1={TOP_LINE_Y}
          y2={bottomLineY}
          stroke="hsl(var(--ink) / 0.52)"
          strokeWidth={1.25}
        />
      ))}

      {/* Final double barline */}
      <line
        x1={width - 14}
        x2={width - 14}
        y1={TOP_LINE_Y}
        y2={bottomLineY}
        stroke="hsl(var(--ink) / 0.72)"
        strokeWidth={1.25}
      />
      <rect
        x={width - 11}
        y={TOP_LINE_Y}
        width={3.4}
        height={bottomLineY - TOP_LINE_Y}
        fill="hsl(var(--ink) / 0.85)"
      />

      {/* Treble clef */}
      <path
        d={BRAVURA_GLYPHS.gClef!.d}
        transform={glyphTransform(clefX, stepY(2))}
        fill="hsl(var(--ink))"
      />

      {/* Key signature */}
      {Array.from({ length: sigCount }, (_, i) => (
        <path
          key={`ks-${i}`}
          d={sigGlyph.d}
          transform={glyphTransform(sigStartX + i * sigSpacing, stepY(sigSteps[i]!))}
          fill="hsl(var(--ink))"
        />
      ))}

      {/* 4/4 time signature */}
      <g>
        <path
          d={BRAVURA_GLYPHS.ts4!.d}
          transform={glyphTransform(tsX, stepY(6))}
          fill="hsl(var(--ink))"
        />
        <path
          d={BRAVURA_GLYPHS.ts4!.d}
          transform={glyphTransform(tsX, stepY(2))}
          fill="hsl(var(--ink))"
        />
      </g>

      {/* Cadence bracket over last two notes */}
      {penNote && finNote && (
        <g>
          <path
            d={`M${(penNote.x - 4).toFixed(1)} ${(bracketY + 6).toFixed(1)} V${bracketY.toFixed(1)} H${(finNote.x + finNote.headWidth + 4).toFixed(1)} V${(bracketY + 6).toFixed(1)}`}
            fill="none"
            stroke="hsl(var(--ink-soft))"
            strokeWidth={1.25}
          />
          <text
            x={(penNote.x - 4 + finNote.x + finNote.headWidth + 4) / 2}
            y={bracketY - 5}
            textAnchor="middle"
            fontSize={11}
            fontWeight={600}
            fill="hsl(var(--ink-soft))"
          >
            Cadence
          </text>
        </g>
      )}

      {/* Notes */}
      {laidOut.map((note) => {
        const y = stepY(note.step);
        const isPlaying = activeIndex === note.index;
        const isCadenceNote = note.index >= chords.length - 2;
        const fill = isPlaying
          ? 'hsl(var(--accent-ink))'
          : isCadenceNote && cadenceState === 'correct'
            ? 'hsl(var(--positive))'
            : isCadenceNote && cadenceState === 'wrong'
              ? 'hsl(var(--negative))'
              : 'hsl(var(--ink))';

        const headKey = note.beats === 4 ? 'whole' : note.beats === 2 ? 'half' : 'black';
        const headGlyph = BRAVURA_GLYPHS[headKey]!;
        const accGlyph = note.accKey ? BRAVURA_GLYPHS[note.accKey]! : null;
        const stemUp = note.step < 4;
        const stemX = stemUp ? note.x + note.headWidth - 0.8 : note.x + 0.8;
        const stemEndY = stemUp ? Math.min(y - 3.5 * S, stepY(4)) : Math.max(y + 3.5 * S, stepY(4));

        const ledgers: number[] = [];
        for (let s = -2; s >= note.step; s -= 2) ledgers.push(s);
        for (let s = 10; s <= note.step; s += 2) ledgers.push(s);

        return (
          <g key={`note-${note.index}`}>
            {isPlaying && (
              <circle
                cx={note.x + note.headWidth / 2}
                cy={y}
                r={12}
                fill="hsl(var(--accent) / 0.24)"
              />
            )}
            {ledgers.map((s) => (
              <line
                key={`ledger-${note.index}-${s}`}
                x1={note.x - 5}
                x2={note.x + note.headWidth + 5}
                y1={stepY(s)}
                y2={stepY(s)}
                stroke="hsl(var(--ink) / 0.55)"
                strokeWidth={1.3}
              />
            ))}
            {accGlyph && (
              <path
                d={accGlyph.d}
                transform={glyphTransform(note.x - accGlyph.w * K - 3, y)}
                fill={fill}
              />
            )}
            <path d={headGlyph.d} transform={glyphTransform(note.x, y)} fill={fill} />
            {note.beats < 4 && (
              <line
                x1={stemX}
                x2={stemX}
                y1={stemUp ? y - 2 : y + 2}
                y2={stemEndY}
                stroke={fill}
                strokeWidth={1.45}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
