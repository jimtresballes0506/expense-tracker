import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { LockProvider } from '../lock';
import { ReminderProvider } from '../reminders';
import { StoreProvider, useStore } from '../store';
import { darkColors, lightColors, ThemeContext, useColors } from '../theme';

SplashScreen.preventAutoHideAsync();

function ThemedRoot({ children }: { children: ReactNode }) {
  const { theme } = useStore();
  const system = useColorScheme();
  const dark = theme === 'dark' || (theme === 'system' && system === 'dark');
  return (
    <ThemeContext.Provider value={dark ? darkColors : lightColors}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

function AppStack() {
  const c = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="add" options={{ presentation: 'modal' }} />
      <Stack.Screen name="budget" options={{ presentation: 'modal' }} />
      <Stack.Screen name="account" options={{ presentation: 'modal' }} />
      <Stack.Screen name="recurring" />
      <Stack.Screen name="account-detail" />
      <Stack.Screen name="adjust-balance" options={{ presentation: 'modal' }} />
      <Stack.Screen name="recurring-edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="categories" />
      <Stack.Screen name="search" />
      <Stack.Screen name="goal-detail" />
      <Stack.Screen name="report" />
      <Stack.Screen name="goal-edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="goal-deposit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="category-edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <StoreProvider>
      <ThemedRoot>
        <LockProvider>
          <ReminderProvider>
            <AppStack />
          </ReminderProvider>
        </LockProvider>
      </ThemedRoot>
    </StoreProvider>
  );
}
