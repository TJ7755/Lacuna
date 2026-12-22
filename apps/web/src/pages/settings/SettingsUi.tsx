// Shared building blocks for settings: a row with its name on the left and its control
// beside it, and the groups those rows sit in.

import { SECTION_CARD_SURFACE_CLASS } from '../../components/ui/SectionCard';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { m as motion } from 'motion/react';
import { cn } from '../../components/ui/cn';
import { MOTION_EASING } from '../../components/ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { arrivalDelay } from './arrivalDelay';
import { SettingsSectionHeading } from './SettingsSectionHeading';
import './settings.css';

/** Card surface shared by every settings section: a flat surface with a hairline border. */
const SETTINGS_CARD_CLASS = `${SECTION_CARD_SURFACE_CLASS} mb-5 p-6 md:p-7`;

/** Section headings sit in ink with only the icon tinted, so cards read calmly. */
export const SETTINGS_HEADING_ROW_CLASS =
  'flex items-center gap-2.5 text-ink [&>svg]:text-accent-ink';

const ArrivalContext = createContext<{ take: () => number } | null>(null);

/** Opts cards into staggered arrival; page-level arrivals leave this provider out. */
export function SettingsArrivalProvider({ children }: { children: ReactNode }) {
  const counter = useRef(0);
  const [value] = useState(() => ({ take: () => counter.current++ }));
  return <ArrivalContext.Provider value={value}>{children}</ArrivalContext.Provider>;
}

export function SettingsCard({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const arrival = useContext(ArrivalContext);
  const [index] = useState(() => arrival?.take() ?? 0);
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);

  return (
    <motion.section
      id={id}
      initial={arrival && multiplier > 0 ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{
        duration: 0.3 * multiplier,
        delay: arrivalDelay(index, multiplier),
        ease: MOTION_EASING.emphasised,
      }}
      className={cn(SETTINGS_CARD_CLASS, className)}
    >
      {children}
    </motion.section>
  );
}

export { SegmentedPills } from '../../components/ui/SegmentedPills';

/** The app-wide pill switch; one implementation lives in components/ui/Toggle. */
export { Toggle as PillSwitch } from '../../components/ui/Toggle';

/** A few settings that belong together, parted from the next by space alone. */
export function SettingsGroup({
  id,
  name,
  aside,
  children,
}: {
  id?: string;
  name?: string;
  /** Said beside the name. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="settings-group">
      {name && (
        <div className="settings-group-head">
          <SettingsSectionHeading>{name}</SettingsSectionHeading>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** A name on the left and its control beside it; the control moves beneath on a phone. */
export function SettingRow({
  id,
  label,
  labelId,
  children,
  className,
}: {
  id?: string;
  label: ReactNode;
  labelId?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div id={id} data-setting-row="" className={cn('setting-row', className)}>
      <div id={labelId} className="setting-name">
        {label}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

/** A typed setting on the same row: the whole row is its label. */
export function SettingField({
  label,
  hint,
  children,
}: {
  label: string;
  /** Said to screen readers with the name; a placeholder says it on the page. */
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label data-setting-row="" className="setting-row setting-field">
      <span className="setting-name">
        {label}
        {hint && <span className="sr-only"> {hint}</span>}
      </span>
      <span className="setting-control">{children}</span>
    </label>
  );
}
