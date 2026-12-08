import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Calculator, ChevronRight, Smartphone, Sparkles, UserPlus, MessageSquareText, X } from 'lucide-react';
import PlateCalculatorSheet from '../components/PlateCalculatorSheet';
import WhatsNewSheet from '../components/WhatsNewSheet';
import InstallGuideSheet from '../components/InstallGuide';
import { CHANGELOG } from '../data/changelog';
import { APP_VERSION } from '../version';
import PushSetting from '../push/PushSetting';
import AccountSection from '../ranking/AccountSection';
import { cloudStatusText } from './CloudPage';
import { REST_SOUND_PRESETS, presetHasSound, previewSound, setBreakSilent, setSoundWanted } from '../audio/beep';
import { isAndroid, isIOS } from '../audio/backgroundRest';
import { parseWeight } from '../data/progression';

import { getSettings, updateSettings, WEIGHT_STEP_OPTIONS, BAR_WEIGHT_OPTIONS } from '../data/settings';
import { REST_OPTIONS, formatRest } from '../data/plans';
import { clampGoal } from '../data/motivation';
import { EFFORT_OPTIONS } from '../data/setTargets';
import type { AfterExerciseDone, AppSettings } from '../data/types';
import DeleteDataSheet, { type DeleteMode } from '../components/DeleteDataSheet';
import { countUserData, deleteAllUserData, deleteImportedHistory, type UserDataCounts } from '../data/wipe';
import { setsLabel, workoutsLabel } from '../data/plural';
import { THEMES, getTheme, setTheme, type ThemeId } from '../theme/themes';
import { S, getLang, setLang, type Lang } from '../i18n';
import './PlansPage.css';
import './SettingsPage.css';

const kg = (n: number) => S.settings.kg(n);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const AFTER_OPTIONS: [AfterExerciseDone, string][] = [
  ['next', S.settings.after.next],
  ['list', S.settings.after.list],
  ['stay', S.settings.after.stay],
];

const LANG_OPTIONS: [Lang, string][] = [
  ['pl', S.settings.language.pl],
  ['en', S.settings.language.en],
];

type NumKey = Exclude<{
  [K in keyof AppSettings]: AppSettings[K] extends number ? K : never;
}[keyof AppSettings], undefined>;

