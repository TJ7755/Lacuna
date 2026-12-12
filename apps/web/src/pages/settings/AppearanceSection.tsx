import { MoonIcon } from '../../components/ui/icons';
import { cn } from '../../components/ui/cn';
import { ACCENTS, useAccent } from '../../state/AccentContext';
import { FONT_SCALE_STEPS, useFontScale } from '../../state/FontScaleContext';
import { useMotionSpeed } from '../../state/motionSpeed';
import { AppearanceChoices, ColourSchemeChoices } from './ThemeChoices';
import { MotionSpeedControl } from './MotionSpeedControl';
import { SettingsSectionHeading } from './SettingsSectionHeading';
import { SegmentedPills, SETTINGS_HEADING_ROW_CLASS, SettingRow, SettingsCard } from './SettingsUi';

export function AppearanceSection() {
  const [motionSpeed, setMotionSpeed] = useMotionSpeed();
  const { accentOverride, setAccent } = useAccent();
  const { scale, setScale } = useFontScale();

  const scaleOptions = FONT_SCALE_STEPS.map((step) => ({
    value: step.label,
    ariaLabel: step.label,
    label: <span style={{ fontSize: `${step.value}em` }}>A</span>,
  }));
  const activeStep = FONT_SCALE_STEPS.find(
    (step) => Math.round(scale * 100) === Math.round(step.value * 100),
  );

  return (
    <SettingsCard id="settings-appearance">
      <div className={cn('mb-2', SETTINGS_HEADING_ROW_CLASS)}>
        <MoonIcon width={18} height={18} />
        <SettingsSectionHeading className="font-display text-xl font-semibold tracking-tight">
          Appearance
        </SettingsSectionHeading>
      </div>

      <ColourSchemeChoices />

      <SettingRow label="Accent colour" className="[&>div:first-child]:basis-28">
        <AppearanceChoices
          label="Accent colour"
          value={accentOverride}
          onChange={setAccent}
          className="flex flex-wrap"
          optionClassName="accent-choice"
          options={[
            {
              value: 'default',
              label: 'Theme default',
              preview: (
                <span
                  aria-hidden="true"
                  className="absolute inset-2.5 rounded-full border border-ink-faint"
                  style={{
                    background:
                      'conic-gradient(hsl(var(--accent)) 0deg 180deg, hsl(var(--paper)) 180deg)',
                  }}
                />
              ),
            },
            ...ACCENTS.map((option) => ({
              value: option.key,
              label: option.label,
              preview: (
                <span
                  aria-hidden="true"
                  className="absolute inset-2.5 rounded-full"
                  style={{ backgroundColor: option.swatch }}
                />
              ),
            })),
          ]}
        />
      </SettingRow>

      <SettingRow label="Text size">
        <SegmentedPills
          label="Text size"
          animateSelection={false}
          value={activeStep?.label ?? ''}
          options={scaleOptions}
          onChange={(label) => {
            const step = FONT_SCALE_STEPS.find((candidate) => candidate.label === label);
            if (step) setScale(step.value);
          }}
        />
      </SettingRow>

      <SettingRow label="Motion">
        <MotionSpeedControl value={motionSpeed} onChange={setMotionSpeed} />
      </SettingRow>
    </SettingsCard>
  );
}
