import { useEffect, useRef } from 'react';
import { useNow } from '../../hooks/useNow';
import { formatClock, restRemainingSec } from '../../data/progression';
import { endRest, extendRest, skipRest } from '../../data/workouts';
import {
  cancelScheduled,
  playAlarmNow,
  playTick,
  playsLive,
  presetHasSound,
  scheduleRestSound,
  vibrateRestEnd,
} from '../../audio/beep';
import { backgroundCovers, startBackgroundRest, stopBackgroundRest, stopBackgroundRestIfPending } from '../../audio/backgroundRest';
import type { RestSoundPreset } from '../../data/types';
import { S } from '../../i18n';

interface RestBarProps {
  workoutId: string;
  restEndsAt?: number;
  restTotalSec?: number;
  /** The last rest ran out at this time: the bar stays as "Koniec przerwy" until the next set. */
  restEndedAt?: number;
  preset: RestSoundPreset;
  /** Soft 3-2-1 ticks (only with a sound preset). */
  ticks: boolean;
  vibration: boolean;
  /** Android "Graj w tle": the rest plays as one audio file with the end sound inside. */
  background?: boolean;
  /** Rest is over. `lateMs` > 0: it ended that long ago, while the app was hidden or closed. */
  onEnd: (lateMs: number) => void;
  /** Shown outside the workout screen: tapping the label/time opens the workout. */
  onOpen?: () => void;
}

/** The "Koniec przerwy" bar hides itself after this long without a new set. */
const ENDED_BAR_MAX_SEC = 30 * 60;
/** A rest that ended more than this long ago is "late": the banner says how long ago. */
const LATE_MS = 3000;
/**
 * Coming back to the app (iPhone suspends it when locked) up to this long after the rest
 * ended still plays the end sound once; later (e.g. reopened the next day) only the banner.
 */
const RETURN_ALERT_MS = 15 * 60 * 1000;

