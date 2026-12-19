import type { MouseEvent } from 'react';
import { BRAVURA_GLYPHS } from './bravura';
import { CLEFS, staffStep, type Accidental, type ClefId, type SpelledPitch } from '../theory/pitch';
import { KEY_SIG_FLAT_STEPS, KEY_SIG_SHARP_STEPS, keyAccidentalForLetter } from '../theory/keys';

type StaveNoteState = 'default' | 'active' | 'correct' | 'wrong' | 'muted';

export interface StaveEvent {
  /** One note or a vertical chord. */
  readonly pitches: readonly SpelledPitch[];
  readonly beats?: 0.5 | 1 | 1.5 | 2 | 4;
  readonly state?: StaveNoteState;
  readonly label?: string;
  readonly forceAccidental?: boolean;
  readonly barlineAfter?: boolean;
}

export interface StaveProps {
  clef: ClefId;
  /** Number of sharps (>0) or flats (<0) in the key signature. */
  fifths?: number;
  /** An attempted signature may mix signs or skip positions. */
  signatureSigns?: readonly { sharp: boolean; index: number }[];
  timeSignature?: readonly [3 | 4, 4];
  events?: readonly StaveEvent[];
  /** Optional second (bass) stave for grand-stave cadences. */
  bassEvents?: readonly StaveEvent[];
  /** Highlight a specific event index (e.g. cursor during interactive entry). */
  selectedIndex?: number;
  /** Called when the user clicks on the stave at a given staff step (0 = bottom line). */
  onStepClick?: (step: number, eventIndex?: number) => void;
  /** Called when the user clicks a specific event slot. */
  onEventClick?: (index: number) => void;
  width?: number;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

const S = 14; // Staff space in SVG units
const K = S / 250; // Bravura font units (250/space) -> SVG units
const HALF_STEP = S / 2;

function stepY(topLineY: number, step: number): number {
  // step 8 = top line (topLineY), step 0 = bottom line (topLineY + 4 * S)
  return topLineY + (8 - step) * HALF_STEP;
}

function glyphTransform(x: number, y: number, scale = 1): string {
  return `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${(K * scale).toFixed(5)},${(-K * scale).toFixed(5)})`;
}

function stateFill(state: StaveNoteState | undefined): string {
  switch (state) {
    case 'active':
      return 'hsl(var(--accent-ink))';
    case 'correct':
      return 'hsl(var(--positive))';
    case 'wrong':
      return 'hsl(var(--negative))';
    case 'muted':
      return 'hsl(var(--ink-faint) / 0.55)';
    default:
      return 'hsl(var(--ink))';
  }
}

function accidentalGlyphKey(acc: Accidental): 'sharp' | 'flat' | 'natural' | null {
  if (acc === 1) return 'sharp';
  if (acc === -1) return 'flat';
  if (acc === 0) return 'natural';
  return null;
}

function renderStaffLines(x0: number, x1: number, topLineY: number, keyPrefix: string) {
  return [0, 1, 2, 3, 4].map((i) => {
    const y = topLineY + i * S;
    return (
      <line
        key={`${keyPrefix}-line-${i}`}
        x1={x0}
        y1={y}
        x2={x1}
        y2={y}
        stroke="hsl(var(--ink) / 0.52)"
        strokeWidth={1.15}
      />
    );
  });
}

function renderKeySignature(
  clef: ClefId,
  fifths: number,
  startX: number,
  topLineY: number,
  signs?: StaveProps['signatureSigns'],
) {
  const symbols =
    signs ??
    Array.from({ length: Math.min(7, Math.abs(fifths)) }, (_, index) => ({
      sharp: fifths > 0,
      index,
    }));
  return symbols.map(({ sharp, index }, i) => {
    const step = (sharp ? KEY_SIG_SHARP_STEPS : KEY_SIG_FLAT_STEPS)[clef][index]!;
    const glyph = BRAVURA_GLYPHS[sharp ? 'sharp' : 'flat']!;
    const x = startX + i * (signs || sharp ? 10.5 : 9.5);
    const y = stepY(topLineY, step);
    return (
      <path
        key={`ks-${clef}-${i}`}
        d={glyph.d}
        transform={glyphTransform(x, y)}
        fill="hsl(var(--ink))"
      />
    );
  });
}

function renderSingleEvent(
  event: StaveEvent,
  x: number,
  clef: ClefId,
  fifths: number,
  topLineY: number,
  isSelected: boolean,
  keyPrefix: string,
) {
  const fill = stateFill(isSelected && !event.state ? 'active' : event.state);
  const beats = event.beats ?? 4;
  const isWhole = beats >= 4;
  const isHalf = beats === 2;
  const isEighth = beats === 0.5;
  const isDotted = beats === 1.5;
  const headGlyph = BRAVURA_GLYPHS[isWhole ? 'whole' : isHalf ? 'half' : 'black']!;
  const headWidth = headGlyph.w * K;

  const steps = event.pitches.map((p) => ({ pitch: p, step: staffStep(p, clef) }));
  const sorted = [...steps].sort((a, b) => a.step - b.step);
  const minStep = sorted[0]?.step ?? 4;
  const maxStep = sorted[sorted.length - 1]?.step ?? 4;
  const avgStep = (minStep + maxStep) / 2;
  const stemUp = avgStep < 4;

  // Offset upper note of a vertical second so noteheads do not collide.
  const shifted = sorted.map(() => false);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.step - sorted[i - 1]!.step === 1 && !shifted[i - 1]) {
      shifted[i] = true;
    }
  }
  const anyShifted = shifted.some(Boolean);

  // Stagger accidentals into columns top-to-bottom so adjacent accidentals never overlap.
  const accCols: number[][] = [];
  const accColOf = sorted.map(() => -1);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const { pitch, step } = sorted[i]!;
    const keyAcc = keyAccidentalForLetter(fifths, pitch.letter);
    const showAcc = event.forceAccidental || pitch.accidental !== keyAcc;
    if (!showAcc || !accidentalGlyphKey(pitch.accidental)) continue;
    let col = 0;
    while ((accCols[col] ?? []).some((p) => Math.abs(p - step) < 6)) col++;
    (accCols[col] ??= []).push(step);
    accColOf[i] = col;
  }

  // Ledger lines below step 0 (even negative steps) and above step 8 (even steps >= 10)
  const ledgers: number[] = [];
  for (let s = -2; s >= minStep; s -= 2) ledgers.push(s);
  for (let s = 10; s <= maxStep; s += 2) ledgers.push(s);
  const ledgerRight = x + headWidth * (anyShifted ? 2 : 1) + 5;

  return (
    <g key={keyPrefix}>
      {isSelected && (
        <rect
          x={x - 12}
          y={topLineY - 22}
          width={headWidth + 24}
          height={4 * S + 44}
          rx={8}
          fill="hsl(var(--accent) / 0.14)"
          stroke="hsl(var(--accent-ink) / 0.45)"
          strokeWidth={1}
        />
      )}

      {ledgers.map((s) => (
        <line
          key={`${keyPrefix}-ledger-${s}`}
          x1={x - 5}
          x2={ledgerRight}
          y1={stepY(topLineY, s)}
          y2={stepY(topLineY, s)}
          stroke="hsl(var(--ink) / 0.52)"
          strokeWidth={1.3}
        />
      ))}

      {sorted.map(({ pitch, step }, idx) => {
        const y = stepY(topLineY, step);
        const col = accColOf[idx]!;
        const accKey = col >= 0 ? accidentalGlyphKey(pitch.accidental) : null;
        const accGlyph = accKey ? BRAVURA_GLYPHS[accKey] : null;
        const noteX = shifted[idx] ? x + headWidth - 1.2 : x;
        const accX = accGlyph && col >= 0 ? x - 4 - (col + 1) * 13 + (13 - accGlyph.w * K) : x - 13;

        return (
          <g key={`${keyPrefix}-n-${idx}`}>
            {accGlyph && <path d={accGlyph.d} transform={glyphTransform(accX, y)} fill={fill} />}
            <path d={headGlyph.d} transform={glyphTransform(noteX, y)} fill={fill} />
            {isDotted && (
              <circle
                cx={noteX + headWidth + 5.5}
                cy={step % 2 === 0 ? y - 3 : y}
                r={2.2}
                fill={fill}
              />
            )}
          </g>
        );
      })}

      {!isWhole && sorted.length > 0 && (
        <>
          <line
            x1={stemUp ? x + headWidth - 0.8 : x + 0.8}
            x2={stemUp ? x + headWidth - 0.8 : x + 0.8}
            y1={stepY(topLineY, stemUp ? minStep : maxStep)}
            y2={stepY(topLineY, stemUp ? maxStep + 7 : minStep - 7)}
            stroke={fill}
            strokeWidth={1.4}
          />
          {isEighth && (
            <path
              d={BRAVURA_GLYPHS[stemUp ? 'flagUp' : 'flagDown']!.d}
              transform={glyphTransform(
                stemUp ? x + headWidth - 0.8 : x + 0.8,
                stepY(topLineY, stemUp ? maxStep + 7 : minStep - 7),
              )}
              fill={fill}
            />
          )}
        </>
      )}

      {event.label && (
        <text
          x={x + headWidth / 2}
          y={topLineY + 4 * S + 28}
          textAnchor="middle"
          fontSize={12}
          fontWeight={600}
          fill="hsl(var(--ink-soft))"
        >
          {event.label}
        </text>
      )}
    </g>
  );
}

