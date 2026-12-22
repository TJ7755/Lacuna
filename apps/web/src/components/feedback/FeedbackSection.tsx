import { WebLink } from '../ui/WebLink';
import { useId, useState } from 'react';
import { SettingRow } from '../../pages/settings/SettingsUi';
import { Button } from '../ui/Button';

export function feedbackFormId() {
  const id = (import.meta.env.VITE_TALLY_FEEDBACK_FORM_ID ?? 'zEEkv1').trim();
  return /^[a-zA-Z0-9]+$/.test(id) ? id : null;
}

export function FeedbackSection() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const formId = feedbackFormId();
  if (!formId) return null;

  return (
    <section aria-label="Feedback">
      <SettingRow label="Feedback">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Close' : 'Send feedback'}
        </Button>
      </SettingRow>
      {open && (
        <div id={panelId} className="mt-2 pb-8">
          <iframe
            title="Send feedback"
            src={`https://tally.so/embed/${formId}?alignLeft=1&hideTitle=1`}
            className="h-[min(34rem,75dvh)] w-full rounded-2xl border-0 bg-surface"
            referrerPolicy="no-referrer"
            {...{ credentialless: true }}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
          <WebLink
            href={`https://tally.so/r/${formId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block text-xs text-ink-faint underline underline-offset-2 hover:text-ink"
          >
            Open in a new tab
          </WebLink>
        </div>
      )}
    </section>
  );
}
