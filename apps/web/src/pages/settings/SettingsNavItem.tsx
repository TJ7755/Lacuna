import type { ReactNode } from 'react';
import { m as motion } from 'motion/react';
import { AppNavLink } from '../../components/ui/AppLink';
import { cn } from '../../components/ui/cn';
import { scaledSpring } from '../../components/ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';

export function SettingsNavItem({
  to,
  icon,
  label,
  active,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  active: boolean;
}) {
  const [speed] = useMotionSpeed();
  return (
    <AppNavLink
      to={to}
      active={active}
      className={cn(
        'relative flex h-11 flex-none items-center gap-3 rounded-[18px] px-3.5',
        active ? 'font-semibold text-ink' : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
      )}
    >
      {active && (
        <motion.span
          layoutId="settings-place"
          transition={scaledSpring(speedMultiplier(speed), 380, 34)}
          className="absolute inset-0 rounded-[18px] bg-surface"
          style={{ borderRadius: 18 }}
          aria-hidden="true"
        />
      )}
      <span className="relative flex w-5 flex-none justify-center">{icon}</span>
      <span className="relative min-w-0 truncate">{label}</span>
    </AppNavLink>
  );
}
