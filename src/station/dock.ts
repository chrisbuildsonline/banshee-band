/** The phone dock: the bottom bar that holds Listen and Try a sound. */
export interface Dock {
  /**
   * Folds the dock to its Listen row and the Try a sound pill. `'try'` (a Try a sound run showed a ghost) always
   * folds it; `'live'` (a live sound showed a ghost) leaves alone a dock the user opened by hand since the last fold.
   */
  collapse(by: 'try' | 'live'): void;
  /** Opens the dock again, as the pill does. */
  open(): void;
  isOpen(): boolean;
}

/**
 * Makes the station's bottom bar a dock (listening-station Requirement 19.2), folded at first (ghost-first R6.1). `controls` gets `data-dock="open"`
 * or `"collapsed"`, and the CSS hides the Try a sound card while collapsed, on the phone only. `pill` is the
 * secondary "Try a sound" pill between the Listen card and `tryCard`; it shows only while collapsed and opens the
 * dock, moving the focus to the chosen side so a keyboard user lands inside it. When the focus is inside the card
 * as it folds, the focus moves to the pill. No timers and no motion: every change is instant.
 */
export function mountDock(controls: HTMLElement, pill: HTMLButtonElement, tryCard: HTMLElement): Dock {
  let openedByHand = false;
  pill.setAttribute('aria-controls', tryCard.id);

  function set(open: boolean): void {
    controls.dataset.dock = open ? 'open' : 'collapsed';
    pill.setAttribute('aria-expanded', String(open));
  }

  const dock: Dock = {
    collapse(by) {
      if (!dock.isOpen() || (by === 'live' && openedByHand)) return;
      openedByHand = false;
      const hadFocus = tryCard.contains(document.activeElement);
      set(false);
      // Only where the card is really hidden (the phone): on a wide screen it stays, and so does the focus.
      if (hadFocus && !tryCard.checkVisibility()) pill.focus();
    },
    open() {
      set(true);
    },
    isOpen: () => controls.dataset.dock === 'open',
  };

  pill.addEventListener('click', () => {
    openedByHand = true;
    dock.open();
    tryCard.querySelector<HTMLElement>('input:checked, button')?.focus();
  });
  // Starts folded (ghost-first R6.1): on a phone the ghost field and its demo button get the first screen.
  set(false);
  return dock;
}
