import { useState } from 'react';
import { JEV_CONSENT_VERSION } from '@lacuna/core/jev/types';
import { createLocalSetting } from '../state/localSetting';
import { useJevController, useJevSettings } from './index';

/** The terms this device last answered, so nobody who said no is asked again. */
const jevAnswered = createLocalSetting<number | null>({
  key: 'lacuna.jevAnswered',
  event: 'lacuna:jev-answered',
  parse: (raw) => (raw && Number.isInteger(Number(raw)) ? Number(raw) : null),
});

/** Asked at the end of the introduction, or else at the first answer to mark, and only once. */
export function useJevPermission() {
  const settings = useJevSettings();
  const jev = useJevController();
  const [answered, setAnswered] = jevAnswered.use();
  // Without storage the answer still holds for as long as this page is open.
  const [settled, setSettled] = useState(false);
  return {
    needed: () =>
      !settled &&
      answered !== JEV_CONSENT_VERSION &&
      settings.acceptedConsentVersion !== JEV_CONSENT_VERSION &&
      navigator.onLine,
    choose: (agreed: boolean) => {
      setSettled(true);
      if (agreed) jev.enable(JEV_CONSENT_VERSION);
      try {
        setAnswered(JEV_CONSENT_VERSION);
      } catch {
        // Kept for this page only, as above.
      }
    },
  };
}
