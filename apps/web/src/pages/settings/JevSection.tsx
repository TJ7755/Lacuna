import { useState } from 'react';
import { useToast } from '../../components/ui/Toast';
import { Button } from '../../components/ui/Button';
import { CheckIcon } from '../../components/ui/icons';
import {
  JEV_CONSENT_VERSION,
  JEV_PROVIDER,
  useJevController,
  useJevSettings,
  useJevStatus,
  type JevPauseReason,
  type JevStatus,
} from '../../jev';
import { formatRelativeTime } from '../../utils/datetime';
import { JevConsentDialog } from './JevConsentDialog';
import { InlineSettingsDisclosure } from './InlineSettingsDisclosure';
import { SettingsSectionHeading } from './SettingsSectionHeading';
import { PillSwitch, SETTINGS_HEADING_ROW_CLASS, SettingRow, SettingsCard } from './SettingsUi';
import { cn } from '../../components/ui/cn';

const PAUSE_MESSAGES: Record<JevPauseReason, string> = {
  offline: 'Paused while offline.',
  'session-rejected': 'Paused: session rejected.',
  'service-disabled': 'Paused: service unavailable.',
  'limit-reached': 'Paused: allowance reached.',
  'rate-limited': 'Paused: too many requests.',
  error: 'Paused after an error.',
};

function jevStatusMessage(status: JevStatus) {
  if (status.state === 'off') return null;

  const retryAt =
    status.state === 'paused' &&
    (status.reason === 'rate-limited' || status.reason === 'limit-reached')
      ? status.retryAt
      : null;
  return {
    label: status.state === 'ready' ? 'Ready.' : PAUSE_MESSAGES[status.reason],
    detail: retryAt
      ? `Retry ${new Date(retryAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}.`
      : status.lastUsedAt === null
        ? null
        : `Last used ${formatRelativeTime(status.lastUsedAt)}.`,
  };
}

export function JevSection() {
  const settings = useJevSettings();
  const status = useJevStatus();
  const jev = useJevController();
  const [consentOpen, setConsentOpen] = useState(false);
  const [quotaId, setQuotaId] = useState<string | null>(null);
  const { notify } = useToast();
  const on = settings.enabled && settings.acceptedConsentVersion === JEV_CONSENT_VERSION;
  const message = on ? jevStatusMessage(status) : null;

  return (
    <SettingsCard id="settings-jev">
      <div className={cn('mb-1', SETTINGS_HEADING_ROW_CLASS)}>
        <CheckIcon width={18} height={18} />
        <SettingsSectionHeading className="font-display text-xl font-semibold tracking-tight">
          Automatic marking
        </SettingsSectionHeading>
      </div>
      <p className="mb-5 text-sm leading-6 text-ink-soft">
        Experimental beta. Check its marks and undo any mistakes.
      </p>

      <SettingRow
        className="items-start"
        label={
          <>
            Mark my answers automatically
            <span className="mt-1 block text-sm font-normal leading-6 text-ink-soft">
              {on
                ? `Sends study text to ${JEV_PROVIDER.name} in the ${JEV_PROVIDER.region}.`
                : 'Nothing is sent until you accept the consent warning.'}
            </span>
          </>
        }
      >
        <PillSwitch
          checked={on}
          onChange={(checked) => (checked ? setConsentOpen(true) : jev.disable())}
          ariaLabel="Mark my answers automatically"
        />
      </SettingRow>

      <InlineSettingsDisclosure
        className="mt-5 border-t border-line pt-4"
        headerClassName="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
        header={<span className="text-sm font-medium text-ink">How it works</span>}
      >
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-soft">
          <li>
            Jev is an experimental public beta for marking typed flashcard answers and written
            practice answers, using the decision model from {JEV_PROVIDER.name}. Its accuracy is
            still being evaluated. It can give wrong marks and diagnoses. Check its decisions; you
            can always undo or change its mark.
          </li>
          <li>
            The standard beta allowance is 100 Jev requests per installation each UTC day, with
            short-term limits to keep the service available. You can still mark answers yourself
            when the allowance runs out.
          </li>
          <li>
            Jev can send answers with their questions and marking material, lesson text to choose
            multiple-choice options, and authored techniques to classify them.
          </li>
        </ul>
      </InlineSettingsDisclosure>

      {message && (
        <p role="status" className="mt-3 min-h-[2lh] text-sm text-ink-faint">
          {message.label}
          {message.detail && <span className="block">{message.detail}</span>}
        </p>
      )}

      {on && (
        <div className="mt-4">
          <Button
            type="button"
            onClick={async () => {
              let id: string | null;
              try {
                id = await jev.quotaId();
              } catch {
                id = null;
              }
              if (!id) {
                notify('Could not read the quota ID. Try again.', 'negative', {
                  replaceKey: 'quota-id',
                });
                return;
              }
              setQuotaId(id);
              try {
                await navigator.clipboard.writeText(id);
                notify('Quota ID copied.', 'positive', { replaceKey: 'quota-id' });
              } catch {
                notify(
                  'Could not copy automatically. Select and copy the quota ID in Settings.',
                  'negative',
                  {
                    replaceKey: 'quota-id',
                  },
                );
              }
            }}
          >
            Copy quota ID
          </Button>
          {quotaId && (
            <code
              aria-label="Quota ID"
              className="mt-2 block select-text break-all text-xs text-ink-soft"
            >
              {quotaId}
            </code>
          )}
        </div>
      )}

      <JevConsentDialog
        open={consentOpen}
        onCancel={() => setConsentOpen(false)}
        onAccept={() => {
          jev.enable(JEV_CONSENT_VERSION);
          setConsentOpen(false);
        }}
      />
    </SettingsCard>
  );
}