/** Rest countdown from the stored end time, so it is right after the app was in the background. */
export default function RestBar({ workoutId, restEndsAt, restTotalSec, restEndedAt, preset, ticks, vibration, background = false, onEnd, onOpen }: RestBarProps) {
  const sound = presetHasSound(preset);
  const vibrate = vibration || preset === 'vibrate';
  const tickOn = ticks && sound;
  const endedShown = restEndsAt === undefined && restEndedAt !== undefined;
  const now = useNow(250, restEndsAt !== undefined || endedShown);
  const remaining = restRemainingSec(restEndsAt, now);
  const handled = useRef<number | undefined>(undefined);
  const ticked = useRef<string>('');

  // Android "Graj w tle": one audio file that keeps playing with the screen off.
  const bgOn = background && sound && restEndsAt !== undefined && !playsLive();
  useEffect(() => {
    if (!bgOn || restEndsAt === undefined) return;
    startBackgroundRest(restEndsAt, preset, tickOn);
    // A new end time (+15 s) restarts it; a rest that is over keeps its end sound playing.
    return () => stopBackgroundRestIfPending();
  }, [bgOn, restEndsAt, preset, tickOn]);

  // Android/desktop: ticks + alarm scheduled ahead on the audio clock (unless the file above plays them).
  useEffect(() => {
    if (restEndsAt === undefined || !sound || bgOn) {
      cancelScheduled();
      return;
    }
    scheduleRestSound(restEndsAt, tickOn, preset);
    const onVisible = () => {
      if (document.visibilityState === 'visible') scheduleRestSound(restEndsAt, tickOn, preset);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [restEndsAt, sound, tickOn, preset, bgOn]);

  useEffect(() => () => {
    cancelScheduled();
    stopBackgroundRestIfPending();
  }, []);

  // iOS: soft ticks at 3-2-1 s, played live.
  useEffect(() => {
    if (!tickOn || !playsLive() || restEndsAt === undefined) return;
    if (remaining >= 1 && remaining <= 3) {
      const key = `${restEndsAt}:${remaining}`;
      if (ticked.current !== key) {
        ticked.current = key;
        playTick();
      }
    }
  }, [remaining, restEndsAt, tickOn]);

  // End of rest: alert once, then clear the rest so a reload does not alert again.
  useEffect(() => {
    if (restEndsAt === undefined || remaining > 0) return;
    // Hidden timers can reach zero before visibility changes (0.9.48).
    const complete = () => {
      if (handled.current === restEndsAt || document.visibilityState !== 'visible') return;
      handled.current = restEndsAt;
      const lateMs = Date.now() - restEndsAt;
      const late = lateMs > LATE_MS;
      if (!late) {
        if (sound && playsLive()) void playAlarmNow(preset);
        if (vibrate) vibrateRestEnd();
      } else if (lateMs <= RETURN_ALERT_MS && !backgroundCovers(restEndsAt)) {
        // Back in the app after the rest ended (the scheduled sound may not have played): once now.
        cancelScheduled();
        if (sound) void playAlarmNow(preset, { missed: true });
        if (vibrate) vibrateRestEnd();
      }
      onEnd(late ? lateMs : 0);
      void endRest(workoutId, restEndsAt);
    };
    complete();
    document.addEventListener('visibilitychange', complete);
    return () => document.removeEventListener('visibilitychange', complete);
  }, [remaining, restEndsAt, sound, preset, vibrate, onEnd, workoutId]);

  // After the rest ran out: keep the bar, counting up, until the next set or "Zamknij" (max 30 min).
  if (endedShown && restEndedAt !== undefined) {
    const since = Math.max(0, Math.floor((now - restEndedAt) / 1000));
    if (since > ENDED_BAR_MAX_SEC) return null;
    const info = (
      <>
        <span className="rest-bar__label">{S.workout.restBar.ended}</span>
        <span className="rest-bar__time rest-bar__time--ended">+{formatClock(since)}</span>
      </>
    );
    return (
      <div className="rest-bar rest-bar--ended" role="status" aria-label={S.workout.restBar.ended}>
        <div className="rest-bar__row">
          {onOpen ? (
            <button type="button" className="rest-bar__open" onClick={onOpen} aria-label={S.workout.restBar.back}>
              {info}
            </button>
          ) : (
            info
          )}
          <button type="button" className="rest-bar__btn" onClick={() => void skipRest(workoutId)}>
            {S.workout.restBar.close}
          </button>
        </div>
      </div>
    );
  }
  if (restEndsAt === undefined || remaining <= 0) return null;

  const total = Math.max(restTotalSec ?? remaining, remaining);
  const progress = total > 0 ? 1 - remaining / total : 1;

  return (
    <div className={`rest-bar${remaining <= 3 ? ' rest-bar--ending' : ''}`} role="timer" aria-label={S.workout.restBar.rest}>
      <div className="rest-bar__track" aria-hidden="true">
        <div className="rest-bar__fill" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="rest-bar__row">
        {onOpen ? (
          <button type="button" className="rest-bar__open" onClick={onOpen} aria-label={S.workout.restBar.back}>
            <span className="rest-bar__label">{S.workout.restBar.rest}</span>
            <span className="rest-bar__time">{formatClock(remaining)}</span>
          </button>
        ) : (
          <>
            <span className="rest-bar__label">{S.workout.restBar.rest}</span>
            <span className="rest-bar__time">{formatClock(remaining)}</span>
          </>
        )}
        <button type="button" className="rest-bar__btn" onClick={() => void extendRest(workoutId, 15)}>
          +15 s
        </button>
        <button
          type="button"
          className="rest-bar__btn rest-bar__btn--skip"
          onClick={() => {
            handled.current = restEndsAt; // skipped on purpose: no alert
            cancelScheduled();
            stopBackgroundRest();
            void skipRest(workoutId);
          }}
        >
          {S.workout.restBar.skip}
        </button>
      </div>
    </div>
  );
}

/** "0:45 temu" for a rest that ended while the app was hidden. */
export function endedAgoText(lateMs: number): string {
  const sec = Math.floor(lateMs / 1000);
  return sec >= 3600 ? S.workout.restBar.endedOverHour : S.workout.restBar.endedAgo(formatClock(sec));
}

/** Big "Koniec przerwy!" with a short screen flash; tap or wait to dismiss. */
export function RestEndBanner({ lateMs = 0, onDismiss }: { lateMs?: number; onDismiss: () => void }) {
  useEffect(() => {
    const id = setTimeout(onDismiss, lateMs > 0 ? 8000 : 5000);
    return () => clearTimeout(id);
  }, [onDismiss, lateMs]);
  return (
    <button type="button" className="rest-end" role="alert" onClick={onDismiss}>
      <span className="rest-end__flash" aria-hidden="true" />
      <span className="rest-end__card">
        <span className="rest-end__title">{S.workout.restBar.endTitle}</span>
        {lateMs > 0 && <span className="rest-end__ago">{endedAgoText(lateMs)}</span>}
        <span className="rest-end__hint">{S.workout.restBar.endHint}</span>
      </span>
    </button>
  );
}
