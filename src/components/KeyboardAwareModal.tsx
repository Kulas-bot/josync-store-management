import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  ModalProps,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardMetrics } from '../hooks/useKeyboardMetrics';
import { computeKeyboardBottomPadding } from '../utils/keyboardMath';
import { SPACING } from '../theme';

export interface KeyboardAwareModalProps extends ModalProps {
  children: React.ReactNode;
  overlayStyle?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * Centralized keyboard-aware Modal container for dialog forms with TextInputs.
 * - Keeps centered form modals cleanly lifted above the keyboard on iOS and Android
 *   without double-padding when Android resizes the dialog window.
 * - Allows natural scrolling on smaller mobile screens if the modal content is tall.
 * - Uses keyboardShouldPersistTaps="handled" so Save/Cancel buttons respond on first tap.
 */
export default function KeyboardAwareModal({
  children,
  overlayStyle,
  contentContainerStyle,
  animationType = 'fade',
  transparent = true,
  visible,
  ...modalProps
}: KeyboardAwareModalProps) {
  const insets = useSafeAreaInsets();
  const overlayRef = useRef<View | null>(null);
  const { isKeyboardVisible, keyboardScreenY } = useKeyboardMetrics();
  const [androidKeyboardPadding, setAndroidKeyboardPadding] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible || !isKeyboardVisible) {
      setAndroidKeyboardPadding(0);
      return;
    }

    const rafId = requestAnimationFrame(() => {
      const node = overlayRef.current;
      if (!node || typeof node.measureInWindow !== 'function') {
        return;
      }
      node.measureInWindow((_x, y, _w, h) => {
        const overlap = computeKeyboardBottomPadding(y + h, keyboardScreenY, true);
        setAndroidKeyboardPadding((prev) => (Math.abs(prev - overlap) < 2 ? prev : overlap));
      });
    });

    return () => cancelAnimationFrame(rafId);
  }, [visible, isKeyboardVisible, keyboardScreenY]);

  return (
    <Modal
      visible={visible}
      animationType={animationType}
      transparent={transparent}
      statusBarTranslucent={Platform.OS === 'android'}
      {...modalProps}
    >
      <View
        ref={overlayRef}
        collapsable={false}
        style={[styles.overlay, overlayStyle]}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
        >
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              androidKeyboardPadding > 0 && { paddingBottom: SPACING.lg + androidKeyboardPadding },
              contentContainerStyle,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
});