export default function SettingsPage() {
  const navigate = useNavigate();
  const settings = useLiveQuery(() => getSettings(), []);
  useEffect(() => {
    if (settings) {
      setBreakSilent(!!settings.restSoundBreaksSilent);
      setSoundWanted(presetHasSound(settings.restSoundPreset));
    }
  }, [settings]);
  const [calcOpen, setCalcOpen] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [del, setDel] = useState<{ mode: DeleteMode; counts: UserDataCounts } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeId>(getTheme);

  const askDelete = async (mode: DeleteMode) => {
    setDeleted(null);
    setDel({ mode, counts: await countUserData() });
  };

  const runDelete = async () => {
    if (!del) return;
    setDeleting(true);
    try {
      if (del.mode === 'imported') {
        const r = await deleteImportedHistory();
        setDeleted(S.settings.danger.importedDeleted(workoutsLabel(r.workouts), setsLabel(r.sets)));
      } else {
        await deleteAllUserData();
        navigate('/');
      }
    } finally {
      setDeleting(false);
      setDel(null);
    }
  };

  if (!settings) return <article><h1>{S.settings.title}</h1></article>;

  const save = (key: NumKey) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    void updateSettings({ [key]: Number(e.target.value) });

  const rest = REST_OPTIONS.includes(settings.defaultRestSec)
    ? REST_OPTIONS
    : [...REST_OPTIONS, settings.defaultRestSec].sort((a, b) => a - b);

  return (
    <article>
      <button
        type="button"
        className="plan-back settings-back"
        aria-label={S.settings.back}
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        {S.settings.back}
      </button>
      <h1>{S.settings.title}</h1>

      <Link to="/ustawienia/polec" className="settings-row settings-link settings-recommend">
        <span className="settings-row__label">
          <UserPlus size={18} aria-hidden="true" /> {S.settings.recommend.row}
        </span>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>
      <Link to="/ustawienia/zglos" className="settings-row settings-link settings-recommend">
        <span className="settings-row__label">
          <MessageSquareText size={18} aria-hidden="true" /> {S.settings.feedback.row}
        </span>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>

      <section className="settings-group" aria-labelledby="set-lang">
        <h2 id="set-lang" className="settings-group__title">{S.settings.language.title}</h2>
        <div role="radiogroup" aria-labelledby="set-lang">
          {LANG_OPTIONS.map(([value, label]) => (
            <label key={value} className="settings-row settings-radio">
              <span className="settings-row__label">{label}</span>
              <input
                type="radio"
                name="language"
                aria-label={label}
                checked={getLang() === value}
                onChange={() => setLang(value)}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="settings-group" aria-labelledby="set-new">
        <h2 id="set-new" className="settings-group__title">{S.settings.newExercise.title}</h2>
        <p className="settings-group__hint">
          {S.settings.newExercise.hint}
        </p>
        <SettingRow label={S.settings.newExercise.rest} id="s-rest">
          <select id="s-rest" value={settings.defaultRestSec} onChange={save('defaultRestSec')}>
            {rest.map((s) => <option key={s} value={s}>{formatRest(s)}</option>)}
          </select>
        </SettingRow>
        <SettingRow label={S.settings.newExercise.sets} id="s-sets">
          <select id="s-sets" value={settings.defaultSets} onChange={save('defaultSets')}>
            {range(1, 10).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </SettingRow>
        <SettingRow label={S.settings.newExercise.warmupSets} id="s-warm">
          <select id="s-warm" value={settings.defaultWarmupSets} onChange={save('defaultWarmupSets')}>
            {range(0, 5).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </SettingRow>
        <div className="settings-row">
          <span className="settings-row__label">{S.settings.newExercise.reps}</span>
          <span className="settings-row__range">
            <select aria-label={S.settings.newExercise.repsFrom}value={settings.defaultRepsMin} onChange={save('defaultRepsMin')}>
              {range(1, 30).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <span aria-hidden="true">–</span>
            <select aria-label={S.settings.newExercise.repsTo}value={settings.defaultRepsMax} onChange={save('defaultRepsMax')}>
              {range(1, 30).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </span>
        </div>
      </section>

      <section className="settings-group" aria-labelledby="set-effort">
        <h2 id="set-effort" className="settings-group__title">{S.settings.effort.title}</h2>
        <div role="radiogroup" aria-labelledby="set-effort">
          {EFFORT_OPTIONS.map((o) => (
            <label key={o.value} className="settings-row settings-radio">
              <span className="settings-row__label">
                {o.label}
                <small className="settings-row__sub">{o.hint}</small>
              </span>
              <input
                type="radio"
                name="effort-target"
                aria-label={o.label}
                checked={settings.effortTarget === o.value}
                onChange={() => void updateSettings({ effortTarget: o.value })}
              />
            </label>
          ))}
        </div>
        <p className="settings-group__hint">{S.settings.effort.hint}</p>
      </section>

      <section className="settings-group" aria-labelledby="set-goal">
        <h2 id="set-goal" className="settings-group__title">{S.settings.motivation.title}</h2>
        <p className="settings-group__hint">
          {S.settings.motivation.hint}
        </p>
        <SettingRow label={S.settings.motivation.weeklyGoal} id="s-goal">
          <select id="s-goal" value={clampGoal(settings.weeklyGoal)} onChange={save('weeklyGoal')}>
            {range(1, 7).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </SettingRow>
      </section>

      <section className="settings-group" aria-labelledby="set-rest">
        <h2 id="set-rest" className="settings-group__title">{S.settings.restEnd.title}</h2>
        <p className="settings-group__hint">
          {S.settings.restEnd.hint}
        </p>
        <div role="radiogroup" aria-labelledby="set-rest">
          {REST_SOUND_PRESETS.map((o) => (
            <div key={o.value} className="settings-row settings-radio settings-sound">
              <label className="settings-sound__pick">
                <span className="settings-row__label">{o.label}</span>
                <input
                  type="radio"
                  name="rest-sound-preset"
                  aria-label={o.label}
                  checked={settings.restSoundPreset === o.value}
                  onChange={() => void updateSettings({ restSoundPreset: o.value })}
                />
              </label>
              {presetHasSound(o.value) && (
                <button
                  type="button"
                  className="settings-sound__play"
                  aria-label={S.settings.restEnd.previewAria(o.label)}
                  onClick={() => void previewSound(o.value)}
                >
                  {S.settings.restEnd.preview}
                </button>
              )}
            </div>
          ))}
        </div>
        <ToggleRow
          label={S.settings.restEnd.ticks}
          checked={settings.restTicks}
          disabled={!presetHasSound(settings.restSoundPreset)}
          onChange={(v) => void updateSettings({ restTicks: v })}
        />
        <ToggleRow
          label={S.settings.restEnd.vibration}
          checked={settings.restVibration}
          onChange={(v) => void updateSettings({ restVibration: v })}
        />
        {isAndroid() && (
          <ToggleRow
            label={S.settings.restEnd.backgroundAudio}
            checked={!!settings.restBackgroundAudio}
            disabled={!presetHasSound(settings.restSoundPreset)}
            onChange={(v) => void updateSettings({ restBackgroundAudio: v })}
          />
        )}
        {isIOS() && (
          <ToggleRow
            label={S.settings.restEnd.breakSilent}
            checked={!!settings.restSoundBreaksSilent}
            disabled={!presetHasSound(settings.restSoundPreset)}
            onChange={(v) => {
              setBreakSilent(v);
              void updateSettings({ restSoundBreaksSilent: v });
            }}
          />
        )}
        {isIOS() && (
          <p className="settings-group__hint">
            {settings.restSoundBreaksSilent
              ? S.settings.restEnd.breakSilentOnHint
              : S.settings.restEnd.breakSilentOffHint}
          </p>
        )}
        <RestLockNote background={!!settings.restBackgroundAudio} push={!!settings.restPush} />
        <PushSetting on={!!settings.restPush} pushId={settings.pushId} monthPush={settings.monthPush} />
      </section>

      <section className="settings-group" aria-labelledby="set-after">
        <h2 id="set-after" className="settings-group__title">{S.settings.afterExercise.title}</h2>
        <p className="settings-group__hint">{S.settings.afterExercise.hint}</p>
        <div role="radiogroup" aria-labelledby="set-after">
          {AFTER_OPTIONS.map(([value, label]) => (
            <label key={value} className="settings-row settings-radio">
              <span className="settings-row__label">{label}</span>
              <input
                type="radio"
                name="after-exercise-done"
                checked={settings.afterExerciseDone === value}
                onChange={() => void updateSettings({ afterExerciseDone: value })}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="settings-group" aria-labelledby="set-theme">
        <h2 id="set-theme" className="settings-group__title">{S.settings.appearance.title}</h2>
        <p className="settings-group__hint">{S.settings.appearance.hint}</p>
        <div role="radiogroup" aria-labelledby="set-theme">
          {THEMES.map((t) => (
            <label key={t.id} className="settings-row settings-radio">
              <span className="settings-row__label settings-theme">
                <span className="settings-theme__swatch" style={{ background: t.accent }} aria-hidden="true" />
                {t.label}
              </span>
              <input
                type="radio"
                name="theme"
                aria-label={t.label}
                checked={theme === t.id}
                onChange={() => {
                  setTheme(t.id);
                  setThemeState(t.id);
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="settings-group" aria-labelledby="set-adv">
        <h2 id="set-adv" className="settings-group__title">{S.settings.advanced.title}</h2>
        <p className="settings-group__hint">
          {S.settings.advanced.hint}
        </p>
        <ToggleRow
          label={S.settings.advanced.showRir}
          checked={settings.showRir}
          onChange={(v) => void updateSettings({ showRir: v })}
        />
        <ToggleRow
          label={S.settings.advanced.askDifficulty}
          checked={settings.showRir && settings.askDifficultyAfterSet}
          disabled={!settings.showRir}
          onChange={(v) => void updateSettings({ askDifficultyAfterSet: v })}
        />
      </section>

      <AccountSection settings={settings} />

      <section className="settings-group" aria-labelledby="set-data">
        <h2 id="set-data" className="settings-group__title">{S.settings.data.title}</h2>
        <Link to="/ustawienia/kopia" className="settings-row settings-link">
          <span className="settings-row__label">{S.settings.data.backup}</span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
        <Link to="/ustawienia/chmura" className="settings-row settings-link">
          <span className="settings-row__label">{S.settings.data.cloud}</span>
          <span className="settings-cloud-state">{settings.cloudOn ? S.settings.data.cloudOn : S.settings.data.cloudOff}</span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
        {settings.cloudOn && <p className="settings-group__hint">{cloudStatusText(settings.cloudLastAt)}</p>}
        <Link to="/ustawienia/import" className="settings-row settings-link">
          <span className="settings-row__label">{S.settings.data.importHistory}</span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
        <Link to="/ustawienia/plan-z-historii" className="settings-row settings-link">
          <span className="settings-row__label">{S.settings.data.planFromHistory}</span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
        <ToggleRow
          label={S.settings.data.errorReports}
          checked={settings.errorReports !== false}
          onChange={(v) => void updateSettings({ errorReports: v })}
        />
        <p className="settings-group__hint">
          {S.settings.data.errorReportsHint}
        </p>
      </section>

      <section className="settings-group" aria-labelledby="set-weight">
        <h2 id="set-weight" className="settings-group__title">{S.settings.weight.title}</h2>
        <SettingRow label={S.settings.weight.step} id="s-step">
          <select id="s-step" value={settings.defaultWeightStep} onChange={save('defaultWeightStep')}>
            {WEIGHT_STEP_OPTIONS.map((n) => <option key={n} value={n}>{kg(n)}</option>)}
          </select>
        </SettingRow>
        <SettingRow label={S.settings.weight.bar} id="s-bar">
          <select id="s-bar" value={settings.barWeight} onChange={save('barWeight')}>
            {BAR_WEIGHT_OPTIONS.map((n) => <option key={n} value={n}>{kg(n)}</option>)}
          </select>
        </SettingRow>
        <PlatesRow plates={settings.plates} />
        <button type="button" className="settings-row settings-link settings-calc" onClick={() => setCalcOpen(true)}>
          <span className="settings-row__label">
            <Calculator size={18} aria-hidden="true" /> {S.settings.weight.plateCalculator}
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </section>
      {calcOpen && <PlateCalculatorSheet onClose={() => setCalcOpen(false)} />}
      {installOpen && <InstallGuideSheet onClose={() => setInstallOpen(false)} />}
      {newsOpen && <WhatsNewSheet title={S.settings.whatsNew.title} entries={CHANGELOG} showVersions onClose={() => setNewsOpen(false)} />}

      <section className="settings-group" aria-labelledby="set-about">
        <h2 id="set-about" className="settings-group__title">{S.settings.about.title}</h2>
        <button type="button" className="settings-row settings-link settings-calc" onClick={() => setInstallOpen(true)}>
          <span className="settings-row__label">
            <Smartphone size={18} aria-hidden="true" /> {S.settings.about.installGuide}
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        <div className="settings-row">
          <span className="settings-row__label">{S.settings.about.version}</span>
          <span className="settings-version">{APP_VERSION}</span>
        </div>
        <button type="button" className="settings-row settings-link settings-calc" onClick={() => setNewsOpen(true)}>
          <span className="settings-row__label">
            <Sparkles size={18} aria-hidden="true" /> {S.settings.about.whatsNew}
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        <p className="settings-group__hint settings-about">
          {S.settings.about.licensePrefix}{' '}
          <a href="https://github.com/repcak135/gym-app" target="_blank" rel="noreferrer">{S.settings.about.sourceCode}</a>.{' '}
          {S.settings.about.exercisesPrefix} <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer">free-exercise-db</a>{' '}
          {S.settings.about.withPhotos}{' '}
          <a href="https://github.com/DuarteSantos8/openGym" target="_blank" rel="noreferrer">openGym</a> {S.settings.about.noPhotos}
        </p>
      </section>

      <section className="settings-group settings-group--danger" aria-labelledby="set-danger">
        <h2 id="set-danger" className="settings-group__title">{S.settings.danger.title}</h2>
        <p className="settings-group__hint">{S.settings.danger.hint}</p>
        {deleted && <p className="settings-deleted" role="status">{deleted}</p>}
        <button type="button" className="settings-danger" onClick={() => void askDelete('imported')}>
          {S.settings.danger.deleteImported}
        </button>
        <button type="button" className="settings-danger" onClick={() => void askDelete('all')}>
          {S.settings.danger.deleteAll}
        </button>
      </section>
      {del && (
        <DeleteDataSheet
          mode={del.mode}
          counts={del.counts}
          busy={deleting}
          onConfirm={() => void runDelete()}
          onCancel={() => setDel(null)}
        />
      )}
    </article>
  );
}

function SettingRow({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="settings-row">
      <label className="settings-row__label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

/** Why the end sound may be late with the screen off: different on Android and iPhone. */
function RestLockNote({ background, push }: { background: boolean; push: boolean }) {
  if (isAndroid()) {
    return (
      <p className="settings-group__hint settings-rest-lock">
        {background
          ? S.settings.restEnd.androidBgHint
          : S.settings.restEnd.androidNoBgHint}
      </p>
    );
  }
  if (isIOS()) {
    return (
      <p className="settings-group__hint settings-rest-lock">
        {push
          ? S.settings.restEnd.iosPushHint
          : S.settings.restEnd.iosNoPushHint}
      </p>
    );
  }
  return null;
}

function ToggleRow({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="settings-row settings-toggle">
      <span className="settings-row__label">{label}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function PlatesRow({ plates }: { plates: number[] }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const sorted = [...plates].sort((a, b) => b - a);
  const add = () => {
    const n = parseWeight(text);
    if (n === null || n <= 0 || n > 100) return setError(S.settings.weight.plateError);
    setError(null);
    setText('');
    if (!plates.includes(n)) void updateSettings({ plates: [...plates, n].sort((a, b) => b - a) });
  };
  return (
    <div className="settings-plates">
      <span className="settings-row__label">{S.settings.weight.platesLabel}</span>
      <ul className="settings-plates__list" aria-label={S.settings.weight.platesLabel}>
        {sorted.map((p) => (
          <li key={p}>
            {kg(p)}
            <button
              type="button"
              aria-label={S.settings.weight.removePlateAria(kg(p))}
              onClick={() => void updateSettings({ plates: plates.filter((x) => x !== p) })}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
        {sorted.length === 0 && <li className="settings-plates__empty">{S.settings.weight.noPlates}</li>}
      </ul>
      <form className="settings-plates__add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input
          inputMode="decimal"
          aria-label={S.settings.weight.newPlateAria}
          placeholder={S.settings.weight.newPlatePlaceholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit">{S.settings.weight.addPlate}</button>
      </form>
      {error && <p className="settings-plates__error" role="alert">{error}</p>}
    </div>
  );
}
