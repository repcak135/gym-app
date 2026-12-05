import { useEffect, useState } from 'react';
import { Download, Send } from 'lucide-react';
import { S } from '../i18n';
import { canShareFile, downloadFile, shareFile } from '../data/shareFile';
import { monthImageFile } from './shareImage';
import { monthTitle, type MonthView } from './monthView';
import '../components/Sheet.css';
import './Month.css';

/**
 * "Udostępnij obrazek" (0.9.35, owner: the iOS share sheet showed only a PNG file icon): the image
 * is rendered and shown first; "Wyślij" opens the system share sheet with the file only, "Zapisz
 * obrazek" downloads it.
 */
export default function SharePreviewSheet({ view, onClose }: { view: MonthView; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const T = S.history.month;

  useEffect(() => {
    let objectUrl: string | null = null;
    let live = true;
    monthImageFile(view)
      .then((f) => {
        if (!live) return;
        objectUrl = URL.createObjectURL(f);
        setFile(f);
        setUrl(objectUrl);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [view]);

  const send = async () => {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const r = await shareFile(file, { title: false });
    setMsg(r === 'needs-tap' ? T.shareTapAgain : r === 'downloaded' ? T.shareSaved : null);
    setBusy(false);
  };
  const save = () => {
    if (!file) return;
    downloadFile(file);
    setMsg(T.shareSaved);
  };

  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={T.previewTitle} className="sheet share-preview">
        <div className="sheet__handle" aria-hidden="true" />
        <p className="sheet__title">{T.previewTitle}</p>
        <div className="share-preview__frame">
          {url ? (
            <img src={url} alt={T.previewAlt(monthTitle(view.summary.month))} className="share-preview__img" />
          ) : failed ? (
            <p role="alert">{T.imageError}</p>
          ) : (
            <div className="share-preview__spinner" role="status" aria-label={T.sharing}>
              <span className="share-preview__dot" aria-hidden="true" />
              {T.sharing}
            </div>
          )}
        </div>
        {url && <p className="share-preview__hint">{T.holdToSave}</p>}
        {msg && <p className="month-share__msg share-preview__msg" role="status">{msg}</p>}
        <div className="confirm-sheet__actions share-preview__actions">
          {file && canShareFile(file) && (
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--primary" disabled={busy} onClick={() => void send()}>
              <Send size={18} aria-hidden="true" /> {T.send}
            </button>
          )}
          <button type="button" className="confirm-sheet__btn" disabled={!file} onClick={save}>
            <Download size={18} aria-hidden="true" /> {T.save}
          </button>
          <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={onClose}>
            {T.close}
          </button>
        </div>
      </div>
    </div>
  );
}
