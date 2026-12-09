import { DarkTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { router } from 'expo-router';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { LanguageProvider } from '@/context/LanguageContext';
import { supabase } from '@/Lib/supabase';

SplashScreen.preventAutoHideAsync();

// Paths that don't require authentication
const PUBLIC_PATHS = ['/auth', '/register'];

export default function RootLayout() {
  useEffect(() => {
    // On first load: redirect to /auth if no active session
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace('/auth' as any);
      }
    });

    // On sign-out: redirect to /auth
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        router.replace('/auth' as any);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  return (
    <LanguageProvider>
      <ThemeProvider value={DarkTheme}>
        <AnimatedSplashOverlay />
        <AppTabs />
      </ThemeProvider>
    </LanguageProvider>
  );
}
