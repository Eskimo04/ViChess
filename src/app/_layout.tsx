import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo } from 'react';
import { Appearance, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { usePageStackOptions } from '@/components/navigation/stackOptions';
import { ActionSheetHost } from '@/components/ui/ActionSheet';
import { TextPromptHost } from '@/components/ui/TextPrompt';
import { ToastHost } from '@/components/ui/Toast';
import { engine } from '@/lib/engine/engine';
import { preloadSounds } from '@/lib/feedback';
import { queryClient } from '@/lib/queryClient';
import { useSettings } from '@/state/settings';
import { AppThemeContext, useComputedTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();
// Completes a sign-in popup on the web; does nothing in the apps.
WebBrowser.maybeCompleteAuthSession();

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const theme = useComputedTheme();
  const appearance = useSettings((s) => s.appearance);
  const threads = useSettings((s) => s.threads);
  const hash = useSettings((s) => s.hash);
  const { colors, dark } = theme;

  // Native views (menus, alerts, keyboards) follow the app's appearance.
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(appearance === 'system' ? 'auto' : appearance);
  }, [appearance]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
  }, [colors.background]);

  useEffect(() => {
    engine.configure({ threads, hash });
  }, [threads, hash]);

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
    preloadSounds();
  }, []);

  const navigationTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.separator,
        notification: colors.danger,
      },
    };
  }, [dark, colors]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <AppThemeContext value={theme}>
          <ThemeProvider value={navigationTheme}>
            <StatusBar style={dark ? 'light' : 'dark'} />
            <RootStack />
            <ToastHost />
            <ActionSheetHost />
            <TextPromptHost />
          </ThemeProvider>
        </AppThemeContext>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function RootStack() {
  const pageOptions = usePageStackOptions();
  const ios = Platform.OS === 'ios';
  return (
    <Stack screenOptions={pageOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="link-account"
        options={{
          headerShown: false,
          presentation: ios ? 'formSheet' : 'modal',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          sheetCornerRadius: 22,
        }}
      />
      <Stack.Screen name="analysis" options={{ title: 'Game review' }} />
      <Stack.Screen name="bot-game" options={{ title: 'Play the computer' }} />
      <Stack.Screen name="import" options={{ title: 'Analyze a game', presentation: 'modal' }} />
      <Stack.Screen name="drill" options={{ title: 'Drill' }} />
      <Stack.Screen name="explorer" options={{ title: 'Opening explorer' }} />
      <Stack.Screen name="repertoire/[id]" options={{ title: 'Repertoire' }} />
      <Stack.Screen name="engine-check/[id]" options={{ title: 'Engine check' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
