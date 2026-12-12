import { ImageIcon } from '../../components/ui/icons';
import { SettingsCard, SETTINGS_HEADING_ROW_CLASS } from './SettingsUi';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../components/ui/cn';
import { PALETTES, type PaletteId } from '../../state/themePalettes';
import { useTheme, type Theme } from '../../state/ThemeContext';

export function AppearanceChoices<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  optionClassName,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; preview: ReactNode }[];
  onChange: (value: T) => void;
  className: string;
  optionClassName?: string;
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  function navigate(event: KeyboardEvent, index: number) {
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      next = (index + 1) % options.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      next = (index - 1 + options.length) % options.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    else return;
    event.preventDefault();
    onChange(options[next].value);
    buttons.current[next]?.focus();
  }
  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((option, index) => (
        <button
          key={option.value}
          ref={(node) => {
            buttons.current[index] = node;
          }}
          type="button"
          role="radio"
          aria-label={option.label}
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => navigate(event, index)}
          className={cn('appearance-choice', optionClassName)}
        >
          {option.preview}
        </button>
      ))}
    </div>
  );
}

function ThemePreview({ palette, dark }: { palette: PaletteId; dark: boolean }) {
  return (
    <span
      data-theme-preview=""
      data-palette={palette}
      className={cn('theme-preview', dark && 'dark')}
    >
      <span className="theme-preview-sidebar">
        <span className="theme-preview-brand" />
        <span className="theme-preview-active" />
        <span />
        <span />
      </span>
      <span className="theme-preview-main">
        <span className="theme-preview-heading" />
        <span className="theme-preview-copy" />
        <span className="theme-preview-card">
          <span />
          <span />
          <span className="theme-preview-action" />
        </span>
      </span>
    </span>
  );
}

const MODES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function ColourSchemeChoices() {
  const { theme, setTheme, palette } = useTheme();
  return (
    <div className="py-4">
      <h3 className="mb-3 text-base font-semibold">Colour scheme</h3>
      <AppearanceChoices
        label="Colour scheme"
        value={theme}
        onChange={setTheme}
        className="grid grid-cols-3 gap-3"
        options={MODES.map((mode) => ({
          ...mode,
          preview: (
            <>
              <span aria-hidden="true" className="mode-preview">
                {mode.value === 'auto' ? (
                  <>
                    <span className="mode-preview-half">
                      <ThemePreview palette={palette} dark={false} />
                    </span>
                    <span className="mode-preview-half">
                      <ThemePreview palette={palette} dark />
                    </span>
                  </>
                ) : (
                  <ThemePreview palette={palette} dark={mode.value === 'dark'} />
                )}
              </span>
              <span className="block py-2 text-sm">{mode.label}</span>
            </>
          ),
        }))}
      />
    </div>
  );
}

export function ThemesSection() {
  const { palette, setPalette } = useTheme();
  return (
    <SettingsCard id="settings-themes">
      <div className={cn('mb-5', SETTINGS_HEADING_ROW_CLASS)}>
        <ImageIcon width={18} height={18} />
        <h2 className="font-display text-xl font-semibold tracking-tight">Themes</h2>
      </div>
      <AppearanceChoices
        label="Themes"
        value={palette}
        onChange={setPalette}
        className="grid grid-cols-2 gap-3 min-[1200px]:grid-cols-3"
        options={PALETTES.map((option) => ({
          value: option.key,
          label: option.label,
          preview: (
            <>
              <span aria-hidden="true" className="theme-preview-pair">
                <ThemePreview palette={option.key} dark={false} />
                <ThemePreview palette={option.key} dark />
              </span>
              <span className="block px-2 pb-2 pt-3 text-left text-sm font-medium">
                {option.label}
              </span>
            </>
          ),
        }))}
      />
    </SettingsCard>
  );
}
