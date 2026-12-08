import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ImagePlus, Video, X } from 'lucide-react';

import { getSettings } from '../data/settings';
import { deviceString } from '../errors/reporter';
import {
  lastScreen,
  loadDraft,
  MAX_IMAGES,
  MAX_TEXT,
  MAX_VIDEO_BYTES,
  saveDraft,
  sendFeedback,
  shrinkImage,
  VIDEO_TYPES,
  type FeedbackKind,
  type SendResult,
} from '../feedback/feedback';
import { S, getLang } from '../i18n';
import { APP_VERSION } from '../version';
import './PlansPage.css';
import './SettingsPage.css';
import './FeedbackPage.css';

type Picked = { blob: Blob; url: string };

/** Ustawienia › Zgłoś błąd lub pomysł (0.9.39). */
export default function FeedbackPage() {
  const navigate = useNavigate();
  const F = S.settings.feedback;
  const settings = useLiveQuery(() => getSettings(), []);
  const draft = useMemo(() => loadDraft(), []);
  const [kind, setKind] = useState<FeedbackKind>(draft?.kind ?? 'bug');
  const [text, setText] = useState(draft?.text ?? '');
  const [contact, setContact] = useState<string | undefined>(draft?.contact);
  const [images, setImages] = useState<Picked[]>([]);
  const [video, setVideo] = useState<Picked | null>(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<SendResult['status'] | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  // The ranking nick is a handy default; it can be changed or cleared.
  const contactValue = contact ?? (settings?.rankToken ? (settings.rankNick ?? '') : '');
  const meta = useMemo(
    () => ({ version: APP_VERSION, device: deviceString(navigator.userAgent).slice(0, 60), lang: getLang(), screen: lastScreen() }),
    [],
  );

  useEffect(() => {
    if (done) return;
    saveDraft({ kind, text, contact });
  }, [kind, text, contact, done]);

  // Object URLs of the thumbnails are freed when they go away.
  const urls = useRef<string[]>([]);
  urls.current = [...images.map((i) => i.url), ...(video ? [video.url] : [])];
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/ustawienia'));

  const pickImages = async (files: FileList | null) => {
    setError('');
    for (const file of [...(files ?? [])].slice(0, MAX_IMAGES - images.length)) {
      try {
        const blob = await shrinkImage(file);
        setImages((list) => (list.length >= MAX_IMAGES ? list : [...list, { blob, url: URL.createObjectURL(blob) }]));
      } catch {
        setError(F.imageError);
      }
    }
  };

  const pickVideo = (files: FileList | null) => {
    setError('');
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setError(F.videoTooBig((file.size / 1024 / 1024).toFixed(1).replace('.', getLang() === 'pl' ? ',' : '.')));
      return;
    }
    // Some phones report no type for .mov; the server accepts only these three.
    const type = VIDEO_TYPES.includes(file.type) ? file.type : /\.mov$/i.test(file.name) ? 'video/quicktime' : /\.webm$/i.test(file.name) ? 'video/webm' : 'video/mp4';
    const blob = file.type === type ? file : new Blob([file], { type });
    if (video) URL.revokeObjectURL(video.url);
    setVideo({ blob, url: URL.createObjectURL(blob) });
  };

  const send = async () => {
    if (!text.trim()) {
      setError(F.needText);
      return;
    }
    setError('');
    setProgress(0);
    const files = [...images.map((i) => i.blob), ...(video ? [video.blob] : [])];
    const res = await sendFeedback({ kind, text: text.trim(), contact: contactValue.trim(), ...meta }, files, setProgress);
    setProgress(null);
    if (res.status === 'ok' || res.status === 'partial') {
      saveDraft(null);
      setDone(res.status);
      return;
    }
    setError({ offline: F.offline, failed: F.failed, tooMany: F.tooMany, noServer: F.noServer }[res.status]);
  };

  const again = () => {
    setText('');
    setImages([]);
    setVideo(null);
    setDone(null);
  };

  const header = (
    <>
      <button type="button" className="plan-back settings-back" aria-label={S.settings.back} onClick={back}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.settings.back}
      </button>
      <h1>{F.title}</h1>
    </>
  );

  if (done) {
    return (
      <article className="feedback">
        {header}
        <div className="feedback__done" role="status">
          <p className="feedback__done-title">🍌 {F.doneTitle}</p>
          {done === 'partial' && <p className="plan-muted">{F.partial}</p>}
          <button type="button" className="plan-btn plan-btn--primary plan-btn--block" onClick={() => navigate('/ustawienia')}>
            {F.doneBack}
          </button>
          <button type="button" className="plan-btn plan-btn--block" onClick={again}>
            {F.doneAnother}
          </button>
        </div>
      </article>
    );
  }

  const busy = progress !== null;
  return (
    <article className="feedback">
      {header}
      <p className="plan-muted">{F.intro}</p>

      <div className="feedback__kinds" role="radiogroup" aria-label={F.kindLabel}>
        {(['bug', 'idea', 'other'] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={`feedback__chip${kind === k ? ' feedback__chip--on' : ''}`} onClick={() => setKind(k)}>
            {F.kinds[k]}
          </button>
        ))}
      </div>

      <label className="feedback__field">
        <span className="feedback__label">{F.textLabel}</span>
        <textarea value={text} maxLength={MAX_TEXT} rows={6} placeholder={F.textPlaceholder} onChange={(e) => setText(e.target.value)} />
        <span className="feedback__counter" aria-hidden="true">{F.counter(text.length, MAX_TEXT)}</span>
      </label>

      <section className="feedback__media" aria-label={F.mediaTitle}>
        <p className="feedback__label">{F.mediaTitle}</p>
        <p className="plan-muted feedback__hint">{F.mediaHint}</p>
        <div className="feedback__thumbs">
          {images.map((img, i) => (
            <div key={img.url} className="feedback__thumb">
              <img src={img.url} alt={F.imageAlt(i + 1)} />
              <button type="button" aria-label={F.removeImage(i + 1)} onClick={() => { URL.revokeObjectURL(img.url); setImages((l) => l.filter((x) => x !== img)); }}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
          {video && (
            <div className="feedback__thumb feedback__thumb--video">
              <video src={video.url} muted playsInline preload="metadata" />
              <Video size={18} className="feedback__video-icon" aria-hidden="true" />
              <button type="button" aria-label={F.removeVideo} onClick={() => { URL.revokeObjectURL(video.url); setVideo(null); }}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        <div className="feedback__add">
          {images.length < MAX_IMAGES && (
            <button type="button" className="plan-btn" onClick={() => imageInput.current?.click()}>
              <ImagePlus size={18} aria-hidden="true" /> {F.addImage}
            </button>
          )}
          {!video && (
            <button type="button" className="plan-btn" onClick={() => videoInput.current?.click()}>
              <Video size={18} aria-hidden="true" /> {F.addVideo}
            </button>
          )}
        </div>
        <input ref={imageInput} type="file" accept="image/*" multiple hidden data-testid="feedback-images" onChange={(e) => { void pickImages(e.target.files); e.target.value = ''; }} />
        <input ref={videoInput} type="file" accept="video/*" hidden data-testid="feedback-video" onChange={(e) => { pickVideo(e.target.files); e.target.value = ''; }} />
      </section>

      <label className="feedback__field">
        <span className="feedback__label">{F.contactLabel}</span>
        <input type="text" value={contactValue} maxLength={80} autoComplete="off" onChange={(e) => setContact(e.target.value)} />
        <span className="plan-muted feedback__hint">{F.contactHint}</span>
      </label>

      <section className="feedback__meta" aria-label={F.metaTitle}>
        <p className="feedback__label">{F.metaTitle}</p>
        <dl>
          <dt>{F.metaVersion}</dt><dd>{meta.version}</dd>
          <dt>{F.metaDevice}</dt><dd>{meta.device}</dd>
          <dt>{F.metaLang}</dt><dd>{meta.lang === 'pl' ? 'polski' : 'English'}</dd>
          <dt>{F.metaScreen}</dt><dd>{meta.screen}</dd>
        </dl>
        <p className="plan-muted feedback__hint">{F.consent}</p>
      </section>

      {error && <p className="feedback__error" role="alert">{error}</p>}
      {busy && (
        <div className="feedback__progress">
          <progress value={progress ?? 0} max={1} aria-label={F.sending} />
          <span>{F.progress(Math.round((progress ?? 0) * 100))}</span>
        </div>
      )}
      <button type="button" className="plan-btn plan-btn--primary plan-btn--block feedback__send" disabled={busy} onClick={() => void send()}>
        {busy ? F.sending : F.send}
      </button>
    </article>
  );
}
