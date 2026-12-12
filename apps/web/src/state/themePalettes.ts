export const PALETTES = [
  { key: 'volt', label: 'Volt', defaultAccent: 'volt' },
  { key: 'graphite', label: 'Graphite', defaultAccent: 'blue' },
  { key: 'paper', label: 'Paper', defaultAccent: 'amber' },
  { key: 'tidal', label: 'Tidal', defaultAccent: 'teal' },
  { key: 'heather', label: 'Heather', defaultAccent: 'rose' },
] as const;

export type PaletteId = (typeof PALETTES)[number]['key'];

export function paletteDefaultAccent(palette: PaletteId): string {
  return PALETTES.find((entry) => entry.key === palette)!.defaultAccent;
}
