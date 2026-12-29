import { useLayoutEffect, useMemo, useRef } from 'react';

const stack: HTMLElement[] = [];
const focus = (el: HTMLElement) => el.focus({ preventScroll: true });

// 0.9.48: only the top dialog owns the keyboard, even when focus is outside it.
export function useSheetFocus(onClose: () => void, open = true) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });
  // Capture before React commits an autoFocus input.
  const opener = useMemo(() => open ? document.activeElement : null, [open]);

  useLayoutEffect(() => {
    const sheet = ref.current;
    if (!open || !sheet) return;
    stack.push(sheet);
    if (!sheet.contains(document.activeElement)) focus(sheet);

    const keydown = (e: KeyboardEvent) => {
      if (stack.at(-1) !== sheet || e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const controls = Array.from(sheet.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]',
      )).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled, input[type="hidden"]') &&
        !el.closest('[hidden], [inert]') && getComputedStyle(el).visibility !== 'hidden' &&
        getComputedStyle(el).display !== 'none');
      const first = controls[0];
      const last = controls.at(-1);
      const active = document.activeElement;
      if (active !== (e.shiftKey ? first : last) && controls.some((el) => el === active)) return;
      e.preventDefault();
      focus((e.shiftKey ? last : first) ?? sheet);
    };

    document.addEventListener('keydown', keydown, true);
    return () => {
      document.removeEventListener('keydown', keydown, true);
      const top = stack.at(-1) === sheet;
      stack.splice(stack.indexOf(sheet), 1);
      if (top && opener instanceof HTMLElement && opener.isConnected) focus(opener);
    };
  }, [open, opener]);

  return ref;
}
