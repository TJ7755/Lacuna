import { useSyncExternalStore } from 'react';
import { createLocalSetting } from './localSetting';

export type InputMode = 'keyboard' | 'touch' | 'auto';

type ResolvedInput = 'keyboard' | 'touch';
let activeInput: ResolvedInput | undefined;
let pendingInputSwitch: number | undefined;
const inputListeners = new Set<() => void>();

function setActiveInput(next: ResolvedInput) {
  if (next === activeInput) return;
  activeInput = next;
  inputListeners.forEach((listener) => listener());
}

function onPointer(event: PointerEvent) {
  if (event.pointerType === 'mouse') {
    window.clearTimeout(pendingInputSwitch);
    if (event.type === 'pointermove') setActiveInput('keyboard');
    else if (event.type === 'pointerup') {
      pendingInputSwitch = window.setTimeout(() => setActiveInput('keyboard'), 0);
    }
  } else if (
    event.type === 'pointerup' &&
    (event.pointerType === 'touch' || event.pointerType === 'pen')
  ) {
    window.clearTimeout(pendingInputSwitch);
    // Keep the pressed control mounted until the browser dispatches its click.
    pendingInputSwitch = window.setTimeout(() => setActiveInput('touch'), 0);
  }
}

function onKeyboard(event: KeyboardEvent) {
  // A software keyboard sends keydown too. Switching controls here replaces the focused field.
  if (
    event.key !== 'Tab' &&
    event.target instanceof HTMLElement &&
    (event.target.matches('input, textarea') || event.target.isContentEditable) &&
    automaticInput() === 'touch'
  )
    return;
  if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
    window.clearTimeout(pendingInputSwitch);
    setActiveInput('keyboard');
  }
}

function subscribeToInput(listener: () => void) {
  inputListeners.add(listener);
  if (inputListeners.size === 1) {
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('pointermove', onPointer, true);
    window.addEventListener('pointerup', onPointer, true);
    window.addEventListener('keydown', onKeyboard, true);
  }
  return () => {
    inputListeners.delete(listener);
    if (inputListeners.size === 0) {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('pointermove', onPointer, true);
      window.removeEventListener('pointerup', onPointer, true);
      window.removeEventListener('keydown', onKeyboard, true);
      window.clearTimeout(pendingInputSwitch);
    }
  };
}

function automaticInput(): ResolvedInput {
  return (
    activeInput ??
    (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
      ? 'touch'
      : 'keyboard')
  );
}

const setting = createLocalSetting<InputMode>({
  key: 'lacuna.inputMode',
  event: 'lacuna:input-mode',
  parse: (raw) => (raw === 'keyboard' || raw === 'touch' ? raw : 'auto'),
});

export const readInputMode = setting.read;

export function resolveInputMode(mode: InputMode): 'keyboard' | 'touch' {
  if (mode === 'auto') return automaticInput();
  return mode;
}

export const useInputMode = setting.use;

/** Whether the current resolved input mode is touch-first. */
export function useIsTouchMode(): boolean {
  const [mode] = useInputMode();
  const automatic = useSyncExternalStore(subscribeToInput, automaticInput, () => 'keyboard');
  return (mode === 'auto' ? automatic : mode) === 'touch';
}