/**
 * Shared theme-native Bravura SVG stave.
 * Uses fixed viewBox dimensions so switching questions never causes vertical layout shift.
 */
export function Stave({
  clef,
  fifths = 0,
  signatureSigns,
  timeSignature,
  events = [],
  bassEvents,
  selectedIndex,
  onStepClick,
  onEventClick,
  width = 560,
  height,
  ariaLabel = 'Musical stave',
  className,
}: StaveProps) {
  const isGrand = Boolean(bassEvents);
  const svgHeight = height ?? (isGrand ? 224 : 138);
  const topY = isGrand ? 34 : (svgHeight - 4 * S) / 2;
  const bassTopY = topY + 4 * S + 44;

  const leftPad = 18;
  const rightPad = 18;
  const clefSpec = CLEFS[clef];
  const clefGlyph = BRAVURA_GLYPHS[clefSpec.glyph]!;
  const clefX = leftPad + 6;
  const keySigX = clefX + 36;
  const signCount = signatureSigns?.length ?? Math.abs(fifths);
  const keySigWidth = signCount ? signCount * 10.5 + 8 : 0;
  const timeSigX = keySigX + keySigWidth + 4;
  const timeSigWidth = timeSignature ? 24 : 0;
  const contentStart = timeSigX + timeSigWidth + 18;
  const contentEnd = width - rightPad - 18;
  const usable = Math.max(60, contentEnd - contentStart);

  const count = Math.max(events.length, bassEvents?.length ?? 0);
  const slotX = (index: number) =>
    count <= 1 ? contentStart + usable * 0.44 : contentStart + ((index + 0.5) / count) * usable;

  function handleSvgClick(e: MouseEvent<SVGSVGElement>) {
    if (!onStepClick && !onEventClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const svgY = ((e.clientY - rect.top) / rect.height) * svgHeight;

    let eventIndex: number | undefined;
    if (onEventClick && count > 0) {
      let closest = 0;
      let bestDist = Infinity;
      for (let i = 0; i < count; i++) {
        const d = Math.abs(svgX - slotX(i));
        if (d < bestDist) {
          bestDist = d;
          closest = i;
        }
      }
      if (bestDist >= 36) return;
      eventIndex = closest;
      onEventClick(closest);
    }

    if (onStepClick) {
      const rawStep = Math.round(8 - (svgY - topY) / HALF_STEP);
      const clamped = Math.max(-7, Math.min(15, rawStep));
      onStepClick(clamped, eventIndex);
    }
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${svgHeight}`}
      role="img"
      aria-label={ariaLabel}
      onClick={handleSvgClick}
      className={`h-auto w-full select-none ${onStepClick || onEventClick ? 'cursor-pointer' : ''} ${className ?? ''}`}
    >
      {/* Upper stave */}
      {renderStaffLines(leftPad, width - rightPad, topY, 'top')}
      <path
        d={clefGlyph.d}
        transform={glyphTransform(clefX, stepY(topY, clefSpec.anchorStep))}
        fill="hsl(var(--ink))"
      />
      {renderKeySignature(clef, fifths, keySigX, topY, signatureSigns)}

      {timeSignature && (
        <g>
          <path
            d={BRAVURA_GLYPHS[timeSignature[0] === 3 ? 'ts3' : 'ts4']!.d}
            transform={glyphTransform(timeSigX, stepY(topY, 6))}
            fill="hsl(var(--ink))"
          />
          <path
            d={BRAVURA_GLYPHS.ts4!.d}
            transform={glyphTransform(timeSigX, stepY(topY, 2))}
            fill="hsl(var(--ink))"
          />
        </g>
      )}

      {/* Closing barline */}
      <line
        x1={width - rightPad}
        y1={topY}
        x2={width - rightPad}
        y2={isGrand ? bassTopY + 4 * S : topY + 4 * S}
        stroke="hsl(var(--ink) / 0.52)"
        strokeWidth={1.6}
      />

      {/* Left connector for grand stave */}
      {isGrand && (
        <>
          <line
            x1={leftPad}
            y1={topY}
            x2={leftPad}
            y2={bassTopY + 4 * S}
            stroke="hsl(var(--ink) / 0.52)"
            strokeWidth={1.8}
          />
          {renderStaffLines(leftPad, width - rightPad, bassTopY, 'bass')}
          <path
            d={BRAVURA_GLYPHS.fClef!.d}
            transform={glyphTransform(clefX, stepY(bassTopY, CLEFS.bass.anchorStep))}
            fill="hsl(var(--ink))"
          />
          {renderKeySignature('bass', fifths, keySigX, bassTopY)}
        </>
      )}

      {/* Upper events */}
      {events.map((ev, i) => {
        const x = slotX(i);
        return (
          <g key={`ev-${i}`}>
            {renderSingleEvent(ev, x, clef, fifths, topY, selectedIndex === i, `top-${i}`)}
            {ev.barlineAfter && i < events.length - 1 && (
              <line
                x1={(x + slotX(i + 1)) / 2}
                y1={topY}
                x2={(x + slotX(i + 1)) / 2}
                y2={isGrand ? bassTopY + 4 * S : topY + 4 * S}
                stroke="hsl(var(--ink) / 0.52)"
                strokeWidth={1.2}
              />
            )}
          </g>
        );
      })}

      {/* Lower (bass) events for grand stave */}
      {bassEvents?.map((ev, i) =>
        renderSingleEvent(ev, slotX(i), 'bass', fifths, bassTopY, false, `bass-${i}`),
      )}
    </svg>
  );
}
