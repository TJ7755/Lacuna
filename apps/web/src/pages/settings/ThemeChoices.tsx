import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../components/ui/cn';
import { PALETTES } from '../../state/themePalettes';
import { useTheme } from '../../state/ThemeContext';

/** A handful of choices shown rather than named. Left and right move the choice. */
export function PictureChoices<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; picture: ReactNode }[];
  onChange: (value: T) => void;
  className: string;
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const chosen = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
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
          title={option.label}
          aria-checked={value === option.value}
          tabIndex={index === chosen ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => navigate(event, index)}
        >
          {option.picture}
        </button>
      ))}
    </div>
  );
}

const BARS = [1, 0.92, 0.84, 0.72, 0.58, 0.4, 0.26];

/** Every theme as the chart would look in it, light or dark as the page is now. */
export function ThemePlates({ accent }: { accent: string }) {
  const { palette, setPalette, resolvedTheme } = useTheme();
  return (
    <PictureChoices
      label="Theme"
      value={palette}
      onChange={setPalette}
      className="theme-plates"
      options={PALETTES.map((option) => ({
        value: option.key,
        label: option.label,
        picture: (
          <>
            <span
              className={cn('theme-plate', resolvedTheme === 'dark' && 'dark')}
              data-theme-preview=""
              data-palette={option.key}
              data-accent={accent === 'default' ? option.defaultAccent : accent}
            >
              {BARS.map((height, index) => (
                <i
                  key={height}
                  className={
                    index === 1 || index === 2 ? 'is-done' : index > 4 ? 'is-due' : undefined
                  }
                  style={{ height: `${height * 100}%` }}
                />
              ))}
            </span>
            <span>{option.label}</span>
          </>
        ),
      }))}
    />
  );
}
