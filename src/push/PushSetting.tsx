import { registrationFailed, watchRegistration } from '../errors/registration';
import { useState, useSyncExternalStore } from 'react';
import { disablePush, enablePush, pushSupport, PUSH_ERRORS as ERRORS } from './client';
import { pushConfigured } from './config';
import { S } from '../i18n';
import { updateSettings } from '../data/settings';


/** Ustawienia › Koniec przerwy: opt-in push at rest end while the phone is locked. */
export default function PushSetting({ on, pushId, monthPush }: { on: boolean; pushId?: string; monthPush?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useSyncExternalStore(watchRegistration, registrationFailed);
  if (!pushConfigured()) return null;
  const support = pushSupport();

  const toggle = async (want: boolean) => {
    setBusy(true);
    setError(null);
    if (want) {
      const r = await enablePush();
      if (r !== 'ok') setError(ERRORS[r]);
    } else {
      await disablePush(pushId);
    }
    setBusy(false);
  };

  return (
    <>
      <label className="settings-row settings-toggle">
        <span className="settings-row__label">{S.settings.push.settingLabel}</span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          disabled={busy || (support !== 'ok' && !on)}
          onChange={(e) => void toggle(e.target.checked)}
        />
      </label>
      {support === 'needs-install' && (
        <p className="settings-group__hint">{S.settings.push.iosNeedsInstall}</p>
      )}
      {support === 'unsupported' && <p className="settings-group__hint">{ERRORS.unsupported}</p>}
      {error && support === 'ok' && (
        <p className="settings-group__hint settings-push-error" role="alert">
          {error}
        </p>
      )}
      <p className="settings-group__hint settings-push-info">
        {S.settings.push.settingInfo}
      </p>
      {on && (
        <>
          <label className="settings-row settings-toggle">
            <span className="settings-row__label">{S.settings.push.monthLabel}</span>
            <input
              type="checkbox"
              role="switch"
              checked={monthPush !== false}
              onChange={(e) => void updateSettings({ monthPush: e.target.checked })}
            />
          </label>
          <p className="settings-group__hint">{S.settings.push.monthInfo}</p>
        </>
      )}
    </>
  );
}
