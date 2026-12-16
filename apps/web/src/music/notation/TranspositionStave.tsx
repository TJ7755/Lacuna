import { useMemo, useRef, useState } from 'react';
import { BRAVURA_GLYPHS } from './bravura';
import { KEY_SIG_FLAT_STEPS, KEY_SIG_SHARP_STEPS } from '../theory/keys';
import type { ClefId } from '../theory/pitch';
import type { TranspositionAccidental, TranspositionTimeSig } from '../theory/transposition';

interface TranspositionStaveNote {
  readonly step: number | null;
  readonly acc: TranspositionAccidental;
  readonly mark?: 'good' | 'bad' | null;
}

export interface TranspositionStaveProps {
  readonly bars?: { count: number; positions: number[]; highlight: number };
  readonly pitchBank?: boolean;
  readonly clef: ClefId;
  readonly fifths: number;
  /** Shared maximum accidental count across given & answer staves so notes align vertically. */
  readonly alignedSigCount: number;
  readonly timeSig: TranspositionTimeSig;
  readonly rhythm: readonly number[];
  readonly notes: readonly TranspositionStaveNote[];
  readonly sigWrong?: boolean;
  readonly selectedIndex?: number | null;
  readonly interactive?: boolean;
  readonly onPlaceNote?: (slotIndex: number, step: number) => void;
  readonly ariaLabel: string;
  readonly className?: string;
}

const S = 14;
const K = S / 250;
const MID_Y = 100;
const ACC_ROOM = 16;
const HEAD_W = BRAVURA_GLYPHS.black!.w * K;
const NOTE_SPACE: Readonly<Record<number, number>> = {
  0.5: 24,
  1: 34,
  2: 50,
  3: 60,
  4: 66,
};

function yOf(step: number): number {
  return MID_Y - (step - 4) * (S / 2);
}

function stepAtY(y: number): number {
  return Math.max(-6, Math.min(14, Math.round((MID_Y - y) / (S / 2) + 4)));
}

function glyphTransform(x: number, y: number): string {
  return `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${K.toFixed(5)},${(-K).toFixed(5)})`;
}

function accGlyphKey(acc: TranspositionAccidental): 'sharp' | 'flat' | 'natural' | null {
  if (acc === '#') return 'sharp';
  if (acc === 'b') return 'flat';
  if (acc === 'n') return 'natural';
  return null;
}

function isBeamStart(rhythm: readonly number[], index: number): boolean {
  let beat = 0;
  for (let k = 0; k < index; k++) beat += rhythm[k] ?? 1;
  return Number.isInteger(beat);
}

interface LayoutData {
  readonly tsX: number;
  readonly xs: readonly number[];
  readonly bars: readonly number[];
  readonly width: number;
}

function computeLayout(
  timeSig: TranspositionTimeSig,
  alignedSigCount: number,
  rhythm: readonly number[],
): LayoutData {
  const beatsPerBar = timeSig === '4/4' ? 4 : 3;
  const sigCount = Math.min(7, Math.max(0, alignedSigCount));
  const tsX = 54 + sigCount * 12 + (sigCount > 0 ? 5 : 0);
  let x = tsX + 30;
  let beat = 0;
  const xs: number[] = [];
  const bars: number[] = [];

  for (let i = 0; i < rhythm.length; i++) {
    const d = rhythm[i] ?? 1;
    if (beat % beatsPerBar === 0) x += 10;
    x += ACC_ROOM;
    xs.push(x);
    x += NOTE_SPACE[d] ?? 34;
    beat += d;
    if (beat % beatsPerBar === 0) {
      bars.push(x - 4);
    }
  }

  return { tsX, xs, bars, width: Math.ceil(x + 8) };
}

