import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, KeyboardEvent, Platform } from 'react-native';

export interface KeyboardMetrics {
  isKeyboardVisible: boolean;
  keyboardHeight: number;
  keyboardScreenY: number;
}

const INITIAL_METRICS: KeyboardMetrics = {
  isKeyboardVisible: false,
  keyboardHeight: 0,
  keyboardScreenY: 0,
};

/**
 * Tracks soft-keyboard visibility, height, and top screenY across Android and iOS
 * using native React Native Keyboard events (Expo Go compatible, zero dependencies).
 */
export function useKeyboardMetrics(): KeyboardMetrics {
  const [metrics, setMetrics] = useState<KeyboardMetrics>(INITIAL_METRICS);

  useEffect(() => {
    const handleShow = (event: KeyboardEvent) => {
      const windowHeight = Dimensions.get('window').height;
      const height = Math.max(0, event.endCoordinates?.height ?? 0);
      const rawScreenY = event.endCoordinates?.screenY;
      const screenY =
        typeof rawScreenY === 'number' && rawScreenY > 0
          ? rawScreenY
          : Math.max(0, windowHeight - height);

      if (height <= 0) {
        setMetrics(INITIAL_METRICS);
        return;
      }

      setMetrics((prev) => {
        if (
          prev.isKeyboardVisible &&
          Math.abs(prev.keyboardHeight - height) < 2 &&
          Math.abs(prev.keyboardScreenY - screenY) < 2
        ) {
          return prev;
        }
        return {
          isKeyboardVisible: true,
          keyboardHeight: height,
          keyboardScreenY: screenY,
        };
      });
    };

    const handleHide = () => {
      setMetrics((prev) => (prev.isKeyboardVisible ? INITIAL_METRICS : prev));
    };

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, handleShow);
    const hideSub = Keyboard.addListener(hideEvent, handleHide);
    const frameSub =
      Platform.OS === 'ios'
        ? Keyboard.addListener('keyboardWillChangeFrame', (event) => {
            const windowHeight = Dimensions.get('window').height;
            if ((event.endCoordinates?.screenY ?? windowHeight) >= windowHeight - 2) {
              handleHide();
            } else {
              handleShow(event);
            }
          })
        : null;

    return () => {
      showSub.remove();
      hideSub.remove();
      frameSub?.remove();
    };
  }, []);

  return metrics;
}
