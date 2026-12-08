import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { haptic, motionMs } from '../haptics';

/**
 * Drag-to-reorder for a vertical list, driven by a handle (pointer events with capture).
 *
 * Everything during the drag is done with `transform` on the DOM nodes (no React state per
 * move): the dragged row follows the finger 1:1, the rows it passes slide out of the way,
 * a placeholder marks the drop slot, and the scroll area scrolls by itself near its edges.
 * On release the row glides into the slot, then `onDrop(from, to)` saves the new order.
 * Transforms are cleared in a layout effect when `orderKey` changes (the list re-rendered in
 * the new order), so there is no flash of the old order.
 *
 * Dependency-free on purpose: the list is small (≤ ~20 rows), and a library (dnd-kit) would
 * add ~40 KB for the same behaviour.
 */

export const SLIDE_MS = 150;
const EDGE = 72; // px from the top/bottom edge of the scroll area where auto-scroll starts
const MAX_SPEED = 14; // px per frame at the very edge

type Drag = {
  pointerId: number;
  from: number;
  to: number;
  items: HTMLElement[];
  /** Extra nodes moving with item k (e.g. a superset heading above it). */
  extras: (HTMLElement | null)[];
  /** Block of item k relative to the list: top of its heading (or itself) to the next block. */
  blockTop: number[];
  blockSize: number[];
  itemTop: number[];
  itemMid: number[];
  shift: number[];
  scroller: HTMLElement | null;
  scroll0: number;
  startY: number;
  lastY: number;
  topEdge: number;
  bottomEdge: number;
  raf: number;
};

type Options = {
  listRef: React.RefObject<HTMLElement | null>;
  placeholderRef: React.RefObject<HTMLElement | null>;
  /** Changes whenever the list order changes (e.g. ids joined). */
  orderKey: string;
  onDrop: (from: number, to: number) => void | Promise<void>;
  /** Optional: a node that must move together with item i (shown above it). */
  extraOf?: (item: HTMLElement) => HTMLElement | null;
};

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Floating bars (bottom nav, rest bar) cover the bottom of the scroll area: auto-scroll above them. */
function visibleBottom(scrollerBottom: number): number {
  let bottom = Math.min(scrollerBottom, window.innerHeight);
  for (const el of document.querySelectorAll<HTMLElement>('.bottom-nav, .rest-global .rest-bar, .rest-bar')) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.top < bottom && r.top > 120 && getComputedStyle(el).position === 'fixed') bottom = r.top;
  }
  return bottom;
}

