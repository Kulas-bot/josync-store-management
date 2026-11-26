/**
 * Pure layout calculations for keyboard-aware scrolling and modal avoidance.
 * Kept framework-agnostic so edge cases can be verified deterministically.
 */

export interface KeyboardScrollParams {
  /** Top Y coordinate of the focused input in window coordinates */
  inputTop: number;
  /** Bottom Y coordinate of the focused input in window coordinates */
  inputBottom: number;
  /** Top Y coordinate of the ScrollView viewport in window coordinates */
  viewportTop: number;
  /** Bottom Y coordinate of the ScrollView viewport in window coordinates */
  viewportBottom: number;
  /** Top Y coordinate of the soft keyboard in window coordinates */
  keyboardScreenY: number;
  /** Current vertical scroll offset of the ScrollView */
  currentScrollY: number;
  /** Desired breathing space between focused input bottom and keyboard top */
  extraBottomSpacing?: number;
  /** Desired breathing space between focused input top and viewport top */
  extraTopSpacing?: number;
}

/**
 * Computes extra bottom padding needed inside a ScrollView so bottom-most inputs
 * can scroll above the keyboard without double-padding when Android adjustResize
 * has already shrunk the ScrollView viewport above the keyboard.
 */
export function computeKeyboardBottomPadding(
  scrollViewBottom: number,
  keyboardScreenY: number,
  isKeyboardVisible: boolean
): number {
  if (!isKeyboardVisible || keyboardScreenY <= 0) {
    return 0;
  }
  const overlap = scrollViewBottom - keyboardScreenY;
  if (overlap <= 4) {
    return 0;
  }
  return Math.ceil(overlap);
}

/**
 * Computes the target vertical scroll offset needed to bring a focused input
 * cleanly into view above the keyboard. Returns null if the input is already
 * comfortably visible so unnecessary screen movement is avoided.
 */
export function computeTargetScrollY(params: KeyboardScrollParams): number | null {
  const {
    inputTop,
    inputBottom,
    viewportTop,
    viewportBottom,
    keyboardScreenY,
    currentScrollY,
    extraBottomSpacing = 28,
    extraTopSpacing = 16,
  } = params;

  const effectiveKeyboardY = keyboardScreenY > 0 ? keyboardScreenY : viewportBottom;
  const visibleBottom = Math.min(viewportBottom, effectiveKeyboardY);
  const visibleTop = viewportTop;
  const visibleHeight = Math.max(0, visibleBottom - visibleTop);

  const desiredMaxBottom = visibleBottom - extraBottomSpacing;
  const desiredMinTop = visibleTop + extraTopSpacing;

  // Case 1: Input is covered by (or too close to) the keyboard / viewport bottom
  if (inputBottom > desiredMaxBottom) {
    const rawDelta = inputBottom - desiredMaxBottom;
    const inputHeight = Math.max(0, inputBottom - inputTop);
    const fitsInVisibleArea = inputHeight <= visibleHeight - extraTopSpacing - extraBottomSpacing;

    if (fitsInVisibleArea) {
      return Math.max(0, Math.round(currentScrollY + rawDelta));
    }

    // For unusually tall multiline inputs on very small screens, scroll down as far
    // as possible without pushing the top of the field above the visible viewport.
    const maxDeltaWithoutClippingTop = Math.max(0, inputTop - desiredMinTop);
    const clampedDelta = Math.min(rawDelta, maxDeltaWithoutClippingTop);
    if (clampedDelta <= 2) {
      return null;
    }
    return Math.max(0, Math.round(currentScrollY + clampedDelta));
  }

  // Case 2: Input is scrolled above the visible top edge of the ScrollView
  if (inputTop < desiredMinTop) {
    const deltaUp = desiredMinTop - inputTop;
    return Math.max(0, Math.round(currentScrollY - deltaUp));
  }

  // Already clearly visible — do not move the screen unnecessarily
  return null;
}
