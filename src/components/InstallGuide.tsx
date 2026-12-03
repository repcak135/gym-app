import { useEffect, useState, type ReactNode } from 'react';
import { Download, EllipsisVertical, MonitorDown, Share, SquarePlus, TriangleAlert, X } from 'lucide-react';

import {
  canPromptInstall,
  detectPlatform,
  guideDue,
  hideGuideForGood,
  isOtherIosBrowser,
  isStandalone,
  onInstallPromptChange,
  promptInstall,
  readGuideState,
  snoozeGuide,
  type GuidePlatform,
} from '../data/installGuide';
import Segmented from './stats/Segmented';
import { S } from '../i18n';
import '../pages/PlansPage.css';
import './Sheet.css';
import './InstallGuide.css';

const I = S.settings.install;

const PLATFORMS: { key: GuidePlatform; label: string }[] = [
  { key: 'ios', label: S.settings.install.platforms.ios },
  { key: 'android', label: S.settings.install.platforms.android },
  { key: 'desktop', label: S.settings.install.platforms.desktop },
];

/** Inline picture of a button the steps mention. */
function Key({ children }: { children: ReactNode }) {
  return <span className="install-key" aria-hidden="true">{children}</span>;
}

function useCanPrompt(): boolean {
  const [can, setCan] = useState(canPromptInstall);
  useEffect(() => onInstallPromptChange(() => setCan(canPromptInstall())), []);
  return can;
}

/** Steps for each system, with tabs to switch; opens on the detected one. */
export function InstallSteps() {
  const ua = navigator.userAgent;
  const [platform, setPlatform] = useState<GuidePlatform>(() => detectPlatform(ua, navigator.maxTouchPoints));
  const canPrompt = useCanPrompt();
  return (
    <div className="install-steps">
      <Segmented<GuidePlatform> label={S.settings.install.platformLabel} options={PLATFORMS} value={platform} onChange={setPlatform} />

      {platform === 'ios' && (
        <>
          <ol className="install-list">
            <li>{I.ios.step1Before}<strong>Safari</strong>{I.ios.step1After}</li>
            <li>{I.ios.step2Before}<Key><Share size={16} /></Key> <strong>{I.ios.step2Strong}</strong>{I.ios.step2After}</li>
            <li>{I.ios.step3Before}<Key><SquarePlus size={16} /></Key> <strong>{I.ios.step3Strong}</strong>{I.ios.step3After}</li>
            <li>{I.ios.step4a}<strong>{I.ios.step4b}</strong>{I.ios.step4c}<strong>{I.ios.step4d}</strong>{I.ios.step4e}</li>
            <li>{I.ios.step5Before}<strong>Banana Gym</strong>{I.ios.step5After}</li>
          </ol>
          <p className="install-note">
            {isOtherIosBrowser(ua) ? I.ios.otherBrowserPrefix : I.ios.chromePrefix}
            {I.ios.noteBefore}<Key><Share size={16} /></Key>{I.ios.noteAfter}
          </p>
        </>
      )}

      {platform === 'android' && (
        <>
          {canPrompt && (
            <button type="button" className="plan-btn plan-btn--primary plan-btn--block" onClick={() => void promptInstall()}>
              <Download size={18} aria-hidden="true" /> {I.android.installButton}
            </button>
          )}
          <ol className="install-list">
            <li>{I.android.step1Before}<strong>Chrome</strong>{I.android.step1After}</li>
            <li>{I.android.step2Before}<Key><EllipsisVertical size={16} /></Key>{I.android.step2After}</li>
            <li>{I.android.step3a}<strong>{I.android.step3b}</strong>{I.android.step3c}<strong>{I.android.step3d}</strong>{I.android.step3e}</li>
            <li>{I.android.step4Before}<strong>Banana Gym</strong>{I.android.step4After}</li>
          </ol>
        </>
      )}

      {platform === 'desktop' && (
        <>
          <ol className="install-list">
            <li>{I.desktop.step1Before}<Key><MonitorDown size={16} /></Key>{I.desktop.step1After}</li>
            <li>{I.desktop.step2Before}<strong>{I.desktop.step2Strong}</strong>{I.desktop.step2After}</li>
          </ol>
          <p className="install-note">{I.desktop.note}</p>
        </>
      )}

      <p className="install-warning" role="note">
        <TriangleAlert size={18} aria-hidden="true" />
        <span>{I.warning}</span>
      </p>
    </div>
  );
}

/** Start screen, browser tab only: shown on the first visit until "Nie teraz" (7 days) or "Mam już zainstalowaną". */
export function InstallCard() {
  const [show, setShow] = useState(() => !isStandalone() && guideDue(readGuideState(), Date.now()));
  if (!show) return null;
  return (
    <section className="install-card" aria-label={I.cardTitle}>
      <h2 className="install-card__title">{I.cardTitle}</h2>
      <p className="install-card__lead">{I.cardLead}</p>
      <InstallSteps />
      <div className="install-card__actions">
        <button type="button" className="plan-btn" onClick={() => { snoozeGuide(); setShow(false); }}>
          {I.notNow}
        </button>
        <button type="button" className="plan-btn" onClick={() => { hideGuideForGood(); setShow(false); }}>
          {I.alreadyInstalled}
        </button>
      </div>
    </section>
  );
}

/** Ustawienia → "Jak zainstalować na telefonie". */
export default function InstallGuideSheet({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={I.sheetTitle} aria-modal="true" className="sheet sheet--split">
        <div className="sheet__header install-sheet__head">
          <div className="sheet__handle" aria-hidden="true" />
          <div className="install-sheet__bar">
            <h2 className="install-card__title">{I.sheetTitle}</h2>
            <button type="button" className="install-sheet__close" aria-label={S.settings.close} onClick={onClose}>
              <X size={22} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="sheet__body install-sheet__body">
          {isStandalone() && <p className="install-note">{I.alreadyInstalledNote}</p>}
          <InstallSteps />
        </div>
      </div>
    </div>
  );
}
