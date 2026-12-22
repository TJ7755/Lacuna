import { useEffect, useEffectEvent, useState } from 'react';
import { CourseFoot } from '../../components/course/CourseFoot';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import {
  ACTION_LABELS,
  bindingError,
  formatBinding,
  useShortcutBindings,
  type LearnAction,
} from '../../state/shortcutBindings';
import { SettingRow, SettingsGroup } from './SettingsUi';

const ROWS: { label: string; actions: LearnAction[] }[] = [
  { label: ACTION_LABELS.reveal, actions: ['reveal'] },
  { label: 'Grade', actions: ['again', 'hard', 'good', 'easy'] },
  { label: 'No or Yes', actions: ['no', 'yes'] },
  { label: ACTION_LABELS.edit, actions: ['edit'] },
  { label: ACTION_LABELS.undo, actions: ['undo'] },
  { label: ACTION_LABELS.focus, actions: ['focus'] },
  { label: ACTION_LABELS.help, actions: ['help'] },
];

export function ShortcutsSection() {
  const { bindings, setBinding, reset } = useShortcutBindings();
  const { notify } = useToast();
  const [listening, setListening] = useState<LearnAction | null>(null);

  useKeyCapture(listening !== null, {
    onCancel: () => setListening(null),
    onReject: (message) => notify(message, 'negative'),
    onCapture: (key) => {
      if (!listening) return;
      const error = bindingError(listening, key, bindings);
      if (error) {
        notify(error, 'negative');
        return;
      }
      setBinding(listening, key);
      setListening(null);
    },
  });

  return (
    <>
      <SettingsGroup id="settings-shortcuts" name="Shortcuts">
        {ROWS.map(({ label, actions }) => (
          <SettingRow key={label} label={label}>
            {actions.map((action) => (
              <button
                key={action}
                type="button"
                className="key-cap"
                aria-label={`${ACTION_LABELS[action]}: ${
                  listening === action ? 'press a key' : formatBinding(bindings[action])
                }`}
                data-listening={listening === action || undefined}
                onClick={(event) => {
                  // Safari does not focus a clicked button, and leaving it is what cancels.
                  event.currentTarget.focus();
                  setListening(listening === action ? null : action);
                }}
                onBlur={() => setListening((current) => (current === action ? null : current))}
              >
                {actions.length > 1 && <span>{ACTION_LABELS[action]}</span>}
                <kbd>{listening === action ? 'Press a key' : formatBinding(bindings[action])}</kbd>
              </button>
            ))}
          </SettingRow>
        ))}
      </SettingsGroup>
      <CourseFoot
        more={
          <Button
            variant="ghost"
            onClick={() => {
              reset();
              notify('Shortcuts reset.', 'neutral');
            }}
          >
            Reset shortcuts
          </Button>
        }
      />
    </>
  );
}

/** Takes the next key pressed anywhere, leaving text composition alone. */
function useKeyCapture(
  active: boolean,
  handlers: {
    onCapture: (key: string) => void;
    onReject: (message: string) => void;
    onCancel: () => void;
  },
) {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.isComposing ||
      event.keyCode === 229 ||
      event.repeat ||
      ['Process', 'Dead', 'Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'].includes(
        event.key,
      )
    )
      return;
    if (event.key === 'Tab') {
      handlers.onCancel();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.ctrlKey || event.metaKey || event.altKey) {
      handlers.onReject('Press one key without Ctrl, Cmd or Alt.');
      return;
    }
    if (event.key === 'Escape') {
      handlers.onCancel();
      return;
    }
    if (event.key === ' ') {
      // Firefox would otherwise click the button again when the key comes up.
      window.addEventListener('keyup', (up) => up.preventDefault(), { capture: true, once: true });
      handlers.onCapture('Space');
      return;
    }
    handlers.onCapture(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  });

  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener('keydown', listener, { capture: true });
    return () => window.removeEventListener('keydown', listener, { capture: true });
  }, [active]);
}