export function TranspositionStave({
  clef,
  fifths,
  alignedSigCount,
  timeSig,
  rhythm,
  notes,
  bars,
  pitchBank = false,
  sigWrong = false,
  selectedIndex = null,
  interactive = false,
  onPlaceNote,
  ariaLabel,
  className,
}: TranspositionStaveProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [ghost, setGhost] = useState<{ index: number; step: number } | null>(null);

  const layout = useMemo(() => {
    const base = computeLayout(timeSig, alignedSigCount, rhythm);
    if (pitchBank)
      return {
        ...base,
        bars: [],
        xs: rhythm.map((_, i) => base.tsX + 20 + i * 40),
        width: base.tsX + 20 + rhythm.length * 40,
      };
    if (!bars) return base;
    const beats = Number(timeSig[0]);
    const left = base.tsX + 30;
    const width = beats * 76 + 16;
    return {
      tsX: base.tsX,
      width: left + width * bars.count + 6,
      bars: Array.from({ length: bars.count }, (_, i) => left + (i + 1) * width),
      xs: bars.positions.map((t) => left + Math.floor(t / beats) * width + 24 + (t % beats) * 76),
    };
  }, [timeSig, alignedSigCount, rhythm, bars, pitchBank]);

  const viewTop = 28;
  const viewHeight = 146;

  const isSharp = fifths > 0;
  const sigCount = Math.min(7, Math.abs(fifths));
  const sigSteps = isSharp
    ? clef === 'bass'
      ? KEY_SIG_SHARP_STEPS.bass
      : KEY_SIG_SHARP_STEPS.treble
    : clef === 'bass'
      ? KEY_SIG_FLAT_STEPS.bass
      : KEY_SIG_FLAT_STEPS.treble;
  const sigGlyph = BRAVURA_GLYPHS[isSharp ? 'sharp' : 'flat']!;

  const [tsTop, tsBottom] = timeSig.split('/') as ['3' | '4', '4'];
  const tsTopGlyph = BRAVURA_GLYPHS[`ts${tsTop}`]!;
  const tsBottomGlyph = BRAVURA_GLYPHS[`ts${tsBottom}`]!;

  const startsPair = (i: number) =>
    rhythm[i] === 0.5 &&
    rhythm[i + 1] === 0.5 &&
    (bars
      ? Number.isInteger(bars.positions[i]) && bars.positions[i + 1] === bars.positions[i]! + 0.5
      : isBeamStart(rhythm, i));
  // Compute stem directions, sharing stem direction for beamed quaver pairs
  const displaySteps = notes.map((n) => (n.step === null ? 4 : n.step));
  const stemUp = displaySteps.map((st) => st < 4);
  for (let i = 0; i < rhythm.length - 1; i++) {
    if (startsPair(i)) {
      const up = (displaySteps[i]! + displaySteps[i + 1]!) / 2 < 4;
      stemUp[i] = up;
      stemUp[i + 1] = up;
    }
  }

  interface StemGeom {
    sx: number;
    y0: number;
    end: number;
    up: boolean;
  }
  const stemGeoms: (StemGeom | null)[] = notes.map((n, i) => {
    const d = rhythm[i] ?? 1;
    if (pitchBank || d >= 4) return null;
    const x = layout.xs[i]!;
    const y = yOf(n.step === null ? 4 : n.step);
    const headKey = d >= 2 ? 'half' : 'black';
    const hw = BRAVURA_GLYPHS[headKey]!.w * K;
    const up = stemUp[i]!;
    const sx = up ? x + hw - 0.8 : x + 0.8;
    const end = up ? Math.min(y - 3.5 * S, yOf(4)) : Math.max(y + 3.5 * S, yOf(4));
    return { sx, y0: up ? y - 2 : y + 2, end, up };
  });

  // Beams for quaver pairs
  const beams: { x1: number; x2: number; y: number; up: boolean; unset: boolean }[] = [];
  const beamed = new Set<number>();
  for (let i = 0; i < rhythm.length - 1; i++) {
    if (startsPair(i) && !beamed.has(i)) {
      const a = stemGeoms[i];
      const b = stemGeoms[i + 1];
      if (a && b) {
        const yb = a.up ? Math.min(a.end, b.end) : Math.max(a.end, b.end);
        a.end = yb;
        b.end = yb;
        beams.push({
          x1: a.sx - 0.8,
          x2: b.sx + 0.8,
          y: yb,
          up: a.up,
          unset: notes[i]!.step === null && notes[i + 1]!.step === null,
        });
        beamed.add(i);
        beamed.add(i + 1);
      }
    }
  }

  const pointerToSvg = (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  const slotAtX = (x: number): number => {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < layout.xs.length; i++) {
      const dist = Math.abs(layout.xs[i]! + HEAD_W / 2 - x);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || !onPlaceNote) return;
    e.preventDefault();
    const pt = pointerToSvg(e);
    if (!pt || !notes.length || (bars && pt.x < layout.tsX + 24)) {
      setGhost(null);
      return;
    }
    const idx = slotAtX(pt.x);
    const step = stepAtY(pt.y);
    onPlaceNote(idx, step);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || e.pointerType === 'touch') return;
    const pt = pointerToSvg(e);
    if (!pt || !notes.length || (bars && pt.x < layout.tsX + 24)) {
      setGhost(null);
      return;
    }
    setGhost({ index: slotAtX(pt.x), step: stepAtY(pt.y) });
  };

  const handlePointerLeave = () => {
    if (ghost) setGhost(null);
  };

  const beamThickness = 0.48 * S;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 ${viewTop} ${layout.width} ${viewHeight}`}
      role="img"
      aria-label={ariaLabel}
      className={`tr-stave-svg ${interactive ? 'is-interactive' : ''} ${className ?? ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {bars &&
        layout.bars.map((end, i) => {
          const start = layout.bars[i - 1] ?? layout.tsX + 30;
          const empty = !bars.positions.some((t) => Math.floor(t / Number(tsTop)) === i);
          return (
            <g key={i}>
              {empty && (
                <text
                  x={(start + end) / 2}
                  y={yOf(4) + 6}
                  textAnchor="middle"
                  fontSize={32}
                  fill="currentColor"
                  opacity={0.5}
                >
                  ?
                </text>
              )}
              {i === bars.highlight && (
                <rect
                  key={i}
                  x={start}
                  y={yOf(11)}
                  width={end - start}
                  height={98}
                  rx={6}
                  fill="hsl(var(--accent-ink) / .14)"
                />
              )}
            </g>
          );
        })}
      {/* Five stave lines */}
      {[0, 2, 4, 6, 8].map((p) => (
        <line
          key={p}
          x1={4}
          x2={layout.width - 1}
          y1={yOf(p)}
          y2={yOf(p)}
          stroke="currentColor"
          strokeWidth={1.35}
          opacity={0.48}
        />
      ))}
      {/* Internal barlines */}
      {layout.bars.slice(0, -1).map((bx, i) => (
        <line
          key={i}
          x1={bx}
          x2={bx}
          y1={yOf(8)}
          y2={yOf(0)}
          stroke="currentColor"
          strokeWidth={1.35}
          opacity={0.62}
        />
      ))}
      {!pitchBank && (
        <>
          <line
            x1={layout.width - 7}
            x2={layout.width - 7}
            y1={yOf(8)}
            y2={yOf(0)}
            stroke="currentColor"
            strokeWidth={1.35}
            opacity={0.75}
          />
          {bars?.count !== 2 && (
            <rect
              x={layout.width - 4.5}
              y={yOf(8)}
              width={3.5}
              height={yOf(0) - yOf(8)}
              fill="currentColor"
              opacity={0.85}
            />
          )}
        </>
      )}
      {/* Clef */}
      <path
        d={clef === 'bass' ? BRAVURA_GLYPHS.fClef!.d : BRAVURA_GLYPHS.gClef!.d}
        transform={glyphTransform(10, clef === 'bass' ? yOf(6) : yOf(2))}
        fill="currentColor"
      />
      {/* Key signature */}
      <g className={sigWrong ? 'tr-sig-bad' : undefined}>
        {Array.from({ length: sigCount }, (_, i) => (
          <path
            key={i}
            d={sigGlyph.d}
            transform={glyphTransform(54 + i * 12, yOf(sigSteps[i]!))}
            fill="currentColor"
          />
        ))}
      </g>
      {!pitchBank && (
        <>
          <path
            d={tsTopGlyph.d}
            transform={glyphTransform(layout.tsX, yOf(6))}
            fill="currentColor"
          />
          <path
            d={tsBottomGlyph.d}
            transform={glyphTransform(layout.tsX, yOf(2))}
            fill="currentColor"
          />
        </>
      )}{' '}
      {/* Active slot selection box */}
      {interactive &&
        selectedIndex !== null &&
        selectedIndex >= 0 &&
        selectedIndex < layout.xs.length &&
        (() => {
          const selNote = notes[selectedIndex];
          const selX = layout.xs[selectedIndex]!;
          const selDur = rhythm[selectedIndex] ?? 1;
          const selHeadKey = selDur >= 4 ? 'whole' : selDur >= 2 ? 'half' : 'black';
          const selHeadW = BRAVURA_GLYPHS[selHeadKey]!.w * K;
          const selAccKey = selNote && selNote.step !== null ? accGlyphKey(selNote.acc) : null;
          const selAccSpan = selAccKey ? BRAVURA_GLYPHS[selAccKey]!.w * K + 3 : 0;
          const pad = 9;
          const left = selX - selAccSpan - pad;
          const width = selAccSpan + selHeadW + pad * 2;
          return (
            <rect
              className="tr-selbox"
              x={left}
              y={yOf(13)}
              width={width}
              height={yOf(-5) - yOf(13)}
              rx={6}
            />
          );
        })()}
      {/* Beams */}
      {beams.map((b, i) => (
        <polygon
          key={i}
          points={`${b.x1},${b.y} ${b.x2},${b.y} ${b.x2},${b.y + (b.up ? beamThickness : -beamThickness)} ${b.x1},${b.y + (b.up ? beamThickness : -beamThickness)}`}
          fill="currentColor"
          opacity={b.unset ? 0.2 : 1}
        />
      ))}
      {/* Notes */}
      {notes.map((n, i) => {
        const x = layout.xs[i]!;
        const step = n.step === null ? 4 : n.step;
        const y = yOf(step);
        const d = rhythm[i] ?? 1;
        const headKey = d >= 4 ? 'whole' : d >= 2 ? 'half' : 'black';
        const headGlyph = BRAVURA_GLYPHS[headKey]!;
        const hw = headGlyph.w * K;
        const accKey = n.step !== null ? accGlyphKey(n.acc) : null;
        const stem = stemGeoms[i];
        const isUnset = n.step === null;
        const isSelected = interactive && selectedIndex === i;

        const ledgers: number[] = [];
        if (!isUnset) {
          for (let p = -2; p >= step; p -= 2) ledgers.push(p);
          for (let p = 10; p <= step; p += 2) ledgers.push(p);
        }

        const noteCls = [
          'tr-note',
          isUnset ? 'is-unset' : '',
          isSelected ? 'is-selected' : '',
          n.mark === 'good' ? 'is-good' : n.mark === 'bad' ? 'is-bad' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <g key={i} className={noteCls}>
            {ledgers.map((p) => (
              <line
                key={p}
                x1={x - 5}
                x2={x + hw + 5}
                y1={yOf(p)}
                y2={yOf(p)}
                stroke="currentColor"
                strokeWidth={1.8}
              />
            ))}
            {accKey && (
              <path
                d={BRAVURA_GLYPHS[accKey]!.d}
                transform={glyphTransform(x - BRAVURA_GLYPHS[accKey]!.w * K - 3, y)}
                fill="currentColor"
              />
            )}
            <path d={headGlyph.d} transform={glyphTransform(x, y)} fill="currentColor" />
            {(d === 3 || d === 1.5) && (
              <path
                d={BRAVURA_GLYPHS.dot!.d}
                transform={glyphTransform(x + hw + 4, step % 2 === 0 ? y - S / 2 : y)}
                fill="currentColor"
              />
            )}
            {stem && d === 0.5 && !beamed.has(i) && (
              <path
                d={BRAVURA_GLYPHS[stem.up ? 'flagUp' : 'flagDown']!.d}
                transform={glyphTransform(stem.sx, stem.end)}
                fill="currentColor"
              />
            )}
            {stem && (
              <line
                x1={stem.sx}
                x2={stem.sx}
                y1={stem.y0}
                y2={stem.end}
                stroke="currentColor"
                strokeWidth={1.5}
              />
            )}
          </g>
        );
      })}
      {/* Hover ghost notehead + ledger lines */}
      {interactive && ghost && ghost.index >= 0 && ghost.index < layout.xs.length && (
        <g className="tr-ghost" pointerEvents="none">
          {Array.from({ length: 12 }, (_, idx) => {
            const p = -2 - idx * 2;
            return p >= ghost.step ? (
              <line
                key={`lo-${p}`}
                x1={layout.xs[ghost.index]! - 5}
                x2={layout.xs[ghost.index]! + HEAD_W + 5}
                y1={yOf(p)}
                y2={yOf(p)}
                stroke="currentColor"
                strokeWidth={1.8}
              />
            ) : null;
          })}
          {Array.from({ length: 12 }, (_, idx) => {
            const p = 10 + idx * 2;
            return p <= ghost.step ? (
              <line
                key={`hi-${p}`}
                x1={layout.xs[ghost.index]! - 5}
                x2={layout.xs[ghost.index]! + HEAD_W + 5}
                y1={yOf(p)}
                y2={yOf(p)}
                stroke="currentColor"
                strokeWidth={1.8}
              />
            ) : null;
          })}
          <path
            d={BRAVURA_GLYPHS.black!.d}
            transform={glyphTransform(layout.xs[ghost.index]!, yOf(ghost.step))}
            fill="currentColor"
          />
        </g>
      )}
    </svg>
  );
}