export function useDragReorder({ listRef, placeholderRef, orderKey, onDrop, extraOf }: Options) {
  const items = useRef<(HTMLElement | null)[]>([]);
  const drag = useRef<Drag | null>(null);
  /** Nodes still carrying transforms after a drop, cleared once the new order is rendered. */
  const pending = useRef<{ nodes: HTMLElement[]; timer: number } | null>(null);

  const clear = useCallback((nodes: HTMLElement[]) => {
    for (const n of nodes) {
      n.style.transition = '';
      n.style.transform = '';
      n.classList.remove('drag-lifted', 'drag-dropping');
    }
    const ph = placeholderRef.current;
    if (ph) ph.style.display = 'none';
    listRef.current?.classList.remove('drag-active');
  }, [listRef, placeholderRef]);

  const flushPending = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    clearTimeout(p.timer);
    clear(p.nodes);
  }, [clear]);

  // The list rendered in the new order: remove the drop transforms in the same frame.
  useLayoutEffect(() => {
    flushPending();
  }, [orderKey, flushPending]);

  useEffect(() => () => {
    const d = drag.current;
    if (d) cancelAnimationFrame(d.raf);
  }, []);

  const itemRef = (i: number) => (el: HTMLElement | null) => {
    items.current[i] = el;
  };

  const allNodes = (d: Drag) => [...d.items, ...d.extras.filter((x): x is HTMLElement => !!x)];

  const setY = (k: number, d: Drag, y: number) => {
    const t = y ? `translate3d(0, ${y}px, 0)` : '';
    d.items[k].style.transform = t;
    const ex = d.extras[k];
    if (ex) ex.style.transform = t;
  };

  /** Pointer position in list coordinates (unaffected by scrolling). */
  const offset = (d: Drag) => d.lastY - d.startY + ((d.scroller?.scrollTop ?? 0) - d.scroll0);

  const layout = (d: Drag) => {
    const dy = offset(d);
    const center = d.itemMid[d.from] + dy;
    let to = 0;
    for (let k = 0; k < d.items.length; k++) if (k !== d.from && d.itemMid[k] < center) to++;
    // Dragged row follows the finger; it is lifted with a slight scale (CSS) on top of the shift.
    const lifted = `translate3d(0, ${dy}px, 0) scale(1.03)`;
    d.items[d.from].style.transform = lifted;
    const exFrom = d.extras[d.from];
    if (exFrom) exFrom.style.transform = `translate3d(0, ${dy}px, 0)`;
    if (to !== d.to) {
      d.to = to;
      haptic('tick');
    }
    const size = d.blockSize[d.from];
    for (let k = 0; k < d.items.length; k++) {
      if (k === d.from) continue;
      const s = d.from < k && k <= to ? -size : to <= k && k < d.from ? size : 0;
      if (s !== d.shift[k]) {
        d.shift[k] = s;
        setY(k, d, s);
      }
    }
    const ph = placeholderRef.current;
    if (ph) {
      ph.style.transform = `translate3d(0, ${slotTop(d) - d.itemTop[d.from]}px, 0)`;
    }
  };

  /** Top of the dragged row once dropped at d.to (list coordinates). */
  const slotTop = (d: Drag) => {
    const { from, to } = d;
    if (to > from) {
      let top = d.itemTop[from];
      for (let k = from + 1; k <= to; k++) top += d.blockSize[k];
      return top;
    }
    if (to < from) return d.itemTop[from] - (d.blockTop[from] - d.blockTop[to]) ;
    return d.itemTop[from];
  };

  const tick = () => {
    const d = drag.current;
    if (!d) return;
    const sc = d.scroller;
    if (sc) {
      let v = 0;
      if (d.lastY < d.topEdge + EDGE) v = -Math.min(1, (d.topEdge + EDGE - d.lastY) / EDGE);
      else if (d.lastY > d.bottomEdge - EDGE) v = Math.min(1, (d.lastY - (d.bottomEdge - EDGE)) / EDGE);
      if (v !== 0) {
        const before = sc.scrollTop;
        sc.scrollTop = before + Math.round(v * v * Math.sign(v) * MAX_SPEED) || before + Math.sign(v);
        if (sc.scrollTop !== before) layout(d);
      }
    }
    d.raf = requestAnimationFrame(tick);
  };

  const start = (e: React.PointerEvent<HTMLElement>, from: number) => {
    if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    flushPending();
    const list = listRef.current;
    const nodes = items.current.filter((x): x is HTMLElement => !!x && x.isConnected);
    if (!list || !nodes[from]) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const listTop = list.getBoundingClientRect().top;
    const rects = nodes.map((n) => n.getBoundingClientRect());
    const extras = nodes.map((n) => extraOf?.(n) ?? null);
    const blockTop = nodes.map((_, k) => (extras[k] ?? nodes[k]).getBoundingClientRect().top - listTop);
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const blockSize = nodes.map((_, k) =>
      k + 1 < nodes.length ? blockTop[k + 1] - blockTop[k] : rects[k].bottom - listTop - blockTop[k] + gap,
    );
    const scroller = scrollParent(list);
    const sr = scroller?.getBoundingClientRect();
    const d: Drag = {
      pointerId: e.pointerId,
      from,
      to: from,
      items: nodes,
      extras,
      blockTop,
      blockSize,
      itemTop: rects.map((r) => r.top - listTop),
      itemMid: rects.map((r) => r.top - listTop + r.height / 2),
      shift: nodes.map(() => 0),
      scroller,
      scroll0: scroller?.scrollTop ?? 0,
      startY: e.clientY,
      lastY: e.clientY,
      topEdge: Math.max(0, sr?.top ?? 0),
      bottomEdge: visibleBottom(sr?.bottom ?? window.innerHeight),
      raf: 0,
    };
    drag.current = d;
    const slide = `transform ${motionMs(SLIDE_MS)}ms cubic-bezier(0.2, 0, 0, 1)`;
    nodes.forEach((n, k) => {
      n.style.transition = k === from ? 'none' : slide;
      if (extras[k]) extras[k]!.style.transition = k === from ? 'none' : slide;
    });
    nodes[from].classList.add('drag-lifted');
    list.classList.add('drag-active');
    const ph = placeholderRef.current;
    if (ph) {
      ph.style.transition = slide;
      ph.style.top = `${d.itemTop[from]}px`;
      ph.style.height = `${rects[from].height}px`;
      ph.style.transform = '';
      ph.style.display = 'block';
    }
    layout(d);
    haptic('tick');
    d.raf = requestAnimationFrame(tick);
  };

  const move = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.lastY = e.clientY;
    layout(d);
  };

  const end = (e: React.PointerEvent<HTMLElement>, commit: boolean) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(d.raf);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const { from } = d;
    const to = commit ? d.to : from;
    const dragged = d.items[from];
    const ms = motionMs(SLIDE_MS);
    const glide = `transform ${ms}ms cubic-bezier(0.2, 0, 0, 1)`;
    dragged.classList.add('drag-dropping');
    dragged.classList.remove('drag-lifted');
    dragged.style.transition = glide;
    const exFrom = d.extras[from];
    if (exFrom) exFrom.style.transition = glide;
    const nodes = allNodes(d);
    if (to === from) {
      // Cancelled or dropped where it was: everything slides back.
      for (let k = 0; k < d.items.length; k++) setY(k, d, 0);
      const ph = placeholderRef.current;
      if (ph) ph.style.display = 'none';
      window.setTimeout(() => clear(nodes), ms + 30);
      return;
    }
    d.to = to;
    setY(from, d, slotTop(d) - d.itemTop[from]);
    const timer = window.setTimeout(async () => {
      // Keep the transforms until the list re-renders in the new order (layout effect above);
      // the fallback timer clears them if the save changes nothing.
      pending.current = { nodes, timer: window.setTimeout(flushPending, 800) };
      try {
        await onDrop(from, to);
      } catch {
        flushPending();
      }
    }, ms);
    void timer;
  };

  const handleProps = (i: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => start(e, i),
    onPointerMove: move,
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => end(e, true),
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => end(e, false),
    onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => end(e, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return { itemRef, handleProps };
}
