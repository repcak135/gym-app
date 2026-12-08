import { beforeEach, describe, expect, it } from 'vitest';
import { fitSize, lastScreen, loadDraft, noteScreen, saveDraft } from './feedback';

describe('feedback helpers (0.9.39)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('fitSize keeps the ratio and never upscales', () => {
    expect(fitSize(4032, 3024)).toEqual({ w: 1280, h: 960 });
    expect(fitSize(1170, 2532)).toEqual({ w: 591, h: 1280 });
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 });
  });

  it('remembers the last screen outside Ustawienia, without the query', () => {
    expect(lastScreen()).toBe('#/ustawienia');
    noteScreen('/trening');
    noteScreen('/ustawienia');
    noteScreen('/ustawienia/zglos');
    expect(lastScreen()).toBe('#/trening');
    noteScreen('/plany/x?data=secret');
    expect(lastScreen()).toBe('#/plany/x');
  });

  it('keeps a draft until it is sent; an empty one is removed', () => {
    saveDraft({ kind: 'idea', text: 'Ciemny motyw', contact: 'Ola' });
    expect(loadDraft()).toEqual({ kind: 'idea', text: 'Ciemny motyw', contact: 'Ola' });
    saveDraft({ kind: 'bug', text: '  ' });
    expect(loadDraft()).toBeNull();
    localStorage.setItem('gym.feedbackDraft', '{bad');
    expect(loadDraft()).toBeNull();
  });
});
