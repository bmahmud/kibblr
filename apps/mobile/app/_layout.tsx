import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { useFonts } from 'expo-font';
import type { FontFamilyDefinition } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastProvider } from '@/components/toast';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { configureNotifications } from '@/features/notifications/low-stock';
import { useTheme, useThemePreferences } from '@/theme';

// Keep the splash up until the persisted session has been restored, so a
// signed-in user never sees the sign-in screen flash on launch.
void SplashScreen.preventAutoHideAsync();

// Low-stock reminders also show while the app is open.
configureNotifications();

/**
 * Nunito, every weight under one family name so `fontWeight` picks the face
 * (SDK 58). Each weight is imported on its own so the unused cuts stay out of the bundle.
 */
const FONTS: FontFamilyDefinition[] = [
  {
    fontFamily: 'Nunito',
    fontDefinitions: [
      { path: Nunito_400Regular, weight: 400, style: 'normal' },
      { path: Nunito_600SemiBold, weight: 600, style: 'normal' },
      { path: Nunito_700Bold, weight: 700, style: 'normal' },
      { path: Nunito_800ExtraBold, weight: 800, style: 'normal' },
    ],
  },
];

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  const appearance = useThemePreferences((state) => state.appearance);
  // If the font fails to load, carry on with the system font rather than hang on the splash.
  const [fontsLoaded, fontError] = useFonts(FONTS);
  const fontsReady = fontsLoaded || fontError !== null;

  // Light or Dark from Settings overrides the phone's setting for the whole
  // app, native tab bar, alerts and pickers included; System follows the phone.
  useEffect(() => {
    Appearance.setColorScheme(appearance === 'system' ? 'auto' : appearance);
  }, [appearance]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <ThemeProvider value={navTheme}>
          <ToastProvider>
            <RootStack fontsReady={fontsReady} />
          </ToastProvider>
          <StatusBar style="auto" />
        </ThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

function RootStack({ fontsReady }: { fontsReady: boolean }) {
  const { state } = useAuth();
  const signedIn = state.status === 'signedIn';
  const ready = state.status !== 'loading' && fontsReady;

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  // The sign-in screen also covers 'loading' after a tap and 'error', so it
  // stays mounted (keeping its spinner or retry) until the household is ready.
  // Back buttons show only the chevron: the tab group's route name, "(tabs)", is not a title.
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="product/[id]/index" options={{ title: 'Product' }} />
        <Stack.Screen name="product/[id]/edit" options={{ title: 'Edit product', presentation: 'modal' }} />
        <Stack.Screen name="product/new" options={{ title: 'New product', presentation: 'modal' }} />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="archived" options={{ title: 'Archived products' }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete account', presentation: 'modal' }} />
        <Stack.Screen name="pet/new" options={{ title: 'New pet', presentation: 'modal' }} />
        <Stack.Screen name="pet/[id]/index" options={{ title: 'Pet' }} />
        <Stack.Screen name="pet/[id]/edit" options={{ title: 'Edit pet', presentation: 'modal' }} />
        <Stack.Screen
          name="rate/[productId]"
          options={{
            presentation: 'formSheet',
            headerShown: false,
            sheetAllowedDetents: [0.75, 1],
            sheetGrabberVisible: true,
          }}
        />
        <Stack.Screen
          name="feed/[petId]"
          options={{
            presentation: 'formSheet',
            headerShown: false,
            sheetAllowedDetents: [0.75, 1],
            sheetGrabberVisible: true,
          }}
        />
        <Stack.Screen name="plan" options={{ title: 'Meal plan' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)/sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
