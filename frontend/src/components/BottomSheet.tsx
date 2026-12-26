'use client';

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  ReactNode,
} from 'react';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Scrollable body content. If you have a primary action button (e.g. submit),
   * pass it via `actions` instead so it remains pinned above the keyboard.
   */
  children: ReactNode;
  /**
   * Optional sticky action area rendered below the scrollable body.
   * When a software keyboard is open these elements stay above it and are always
   * reachable, while the scrollable body shrinks to fit the remaining space.
   */
  actions?: ReactNode;
  /** Accessible label for the dialog */
  ariaLabel?: string;
}

/**
 * Returns the available visual-viewport height in pixels.
 *
 * `window.visualViewport.height` shrinks when the software keyboard opens on
 * mobile. When the API is unavailable (SSR / test env) we fall back to
 * `window.innerHeight`.
 */
function getVisualHeight(): number {
  if (typeof window === 'undefined') return 0;
  return window.visualViewport?.height ?? window.innerHeight;
}

/**
 * Mobile bottom sheet with:
 *  - Slide-up 300 ms spring animation on open/close
 *  - Drag-to-dismiss via touch gesture
 *  - Focus trap inside the sheet
 *  - ESC key to close
 *  - safe-area-inset-bottom respected via padding
 *  - role="dialog" + aria-modal="true"
 *  - Keyboard-aware layout: focused input and primary action stay reachable
 *    when the software keyboard reduces the visible viewport.
 */
export function BottomSheet({
  isOpen,
  onClose,
  children,
  actions,
  ariaLabel = 'Action sheet',
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);
  const dragCurrentY = useRef<number>(0);
  const [translateY, setTranslateY] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);

  // ── Visual viewport tracking ────────────────────────────────────────────
  // `visualViewportHeight` reflects the height of the visible area after
  // accounting for the on-screen keyboard. `keyboardOffset` is how many pixels
  // the keyboard currently occupies at the bottom of the screen.
  const [visualViewportHeight, setVisualViewportHeight] = useState<number>(
    getVisualHeight,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => setVisualViewportHeight(getVisualHeight());

    // Prefer the VisualViewport API (supported on all modern mobile browsers)
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', update);
      window.visualViewport.addEventListener('scroll', update);
    } else {
      // Fallback: listen to the window resize which fires on some browsers
      window.addEventListener('resize', update);
    }

    // Sync immediately in case the viewport already differs from innerHeight
    update();

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', update);
        window.visualViewport.removeEventListener('scroll', update);
      } else {
        window.removeEventListener('resize', update);
      }
    };
  }, []);

  // Keyboard height = gap between the visual viewport bottom and the layout
  // viewport bottom. This is exactly the space the on-screen keyboard occupies.
  const keyboardHeight =
    typeof window !== 'undefined'
      ? Math.max(0, window.innerHeight - visualViewportHeight)
      : 0;

  // The sheet must not taller than 92% of the *visual* viewport height so that
  // it always fits on screen even in landscape with the keyboard open.
  const maxSheetHeight =
    visualViewportHeight > 0 ? Math.floor(visualViewportHeight * 0.92) : 0;

  // ── Mount → animate in ──────────────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
    } else if (rendered) {
      setVisible(false);
      const t = setTimeout(() => setRendered(false), 320);
      return () => clearTimeout(t);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── ESC key ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  // ── Focus trap ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen || !sheetRef.current) return;
    const sheet = sheetRef.current;
    const focusable = sheet.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const prevFocus = document.activeElement as HTMLElement | null;
    first?.focus();

    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      prevFocus?.focus();
    };
  }, [isOpen]);

  // ── Prevent body scroll while sheet is open ─────────────────────────────
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // ── Drag handlers ───────────────────────────────────────────────────────
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
    dragCurrentY.current = 0;
    setAnimating(false);
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const delta = e.touches[0].clientY - dragStartY.current;
    if (delta < 0) return; // Only allow dragging down
    dragCurrentY.current = delta;
    setTranslateY(delta);
  }, []);

  const onTouchEnd = useCallback(() => {
    setAnimating(true);
    const threshold = 120; // px
    if (dragCurrentY.current > threshold) {
      setTranslateY(window.innerHeight);
      setTimeout(() => {
        setTranslateY(0);
        setAnimating(false);
        onClose();
      }, 300);
    } else {
      setTranslateY(0);
    }
    dragStartY.current = null;
    dragCurrentY.current = 0;
  }, [onClose]);

  if (!rendered) return null;

  // The sheet slides up from the bottom of the layout viewport. When the
  // keyboard is open we shift the sheet up by `keyboardOffset` pixels so it
  // sits just above the keyboard instead of being partially hidden behind it.
  const sheetBottomOffset = keyboardHeight;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        data-testid="bottom-sheet"
        className={`fixed inset-x-0 z-50 flex flex-col rounded-t-3xl border-t border-slate-700 shadow-2xl
          bg-[#0d1117]
          transition-[transform,bottom] ${animating ? 'duration-300' : 'duration-[0ms]'}
          ease-[cubic-bezier(0.32,0.72,0,1)]`}
        style={{
          bottom: sheetBottomOffset,
          transform: visible
            ? `translateY(${translateY}px)`
            : `translateY(100%)`,
          maxHeight: maxSheetHeight > 0 ? `${maxSheetHeight}px` : '92dvh',
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {/* Drag handle */}
        <div className="flex-none flex justify-center pt-3 pb-1">
          <div
            className="w-10 h-1.5 rounded-full bg-slate-600"
            aria-hidden="true"
          />
        </div>

        {/*
         * Scrollable body — grows to fill available space between the drag
         * handle and the sticky action area. Scrollable so long content
         * remains reachable even when the keyboard reduces the visible area.
         */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 pt-2"
          data-testid="bottom-sheet-body"
        >
          {children}
        </div>

        {/*
         * Sticky action area — always visible above the keyboard.
         * Receives safe-area-inset-bottom padding so the home indicator on
         * iPhone never overlaps the primary button.
         */}
        {actions && (
          <div
            className="flex-none px-4 pt-2 pb-4"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 16px)' }}
            data-testid="bottom-sheet-actions"
          >
            {actions}
          </div>
        )}

        {/* When no separate actions slot is used keep the original bottom padding. */}
        {!actions && (
          <div
            className="flex-none pb-4"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
          />
        )}
      </div>
    </>
  );
}
