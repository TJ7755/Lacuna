// PROTOTYPE, throwaway. Help, rewritten for this interface: a question opens into its answer where it stands.
import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { SearchIcon } from '../components/ui/icons';
import { Head, type PageKeys } from './side';

export type Where =
  | 'intro'
  | 'keys'
  | 'add'
  | 'lessons'
  | 'cards'
  | 'questions'
  | 'progress'
  | 'exams'
  | 'bring'
  | 'lines'
  | 'share'
  | 'class'
  | 'merge'
  | 'data'
  | 'connections'
  | 'studying'
  | 'course';
interface Topic {
  q: string;
  a: string;
  go?: [string, Where];
  also?: string;
}
const TOPICS: [string, Topic[]][] = [
  [
    'Studying',
    [
      {
        q: 'What do the bars mean?',
        a: 'A bar’s height is your chance of remembering that card on exam day. Coloured bars are due and lime bars are done.',
        go: ['Try a few cards', 'intro'],
        also: 'chart graph colour',
      },
      {
        q: 'Which grade should I choose?',
        a: 'Choose Again if you forgot, Hard if you struggled, Good if you remembered or Easy if it took no effort. Again brings the card back sooner.',
        also: 'again hard good easy',
      },
      {
        q: 'I pressed the wrong grade',
        a: 'Press U or choose Undo for today’s grades.',
        also: 'mistake undo',
      },
      {
        q: 'When is a card due?',
        a: 'A card returns just before your chance of remembering it drops below your target. Higher targets mean more reviews.',
        go: ['Change the target', 'course'],
        also: 'fsrs schedule algorithm interval retention',
      },
      {
        q: 'Can I type my answers?',
        a: 'Choose typing when editing a card or in Settings for all cards.',
        go: ['Studying settings', 'studying'],
        also: 'typing',
      },
      {
        q: 'How are typed answers marked?',
        a: 'Your device checks spelling, numbers and exact matches. With AI marking on, other answers are sent away to be marked. You can change any mark.',
        go: ['AI marking', 'connections'],
        also: 'jev ai privacy',
      },
      {
        q: 'Can I use only the keyboard?',
        a: 'Press ? to see all shortcuts.',
        go: ['Show the keys', 'keys'],
        also: 'shortcuts',
      },
    ],
  ],
  [
    'Writing',
    [
      {
        q: 'How do I make a card?',
        a: 'Press N, fill in Front, press Tab, fill in Back and save.',
        go: ['Open cards', 'cards'],
        also: 'create new flashcard',
      },
      {
        q: 'How do I hide words?',
        a: 'Choose Cloze, select words and press Cmd or Ctrl Shift C.',
        also: 'cloze gap blank',
      },
      {
        q: 'How do I use a diagram?',
        a: 'Choose More and select a picture. Drag over each part to hide it and add an answer.',
        also: 'image occlusion label picture',
      },
      {
        q: 'How do I learn a poem or a speech?',
        a: 'Paste the text and practise line by line. In scripts, only your part is hidden.',
        go: ['Learn by heart', 'lines'],
        also: 'recite sequence lines verse script',
      },
      {
        q: 'How do I import cards from Anki, Quizlet or a spreadsheet?',
        a: 'Paste one card per line or open a file. Anki imports can keep pictures, sounds and progress.',
        go: ['Import cards', 'bring'],
        also: 'import csv apkg',
      },
      {
        q: 'How do I write exam questions?',
        a: 'Write the question, press Tab and put each mark on a separate line.',
        go: ['Open questions', 'questions'],
        also: 'mark scheme practice',
      },
      {
        q: 'I deleted something by mistake',
        a: 'Press U or choose Restore. For older changes, restore a copy.',
        go: ['Restore points', 'data'],
        also: 'recover undo backup',
      },
    ],
  ],
  [
    'Exams',
    [
      {
        q: 'How do I set an exam date?',
        a: 'In Progress, add an exam, choose lessons and set the date.',
        go: ['Open exams', 'exams'],
        also: 'calendar',
      },
      {
        q: 'What if two exams share a lesson?',
        a: 'The earlier exam takes priority, then the later one.',
      },
      {
        q: 'What should I revise first?',
        a: 'Choose Weakest in Progress to practise cards you’re most likely to forget.',
        go: ['Open progress', 'progress'],
        also: 'weak priorities',
      },
    ],
  ],
  [
    'Other people',
    [
      {
        q: 'How do I share a course?',
        a: 'Share the same link for the course and updates. Your progress stays private.',
        go: ['Share a course', 'share'],
        also: 'send publish friend',
      },
      {
        q: 'How do I join my teacher’s class?',
        a: 'Type the eight-character class code. You choose whether your teacher sees how you are doing.',
        go: ['Join a class', 'class'],
        also: 'pupil student code',
      },
      {
        q: 'Can I combine two courses?',
        a: 'Copy lessons between courses without losing card progress.',
        go: ['Merge courses', 'merge'],
        also: 'join',
      },
    ],
  ],
  [
    'Your data',
    [
      {
        q: 'Where is my work kept?',
        a: 'Your work stays in this browser on this device. Back it up before clearing browser data or you’ll lose it.',
        go: ['Back up', 'data'],
        also: 'storage account cloud privacy',
      },
      {
        q: 'Can I use Lacuna on two devices?',
        a: 'Pair them in Settings. Transfers are encrypted.',
        go: ['Pair a device', 'data'],
        also: 'sync phone',
      },
      {
        q: 'Does it work offline?',
        a: 'Yes, once it has opened. Sharing, classes, syncing and AI marking need a connection.',
        also: 'internet',
      },
    ],
  ],
];

