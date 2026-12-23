import { useState } from 'react';
import { useToast } from '../../components/ui/Toast';
import { Button } from '../../components/ui/Button';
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
import { JevPermit } from '../../components/learn/JevPermit';
import { useJevPermission } from '../../jev/permission';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { InlineSettingsDisclosure } from './InlineSettingsDisclosure';
import { PillSwitch, SettingRow, SettingsGroup } from './SettingsUi';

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
  const permission = useJevPermission();
  const m = speedMultiplier(useMotionSpeed()[0]);
  const [quotaId, setQuotaId] = useState<string | null>(null);
  const { notify } = useToast();
  const on = settings.enabled && settings.acceptedConsentVersion === JEV_CONSENT_VERSION;
  const message = on ? jevStatusMessage(status) : null;

  return (
    <SettingsGroup id="settings-jev">
      <SettingRow label="AI marking">
        <PillSwitch
          checked={on}
          onChange={(checked) => {
            setConsentOpen(checked);
            if (!checked) jev.disable();
          }}
          ariaLabel="AI marking"
        />
        {message && (
          <span role="status" className="setting-aside">
            {message.label} {message.detail}
          </span>
        )}
      </SettingRow>
      {consentOpen && (
        <JevPermit
          title="Turn on AI marking?"
          yes="Agree and turn on"
          no="Cancel"
          m={m}
          onChoose={(agreed) => {
            if (agreed) permission.choose(true);
            setConsentOpen(false);
            document
              .querySelector<HTMLElement>('#settings-jev [role="switch"]')
              ?.focus({ preventScroll: true });
          }}
        />
      )}

      <InlineSettingsDisclosure
        className="setting-under"
        headerClassName="setting-more"
        header="How it works"
      >
        <ul className="list-disc space-y-2 pb-3 pl-5 text-sm text-ink-soft">
          <li>
            When on, sends study text to {JEV_PROVIDER.name} in the {JEV_PROVIDER.region}.
          </li>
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

      {on && (
        <SettingRow label="Quota ID">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="Copy quota ID"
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
            Copy
          </Button>
          {quotaId && (
            <code
              aria-label="Quota ID"
              className="block select-text break-all text-xs text-ink-soft"
            >
              {quotaId}
            </code>
          )}
        </SettingRow>
      )}
    </SettingsGroup>
  );
}
