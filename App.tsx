import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import SplashScreen from './src/screens/Splash/SplashScreen';
import { initDatabase } from './src/database';

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);

  useEffect(() => {
    // Must fully initialize database BEFORE allowing any screen to render
    initDatabase()
      .then((success) => {
        if (success) {
          console.log('[App Startup] Database initialized successfully.');
        } else {
          console.error('[App Startup] Database initialization failed.');
        }
      })
      .catch((err) => {
        console.error('[App Startup] Unexpected database error:', err);
      })
      .finally(() => {
        // Always unblock the UI so the app doesn't hang forever
        setDbReady(true);
      });
  }, []);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        {dbReady && <AppNavigator />}
        {splashVisible && (
          <SplashScreen
            isReady={dbReady}
            onFinish={() => setSplashVisible(false)}
          />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
});
