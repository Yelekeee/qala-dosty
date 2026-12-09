// Hook to get the current auth state and user profile.
import { useEffect, useState } from 'react';
import { supabase } from '../Lib/supabase';

export type UserProfile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: 'user' | 'moderator' | 'admin' | 'business';
  language: string;
};

export function useAuth() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      const { data: session } = await supabase.auth.getSession();
      const authUser = session.session?.user;

      if (!authUser) {
        if (mounted) { setUser(null); setLoading(false); }
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, role, language')
        .eq('id', authUser.id)
        .maybeSingle();

      if (mounted) {
        setUser({
          id: authUser.id,
          email: authUser.email ?? null,
          full_name: profile?.full_name ?? null,
          role: (profile?.role ?? 'user') as UserProfile['role'],
          language: profile?.language ?? 'kk',
        });
        setLoading(false);
      }
    }

    loadUser();

    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      loadUser();
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return { user, loading, isLoggedIn: user !== null };
}
