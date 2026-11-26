import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  GestureResponderEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useKeyboardMetrics } from '../hooks/useKeyboardMetrics';
import {
  computeKeyboardBottomPadding,
  computeTargetScrollY,
} from '../utils/keyboardMath';

export interface KeyboardAwareScrollViewProps extends ScrollViewProps {
  /** Breathing room between the focused input and the top of the keyboard (default: 28) */
  extraScrollSpace?: number;
  /** Set to false to disable automatic scrolling to focused inputs */
  enableAutoScroll?: boolean;
}

export interface KeyboardAwareScrollViewRef {
  scrollTo: ScrollView['scrollTo'];
  scrollToEnd: ScrollView['scrollToEnd'];
  scrollToFocusedInput: () => void;
}

/**
 * Centralized keyboard-aware ScrollView for JoSync screens.
 * - Dynamically adds bottom scroll space only when the ScrollView extends behind the keyboard
 *   (preventing duplicate blank space on Android adjustResize while guaranteeing scrollability
 *   on iOS and non-resizing Android layouts).
 * - Automatically brings the active TextInput into view above the keyboard on initial focus,
 *   field switching, keyboard-type changes, and multiline growth — without moving the screen
 *   if the field is already clearly visible.
 * - Never remounts children, preserving all form state and user selections.
 */
const KeyboardAwareScrollView = forwardRef<
  KeyboardAwareScrollViewRef,
  KeyboardAwareScrollViewProps
