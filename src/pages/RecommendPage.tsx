import { useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';

import ShareLinkPanel from '../components/ShareLinkPanel';
import { InstallSteps } from '../components/InstallGuide';
import { S } from '../i18n';
import './PlansPage.css';
import './PlanSharePage.css';
import './SettingsPage.css';

/** The app's own address, without the hash route (works on GitHub Pages and in dev). */
export function appUrl(): string {
  return location.origin + location.pathname;
}

/** Ustawienia › Poleć znajomemu: share/copy the app link, a big QR code and install steps. */
export default function RecommendPage() {
  const navigate = useNavigate();
  const R = S.settings.recommend;
  return (
    <article className="pshare recommend">
      <button
        type="button"
        className="plan-back settings-back"
        aria-label={S.settings.back}
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        {S.settings.back}
      </button>
      <h1>{R.title}</h1>
      <p className="plan-muted">{R.intro}</p>

      <ShareLinkPanel
        url={appUrl()}
        shareTitle={R.shareTitle}
        shareText={R.shareText}
        qrLabel={R.qrLabel}
        tooLongText={R.tooLong}
        linkLabel={R.linkLabel}
      />
      <p className="plan-muted recommend__hint">{R.qrHint}</p>

      <section className="recommend__install" aria-labelledby="rec-install">
        <h2 id="rec-install">{R.installTitle}</h2>
        <p className="plan-muted">{R.installHint}</p>
        <InstallSteps />
      </section>
    </article>
  );
}