export function Help({
  onGo,
  onClose,
  keys,
}: {
  onGo: (to: Where) => void;
  onClose: () => void;
  keys: PageKeys;
}) {
  const [text, setText] = useState(''),
    [open, setOpen] = useState<string>(),
    box = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  const words = text.toLowerCase().split(/\s+/).filter(Boolean),
    found = TOPICS.map(
      ([name, topics]) =>
        [
          name,
          topics.filter((t) => {
            const all = `${t.q} ${t.also ?? ''} ${t.a}`.toLowerCase();
            return words.every((w) => all.includes(w));
          }),
        ] as const,
    ).filter(([, t]) => t.length);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  const step = (d: number) => {
    const rows = [...list.current!.querySelectorAll<HTMLElement>('.topic > button')],
      i = rows.indexOf(document.activeElement as HTMLElement);
    if (i + d < 0) box.current?.focus();
    else rows[Math.min(rows.length - 1, i + d)]?.focus();
  };
  keys.current = (k) => {
    if (k === 'ArrowDown') step(1);
    else if (k === 'ArrowUp') step(-1);
    else if (k === '/') box.current?.focus();
    else return false;
    return true;
  };
  return (
    <>
      <Head
        acts={
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
        }
      >
        <span className="name">Help</span>
      </Head>
      <label className="find">
        <SearchIcon width={20} height={20} />
        <input
          ref={box}
          aria-label="Search help"
          placeholder="What are you stuck on?"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') step(1);
            else if (e.key === 'Enter') {
              const one = found[0]?.[1][0];
              if (one) {
                setOpen(one.q);
                step(1);
              }
            } else if (e.key === 'Escape') {
              if (text) setText('');
              else onClose();
            } else return;
            e.preventDefault();
            e.stopPropagation();
          }}
        />
      </label>
      <div className="topics" ref={list}>
        {found.map(([name, topics]) => (
          <section key={name}>
            <h2>{name}</h2>
            {topics.map((t) => (
              <div key={t.q} className="topic" data-open={open === t.q || undefined}>
                <button
                  data-press="none"
                  aria-expanded={open === t.q}
                  onClick={() => setOpen(open === t.q ? undefined : t.q)}
                >
                  {t.q}
                </button>
                <div className="told" inert={open !== t.q}>
                  <div>
                    <p>{t.a}</p>
                    {t.go && (
                      <Button variant="secondary" size="sm" onClick={() => onGo(t.go![1])}>
                        {t.go[0]}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </section>
        ))}
        {!found.length && <p className="aside">No matching answers.</p>}
      </div>
    </>
  );
}

/** An address with nothing behind it. A lacuna is a gap, and leaving closes it. */
export function Lost({
  bars,
  onHome,
  onSearch,
  keys,
  m,
}: {
  bars: number[];
  onHome: () => void;
  onSearch: () => void;
  keys: PageKeys;
  m: number;
}) {
  const [shut, close] = useState(false),
    at = Math.floor(bars.length * 0.62);
  const home = () => {
    close(true);
    setTimeout(onHome, 180 * m);
  };
  keys.current = (k) => {
    if (k !== ' ') return false;
    home();
    return true;
  };
  return (
    <>
      <Head>
        <span className="name">Lacuna</span>
      </Head>
      <div className="chart">
        <span className="strip live gapped" data-shut={shut || undefined} aria-hidden="true">
          {bars.map((h, i) => (
            <i key={i} data-gap={i === at || undefined} style={{ transform: `scaleY(${h})` }} />
          ))}
        </span>
      </div>
      <div className="study">
        <div className="words">
          <h2>There is nothing here</h2>
          <p>The link may be old, or missing a letter.</p>
        </div>
        <div className="last act two">
          <Button variant="primary" size="lg" onClick={home}>
            Go to today
          </Button>
          <Button variant="ghost" onClick={onSearch}>
            Search
          </Button>
        </div>
      </div>
    </>
  );
}
