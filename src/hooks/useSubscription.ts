// Hook to check the user's active subscription.
import { useEffect, useState } from 'react';
import { supabase } from '../Lib/supabase';

export type SubscriptionInfo = {
  hasActiveSubscription: boolean;
  planCode: string | null;
  activeUntil: string | null;
  loading: boolean;
};

export function useSubscription(): SubscriptionInfo {
  const [info, setInfo] = useState<SubscriptionInfo>({
    hasActiveSubscription: false,
    planCode: null,
    activeUntil: null,
    loading: true,
  });

  useEffect(() => {
    let mounted = true;

    async function load() {
      const { data: session } = await supabase.auth.getSession();
      const user = session.session?.user;

      if (!user) {
        if (mounted) setInfo({ hasActiveSubscription: false, planCode: null, activeUntil: null, loading: false });
        return;
      }

      // Also check profile role (admin/business always have access)
      const [{ data: profile }, { data: sub }] = await Promise.all([
        supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
        supabase
          .from('subscriptions')
          .select('active_until, plans(code)')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .gte('active_until', new Date().toISOString())
          .order('active_until', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const roleHasAccess = profile?.role === 'admin' || profile?.role === 'business';
      const subRow = sub as any;

      if (mounted) {
        setInfo({
          hasActiveSubscription: roleHasAccess || sub !== null,
          planCode: subRow?.plans?.code ?? (roleHasAccess ? profile?.role ?? null : null),
          activeUntil: subRow?.active_until ?? null,
          loading: false,
        });
      }
    }

    load();

    const { data: listener } = supabase.auth.onAuthStateChange(() => load());
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return info;
}
