// PROTOTYPE, throwaway. Learning something word for word. A line you cannot see is a bar as long as its words, and it opens into them.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import {
  advanceRecitation,
  initialRecitationState,
  isRecitationStateFor,
  presentedLines,
  recitationPlan,
  targetLines,
} from '../pages/learn/recitation/recitationFlow';
import { Head, count, sprout, type PageKeys } from './side';
import { partsOf, sequence, title, type Piece } from './pieces';

export function Lines({
  piece,
  editing,
  onChange,
  onEdit,
  onDelete,
  onClose,
  keys,
  m,
}: {
  piece: Piece;
  editing: boolean;
  onChange: (to: Partial<Piece>) => void;
  onEdit: (on: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
  keys: PageKeys;
  m: number;
}) {
  const plan = useMemo(() => recitationPlan(sequence(piece)), [piece]),
    voices = useMemo(() => partsOf(piece.text), [piece.text]);
  const mastered = useMemo(() => new Set(piece.done), [piece.done]),
    mine = plan.lines.filter((l) => l.mine),
    state = isRecitationStateFor(plan, piece.at)
      ? piece.at
      : initialRecitationState(plan, mastered),
    { step, phase } = state;
  const [seen, setSeen] = useState(false),
    [missed, setMissed] = useState<ReadonlySet<string>>(new Set()),
    box = useRef<HTMLDivElement>(null),
    chart = useRef<HTMLDivElement>(null),
    name = useRef<HTMLInputElement>(null),
    area = useRef<HTMLTextAreaElement>(null);
  const done = step.kind === 'done',
    at = targetLines(plan, step),
    newest = presentedLines(plan, step).filter((i) => plan.lines[i]!.mine),
    asked = at.filter((i) => plan.lines[i]!.mine),
    shown = phase === 'present' ? new Set(newest) : new Set<number>();
  const visible = (i: number) => seen || shown.has(i);
  const move = (wrong: ReadonlySet<string>) => {
    const next = advanceRecitation(plan, state, wrong);
    flushSync(() => {
      setSeen(false);
      setMissed(new Set());
      onChange({ at: next.state, done: [...new Set([...piece.done, ...next.mastered])] });
    });
    box.current?.querySelector('[data-new]')?.scrollIntoView({ block: 'nearest' });
  };
  const go = () => {
    if (done) {
      onChange({ at: undefined, done: [] });
      return;
    }
    if (phase === 'present') move(new Set());
    else if (!seen) setSeen(true);
    else move(missed);
  };
  const toggle = (id: string) =>
    setMissed((s) => {
      const to = new Set(s);
      if (!to.delete(id)) to.add(id);
      return to;
    });
  const start = () => {
    if (mine.length) onEdit(false);
  };
  useLayoutEffect(() => {
    if (editing) {
      if (!piece.name) name.current?.focus();
      else area.current?.focus({ preventScroll: true });
    } else sprout(chart.current, m);
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps -- as the page changes, not as it is written
  keys.current = (k) => {
    if (editing) return false;
    if (k === ' ' || (k === 'Enter' && !(document.activeElement as HTMLElement).matches('.verse')))
      go();
    else if (seen && /^[1-9]$/.test(k) && asked[Number(k) - 1] !== undefined)
      toggle(plan.lines[asked[Number(k) - 1]!]!.itemId);
    else if (seen && (k === 'ArrowDown' || k === 'ArrowUp')) {
      const rows = [...box.current!.querySelectorAll<HTMLElement>('button.verse')],
        i = rows.indexOf(document.activeElement as HTMLElement);
      rows[
        Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + (k === 'ArrowDown' ? 1 : -1)))
      ]?.focus();
    } else if (k === 'e') onEdit(true);
    else return false;
    return true;
  };
  const sizes = [
    { value: '0', label: 'Verses' },
    ...[2, 4, 6, 8].map((n) => ({ value: `${n}`, label: `${n} lines` })),
  ].filter((o) => o.value !== '0' || /\n\s*\n/.test(piece.text.trim()));
  const longest = Math.max(1, ...mine.map((l) => l.value.length));
  return (
    <>
      <Head
        acts={
          <>
            {editing ? (
              <Button variant="ghost" onClick={onDelete}>
                Delete
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => onEdit(true)}>
                Edit
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Done
            </Button>
          </>
        }
      >
        <input
          ref={name}
          className="name"
          aria-label="Name"
          placeholder="What is it called?"
          value={piece.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Enter' && editing) area.current?.focus();
            else e.currentTarget.blur();
          }}
        />
      </Head>
      <div className="chart" ref={chart}>
        <span className="strip live" aria-hidden="true">
          {mine.map((l) => (
            <i
              key={l.itemId}
              className={mastered.has(l.itemId) ? 'fresh' : 'due'}
              style={{ transform: `scaleY(${0.3 + (0.7 * l.value.length) / longest})` }}
            />
          ))}
        </span>
      </div>
      {editing ? (
        <div className="script-in">
          <textarea
            ref={area}
            aria-label="The words to learn"
            placeholder={
              'Paste a poem, a speech or a script\n\nLeave a line between verses. In a script, begin each line with the speaker:\nMACBETH: If we should fail?'
            }
            spellCheck={false}
            value={piece.text}
            onChange={(e) => {
              const parts = partsOf(e.target.value);
              onChange({
                text: e.target.value,
                done: [],
                at: undefined,
                part: parts.includes(piece.part) ? piece.part : (parts[0] ?? ''),
              });
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') start();
              else if (e.key === 'Escape') onClose();
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          />
          <div className="group">
            {voices.length > 0 && (
              <div className="set">
                <span className="what">Your part</span>
                <div className="how">
                  <SegmentedPills
                    label="Your part"
                    value={piece.part}
                    options={voices.slice(0, 6).map((v) => ({ value: v, label: title(v) }))}
                    onChange={(part) => onChange({ part, done: [], at: undefined })}
                  />
                </div>
              </div>
            )}
            {piece.text.trim() && (
              <div className="set">
                <span className="what">Learn in groups of</span>
                <div className="how">
                  <SegmentedPills
                    label="Learn in groups of"
                    value={`${piece.size || (sizes[0]!.value === '0' ? 0 : 4)}`}
                    options={sizes}
                    onChange={(v) => onChange({ size: Number(v), at: undefined })}
                  />
                </div>
              </div>
            )}
          </div>
          <div className="last act">
            <Button
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              disabled={!mine.length}
              onClick={start}
            >
              {mine.length ? `Learn ${count(mine.length, 'line')}` : 'Learn'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="study">
          {!done && (
            <p className="lead" role="status">
              {phase === 'present'
                ? asked.length > 1
                  ? 'Read the new line'
                  : 'Read it'
                : !seen
                  ? step.kind === 'join'
                    ? 'Recite from the first line'
                    : asked.length > 1
                      ? `Say all ${asked.length} lines`
                      : 'Say it'
                  : 'Select missed lines'}
            </p>
          )}
          <div className="verses" ref={box}>
            {done ? (
              <div className="words">
                <h2>You know all of it</h2>
              </div>
            ) : (
              at.map((i) => {
                const l = plan.lines[i]!,
                  first = i > 0 && i !== at[0] && plan.chunks.some((c) => c[0] === i);
                if (!l.mine)
                  return (
                    <p key={l.itemId} className="cue" data-gap={first || undefined}>
                      <b>{title(l.speaker ?? '')}</b>
                      {l.value}
                    </p>
                  );
                const open = visible(i);
                return (
                  <button
                    key={l.itemId}
                    type="button"
                    className="verse"
                    data-press="none"
                    data-gap={first || undefined}
                    data-open={open || undefined}
                    data-new={newest.includes(i) || undefined}
                    data-miss={missed.has(l.itemId) || undefined}
                    aria-pressed={seen ? missed.has(l.itemId) : undefined}
                    aria-label={
                      open ? `${l.value}${seen ? '. Mark as missed' : ''}` : 'Hidden line'
                    }
                    disabled={!seen}
                    onClick={() => toggle(l.itemId)}
                  >
                    <span>{l.value}</span>
                  </button>
                );
              })
            )}
          </div>
          <div className="last">
            <Button variant="primary" size="lg" className="w-full max-w-md" onClick={go}>
              {done
                ? 'Start again'
                : phase === 'present'
                  ? 'Hide it'
                  : !seen
                    ? 'Check'
                    : missed.size
                      ? `Try again (${count(missed.size, 'line')} missed)`
                      : 'All right'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
