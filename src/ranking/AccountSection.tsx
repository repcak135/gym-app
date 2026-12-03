import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import type { AppSettings } from '../data/types';
import { S } from '../i18n';
import { ApiError } from './api';
import { errorText, leaveRanking, logout, signOutLocally, updateSharing } from './account';
import { NewPassword } from '../pages/RankingPage';
import '../pages/RankingPage.css';

/** Ustawienia › Konto: the ranking account on this phone. */
export default function AccountSection({ settings }: { settings: AppSettings }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const token = settings.rankToken;

  const run = async (f: () => Promise<void>, done?: string) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await f();
      if (done) setInfo(done);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await signOutLocally();
      setError(errorText(e));
    }
    setBusy(false);
  };

  return (
    <section className="settings-group" aria-labelledby="set-account">
      <h2 id="set-account" className="settings-group__title">{S.data.account.title}</h2>
      {!token ? (
        <>
          <Link to="/statystyki/ranking" className="settings-row settings-link">
            <span className="settings-row__label">{S.data.account.rankingLink}</span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
          <p className="settings-group__hint">{S.data.account.joinHint}</p>
        </>
      ) : (
        <>
          <div className="settings-row">
            <span className="settings-row__label">{S.data.account.nick}</span>
            <strong>{settings.rankNick}</strong>
          </div>
          <label className="settings-row settings-toggle">
            <span className="settings-row__label">{S.data.account.showWorkouts}</span>
            <input
              type="checkbox"
              role="switch"
              checked={!!settings.rankShareWorkouts}
              disabled={busy}
              onChange={(e) => void run(() => updateSharing(token, e.target.checked, !!settings.rankShareBench))}
            />
          </label>
          <label className="settings-row settings-toggle">
            <span className="settings-row__label">{S.data.account.showBench}</span>
            <input
              type="checkbox"
              role="switch"
              checked={!!settings.rankShareBench}
              disabled={busy}
              onChange={(e) => void run(() => updateSharing(token, !!settings.rankShareWorkouts, e.target.checked))}
            />
          </label>
          <p className="settings-group__hint">
            {S.data.account.serverHint}
          </p>
          {pwOpen ? (
            <NewPassword
              token={token}
              onDone={() => {
                setPwOpen(false);
                setInfo(S.data.account.passwordChanged);
              }}
            />
          ) : (
            <button type="button" className="settings-row settings-link settings-calc" onClick={() => setPwOpen(true)}>
              <span className="settings-row__label">{S.data.account.changePassword}</span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="settings-row settings-link settings-calc" disabled={busy} onClick={() => void run(() => logout(token))}>
            <span className="settings-row__label">{S.data.account.logout}</span>
          </button>
          {confirmLeave ? (
            <div className="rank-leave" role="alertdialog" aria-label={S.data.account.leaveAria}>
              <p>{S.data.account.leaveAsk}</p>
              <button type="button" className="confirm-sheet__btn confirm-sheet__btn--danger" disabled={busy} onClick={() => void run(() => leaveRanking(token))}>
                {S.data.account.leaveYes}
              </button>
              <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={() => setConfirmLeave(false)}>
                {S.data.account.cancel}
              </button>
            </div>
          ) : (
            <button type="button" className="settings-row settings-link settings-calc settings-danger-text" onClick={() => setConfirmLeave(true)}>
              <span className="settings-row__label">{S.data.account.leave}</span>
            </button>
          )}
        </>
      )}
      {error && (
        <p className="name-sheet__error" role="alert">
          {error}
        </p>
      )}
      {info && <p className="settings-deleted">{info}</p>}
    </section>
  );
}
