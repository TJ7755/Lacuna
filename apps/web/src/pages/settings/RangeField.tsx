import type { CSSProperties } from 'react';

/** A slider with its value beside it. */
export function RangeField({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const text = `${value} ${unit}`;
  return (
    <>
      <input
        type="range"
        className="setting-range"
        aria-label={label}
        aria-valuetext={text}
        min={min}
        max={max}
        value={value}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output className="tabular">{text}</output>
    </>
  );
}