>(
  (
    {
      children,
      style,
      contentContainerStyle,
      extraScrollSpace = 28,
      enableAutoScroll = true,
      keyboardShouldPersistTaps = 'handled',
      showsVerticalScrollIndicator = false,
      onScroll,
      onContentSizeChange,
      onTouchEndCapture,
      ...rest
    },
    forwardedRef
  ) => {
    const containerRef = useRef<View | null>(null);
    const scrollViewRef = useRef<ScrollView | null>(null);
    const scrollOffsetYRef = useRef(0);
    const lastFocusedInputRef = useRef<any>(null);
    const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const { isKeyboardVisible, keyboardHeight, keyboardScreenY } = useKeyboardMetrics();
    const [dynamicKeyboardPadding, setDynamicKeyboardPadding] = useState(0);

    const clearPendingTimer = useCallback(() => {
      if (pendingTimerRef.current !== null) {
        clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
    }, []);

    const scrollToFocusedInput = useCallback(
      (overrideKeyboardScreenY?: number) => {
        if (!enableAutoScroll) {
          return;
        }

        const focusedInput: any = TextInput.State?.currentlyFocusedInput?.();
        if (!focusedInput || typeof focusedInput.measureInWindow !== 'function') {
          return;
        }

        const containerNode = containerRef.current;
        if (!containerNode || typeof containerNode.measureInWindow !== 'function') {
          return;
        }

        lastFocusedInputRef.current = focusedInput;

        containerNode.measureInWindow((_cx, viewportTop, _cw, viewportHeight) => {
          const viewportBottom = viewportTop + viewportHeight;
          const windowHeight = Dimensions.get('window').height;
          const effectiveKeyboardY =
            overrideKeyboardScreenY && overrideKeyboardScreenY > 0
              ? overrideKeyboardScreenY
              : keyboardScreenY > 0
              ? keyboardScreenY
              : keyboardHeight > 0
              ? Math.max(0, windowHeight - keyboardHeight)
              : viewportBottom;

          focusedInput.measureInWindow((_ix: number, inputTop: number, _iw: number, inputHeight: number) => {
            if (typeof inputTop !== 'number' || typeof inputHeight !== 'number' || inputHeight <= 0) {
              return;
            }

            const targetY = computeTargetScrollY({
              inputTop,
              inputBottom: inputTop + inputHeight,
              viewportTop,
              viewportBottom,
              keyboardScreenY: effectiveKeyboardY,
              currentScrollY: scrollOffsetYRef.current,
              extraBottomSpacing: extraScrollSpace,
            });

            if (targetY !== null && Math.abs(targetY - scrollOffsetYRef.current) > 2) {
              scrollViewRef.current?.scrollTo({
                y: targetY,
                animated: true,
              });
            }
          });
        });
      },
      [enableAutoScroll, extraScrollSpace, keyboardHeight, keyboardScreenY]
    );

    const scheduleScrollToFocusedInput = useCallback(
      (delayMs: number = 80, overrideKeyboardScreenY?: number) => {
        clearPendingTimer();
        pendingTimerRef.current = setTimeout(() => {
          pendingTimerRef.current = null;
          scrollToFocusedInput(overrideKeyboardScreenY);
        }, delayMs);
      },
      [clearPendingTimer, scrollToFocusedInput]
    );

    useImperativeHandle(
      forwardedRef,
      () => ({
        scrollTo: (...args) => scrollViewRef.current?.scrollTo(...args),
        scrollToEnd: (...args) => scrollViewRef.current?.scrollToEnd(...args),
        scrollToFocusedInput: () => scheduleScrollToFocusedInput(60),
      }),
      [scheduleScrollToFocusedInput]
    );

    // Measure ScrollView viewport overlap with keyboard & auto-scroll active input
    useEffect(() => {
      if (!isKeyboardVisible) {
        clearPendingTimer();
        lastFocusedInputRef.current = null;
        setDynamicKeyboardPadding(0);
        return;
      }

      const measureAndAdjust = () => {
        const containerNode = containerRef.current;
        if (!containerNode || typeof containerNode.measureInWindow !== 'function') {
          scheduleScrollToFocusedInput(90, keyboardScreenY);
          return;
        }

        containerNode.measureInWindow((_x, y, _w, h) => {
          const scrollViewBottom = y + h;
          const neededPadding = computeKeyboardBottomPadding(
            scrollViewBottom,
            keyboardScreenY,
            true
          );

          // Add a small breathing margin when padding is applied so the lowest field
          // can scroll comfortably above the keyboard without excessive blank space.
          const finalPadding = neededPadding > 0 ? neededPadding + extraScrollSpace : 0;
          setDynamicKeyboardPadding((prev) =>
            Math.abs(prev - finalPadding) < 2 ? prev : finalPadding
          );

          // Wait briefly for content padding layout before scrolling to the focused field
          scheduleScrollToFocusedInput(90, keyboardScreenY);
        });
      };

      // Defer one tick so Android adjustResize window layout settles before measuring
      const rafId = requestAnimationFrame(measureAndAdjust);
      return () => {
        cancelAnimationFrame(rafId);
      };
    }, [
      isKeyboardVisible,
      keyboardHeight,
      keyboardScreenY,
      extraScrollSpace,
      clearPendingTimer,
      scheduleScrollToFocusedInput,
    ]);

    useEffect(() => {
      return () => {
        clearPendingTimer();
      };
    }, [clearPendingTimer]);

    const handleScroll = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrollOffsetYRef.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      },
      [onScroll]
    );

    // Detects tapping a different TextInput while the keyboard is already open
    const handleTouchEndCapture = useCallback(
      (event: GestureResponderEvent) => {
        onTouchEndCapture?.(event);
        if (isKeyboardVisible && enableAutoScroll) {
          scheduleScrollToFocusedInput(110);
        }
      },
      [onTouchEndCapture, isKeyboardVisible, enableAutoScroll, scheduleScrollToFocusedInput]
    );

    // Keeps multiline inputs visible as their height grows while typing
    const handleContentSizeChange = useCallback(
      (contentWidth: number, contentHeight: number) => {
        onContentSizeChange?.(contentWidth, contentHeight);
        if (isKeyboardVisible && enableAutoScroll) {
          const focusedInput = TextInput.State?.currentlyFocusedInput?.();
          if (focusedInput) {
            scheduleScrollToFocusedInput(60);
          }
        }
      },
      [onContentSizeChange, isKeyboardVisible, enableAutoScroll, scheduleScrollToFocusedInput]
    );

    const mergedContentContainerStyle = useMemo(() => {
      if (dynamicKeyboardPadding <= 0) {
        return contentContainerStyle;
      }
      const flattened = StyleSheet.flatten(contentContainerStyle) || {};
      const existingPaddingBottom =
        typeof flattened.paddingBottom === 'number' ? flattened.paddingBottom : 0;

      return [
        contentContainerStyle,
        { paddingBottom: existingPaddingBottom + dynamicKeyboardPadding },
      ];
    }, [contentContainerStyle, dynamicKeyboardPadding]);

    return (
      <View
        ref={containerRef}
        style={styles.container}
        collapsable={false}
        onTouchEndCapture={handleTouchEndCapture}
      >
        <ScrollView
          ref={scrollViewRef}
          style={[styles.scrollView, style]}
          contentContainerStyle={mergedContentContainerStyle}
          showsVerticalScrollIndicator={showsVerticalScrollIndicator}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          scrollEventThrottle={16}
          onScroll={handleScroll}
          onContentSizeChange={handleContentSizeChange}
          {...rest}
        >
          {children}
        </ScrollView>
      </View>
    );
  }
);

KeyboardAwareScrollView.displayName = 'KeyboardAwareScrollView';

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
});

export default KeyboardAwareScrollView;
