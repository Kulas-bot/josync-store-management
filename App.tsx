import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { initDatabase } from './src/database';
import { COLORS } from './src/theme';

export default function App() {
  const [dbReady, setDbReady] = useState(false);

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

  // Wait for SQLite initialization and migrations before mounting screens,
  // using the app's background color to prevent any white flash on startup.
  if (!dbReady) {
    return <View style={styles.initializingContainer} />;
  }

  return (
    <SafeAreaProvider>
      <AppNavigator />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  initializingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
