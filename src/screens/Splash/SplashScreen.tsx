import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  Animated,
  Image,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { COLORS } from '../../theme';

const MIN_SPLASH_DURATION_MS = 2000;
const FADE_IN_DURATION_MS = 350;
const FADE_OUT_DURATION_MS = 300;

interface SplashScreenProps {
  /** Signals that SQLite and app initialization have completed */
  isReady: boolean;
  /** Called once the smooth fade-out transition completes */
  onFinish: () => void;
}

export default function SplashScreen({ isReady, onFinish }: SplashScreenProps) {
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const [minDurationElapsed, setMinDurationElapsed] = useState(false);
  const exitStartedRef = useRef(false);

  // Run brief fade-in and minimum 2-second display timer concurrently with app/DB initialization
  useEffect(() => {
    Animated.timing(contentOpacity, {
      toValue: 1,
      duration: FADE_IN_DURATION_MS,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      setMinDurationElapsed(true);
    }, MIN_SPLASH_DURATION_MS);

    return () => clearTimeout(timer);
  }, [contentOpacity]);

  // Smoothly fade out (300ms) once BOTH initialization and the 2-second minimum duration finish
  useEffect(() => {
    if (!isReady || !minDurationElapsed || exitStartedRef.current) {
      return;
    }
    exitStartedRef.current = true;

    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: FADE_OUT_DURATION_MS,
      useNativeDriver: true,
    }).start(() => {
      onFinish();
    });
  }, [isReady, minDurationElapsed, overlayOpacity, onFinish]);

  return (
    <Animated.View style={[styles.container, { opacity: overlayOpacity }]}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" />

      <Animated.View style={[styles.brandingGroup, { opacity: contentOpacity }]}>
        <Image
          source={require('../../../assets/icon.png')}
          style={styles.logoImage}
          resizeMode="contain"
          accessibilityLabel="JoSync logo"
        />
        <Text style={styles.wordmark}>JoSync</Text>
        <Text style={styles.tagline}>Your store, simplified.</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  brandingGroup: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoImage: {
    width: 104,
    height: 104,
  },
  wordmark: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.primary,
    letterSpacing: 0.5,
    marginTop: 12,
  },
  tagline: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 6,
  },
});
