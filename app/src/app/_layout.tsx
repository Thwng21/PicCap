import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import '@/lib/web-shims';
import { AppIntro } from '@/components/app-intro';
import { ThemeBackdrop } from '@/components/theme-backdrop';
import { Colors, subscribeTheme, themeVersion } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { rememberInviteFromUrl } from '@/lib/pending-invite';

SplashScreen.preventAutoHideAsync();
// Read the address before sign-in sends a signed-out visitor to the welcome screen.
rememberInviteFromUrl();

function RootStack() {
  const { ready, user } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.screen } }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

/**
 * The opening animation, over the first screen once sign-in state is known. Outside the
 * screens (which a theme change draws again), so it plays once per start of the app.
 */
function Intro() {
  const { ready } = useAuth();
  const [done, setDone] = useState(false);
  const finish = useCallback(() => setDone(true), []);
  if (!ready || done) return null;
  return <AppIntro onDone={finish} />;
}

/** Navigation's colours (every screen's card) and the root's, for this theme version. */
function colorsFor(_version: number) {
  return {
    theme: {
      ...DarkTheme,
      colors: { ...DarkTheme.colors, background: Colors.screen, primary: Colors.accent },
    },
    rootStyle: { flex: 1, backgroundColor: Colors.background },
  };
}

export default function RootLayout() {
  // A new theme draws every screen again with its colours (no restart): the screens
  // are keyed by it, while sign-in state and where you are in the app stay.
  const version = useSyncExternalStore(subscribeTheme, themeVersion, themeVersion);
  // Made from `version`, not just read from Colors: the React Compiler keeps anything
  // built only from module values, so it would keep the old theme's colours here.
  const { theme, rootStyle } = colorsFor(version);
  return (
    <GestureHandlerRootView style={rootStyle}>
      {/* The theme's background and pattern, behind every screen. */}
      <ThemeBackdrop key={`backdrop-${version}`} />
      <ThemeProvider value={theme}>
        <AuthProvider>
          <StatusBar style="light" />
          <RootStack key={`screens-${version}`} />
          <Intro />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
