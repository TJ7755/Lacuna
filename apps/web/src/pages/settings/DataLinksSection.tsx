import { buttonClassName } from '../../components/ui/Button';
import { WebLink } from '../../components/ui/WebLink';
import { SettingRow, SettingsGroup } from './SettingsUi';

const LINKS = [
  { href: '#/import', label: 'Import' },
  { href: '#/share', label: 'Share' },
  { href: '#/archived', label: 'Archived' },
];

export function DataLinksSection() {
  return (
    <SettingsGroup id="settings-data-links">
      <SettingRow label="Courses">
        {LINKS.map(({ href, label }) => (
          <WebLink key={href} href={href} className={buttonClassName('secondary', 'sm')}>
            {label}
          </WebLink>
        ))}
      </SettingRow>
    </SettingsGroup>
  );
}
