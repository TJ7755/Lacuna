import { useRef } from 'react';
import { animate, stagger } from 'motion/react';
import { scaledSpring } from '../../components/ui/motion';
import { ACCENTS, useAccent } from '../../state/AccentContext';
import { FONT_SCALE_STEPS, useFontScale } from '../../state/FontScaleContext';
import { speedMultiplier, useMotionSpeed, type MotionSpeed } from '../../state/motionSpeed';
import { useTheme, type Theme } from '../../state/ThemeContext';
import { PictureChoices, ThemePlates } from './ThemeChoices';
import { SegmentedPills, SettingRow, SettingsGroup } from './SettingsUi';

const MODES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const SPEEDS: { value: MotionSpeed; label: string }[] = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
];

export function AppearanceSection() {
  const { theme, setTheme, palette } = useTheme();
  const [motionSpeed, setMotionSpeed] = useMotionSpeed();
  const { accentOverride, setAccent } = useAccent();
  const { scale, setScale } = useFontScale();
  const group = useRef<HTMLDivElement>(null);
  const activeStep = FONT_SCALE_STEPS.find(
    (step) => Math.round(scale * 100) === Math.round(step.value * 100),
  );

  /** The little bars stand up again, at the speed just chosen. */
  function chooseSpeed(speed: MotionSpeed) {
    setMotionSpeed(speed);
    const multiplier = speedMultiplier(speed);
    const plates = group.current?.querySelectorAll('.theme-plate') ?? [];
    if (multiplier <= 0) return;
    for (const plate of plates) {
      void animate(
        plate.querySelectorAll('i'),
        { scaleY: [0, 1] },
        {
          ...scaledSpring(multiplier, 260, 17),
          delay: stagger((0.11 * multiplier) / plate.childElementCount),
        },
      );
    }
  }

  return (
    <SettingsGroup id="settings-appearance">
      <div ref={group}>
        <SettingRow label="Appearance">
          <SegmentedPills label="Appearance" value={theme} options={MODES} onChange={setTheme} />
        </SettingRow>
        <SettingRow id="settings-themes" label="Theme" className="setting-row-tall theme-row">
          <ThemePlates accent={accentOverride} />
        </SettingRow>
        <SettingRow label="Accent">
          <PictureChoices
            label="Accent"
            value={accentOverride}
            onChange={setAccent}
            className="setting-dots"
            options={[
              {
                value: 'default',
                label: 'Theme colour',
                picture: <i className="is-split" data-theme-preview="" data-palette={palette} />,
              },
              ...ACCENTS.map((accent) => ({
                value: accent.key,
                label: accent.label,
                picture: <i style={{ background: accent.swatch }} />,
              })),
            ]}
          />
        </SettingRow>
        <SettingRow label="Text size">
          <SegmentedPills
            label="Text size"
            animateSelection={false}
            value={activeStep?.label ?? ''}
            options={FONT_SCALE_STEPS.map((step) => ({ value: step.label, label: step.label }))}
            onChange={(label) => {
              const step = FONT_SCALE_STEPS.find((candidate) => candidate.label === label);
              if (step) setScale(step.value);
            }}
          />
        </SettingRow>
        <SettingRow label="Motion">
          <SegmentedPills
            label="Motion"
            value={motionSpeed}
            options={SPEEDS}
            onChange={chooseSpeed}
          />
        </SettingRow>
      </div>
    </SettingsGroup>
  );
}
