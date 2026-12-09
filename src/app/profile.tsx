import { useLanguage, type Language } from '@/context/LanguageContext';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../Lib/supabase';

const BG      = '#F7F8F3';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';
const ACCENT  = '#C5F135'
const GREEN   = '#1B4332';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const DIM     = '#9CA3AF';

type Profile = {
  id: string;
  full_name: string | null;
  role: string;
  email: string | null;
  language: string;
};

export default function ProfileScreen() {
  const { language, setLanguage } = useLanguage();
  const kk = language === 'kk';

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) { setProfile(null); setLoading(false); return; }

      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, role, language')
        .eq('id', user.id)
        .maybeSingle();

      setProfile({
        id: user.id,
        full_name: data?.full_name ?? null,
        role: data?.role ?? 'user',
        email: user.email ?? null,
        language: data?.language ?? 'kk',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    const { data: listener } = supabase.auth.onAuthStateChange(() => loadProfile());
    return () => listener.subscription.unsubscribe();
  }, [loadProfile]);

  async function handleLanguageChange(lang: Language) {
    await setLanguage(lang);
    if (profile) {
      await supabase.from('profiles').update({ language: lang }).eq('id', profile.id);
    }
  }

  async function signOut() {
    const confirmed = Platform.OS === 'web'
      ? window.confirm(kk ? 'Аккаунттан шығасың ба?' : 'Выйти из аккаунта?')
      : true; // native uses Alert below

    if (Platform.OS !== 'web') {
      const { Alert } = require('react-native');
      Alert.alert(
        kk ? 'Шығу' : 'Выход',
        kk ? 'Аккаунттан шығасың ба?' : 'Выйти из аккаунта?',
        [
          { text: kk ? 'Болдырмау' : 'Отмена', style: 'cancel' },
          {
            text: kk ? 'Шығу' : 'Выйти',
            style: 'destructive',
            onPress: async () => {
              await supabase.auth.signOut();
              setProfile(null);
            },
          },
        ]
      );
      return;
    }

    if (confirmed) {
      await supabase.auth.signOut();
      setProfile(null);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={ACCENT} />
      </SafeAreaView>
    );
  }

  /* ── Guest state ── */
  if (!profile) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.guestTop}>
            <View style={styles.logoDot} />
            <Text style={styles.brand}>Qala Dosty</Text>
          </View>

          <Text style={styles.guestHeading}>
            {kk ? 'Аккаунтыңа\nкір' : 'Войди в\nаккаунт'}
          </Text>
          <Text style={styles.guestSub}>
            {kk
              ? 'Орын қосу, AI сканерлеу және маршруттар үшін аккаунт қажет.'
              : 'Для добавления мест, AI-сканирования и маршрутов нужен аккаунт.'}
          </Text>

          <Pressable style={styles.ctaBtn} onPress={() => router.push('/auth' as any)}>
            <Text style={styles.ctaBtnText}>
              {kk ? 'Кіру / Тіркелу' : 'Войти / Зарегистрироваться'}
            </Text>
          </Pressable>

          <Pressable style={styles.plansBtn} onPress={() => router.push('/pricing' as any)}>
            <Text style={styles.plansBtnText}>
              {kk ? 'Жазылым жоспарларын қарау →' : 'Посмотреть тарифы →'}
            </Text>
          </Pressable>

          <View style={styles.langSection}>
            <Text style={styles.sectionLabel}>{kk ? 'Тіл' : 'Язык'}</Text>
            <View style={styles.langRow}>
              {(['kk', 'ru'] as Language[]).map((lang) => (
                <Pressable
                  key={lang}
                  style={[styles.langBtn, language === lang && styles.langBtnActive]}
                  onPress={() => handleLanguageChange(lang)}
                >
                  <Text style={[styles.langBtnText, language === lang && styles.langBtnTextActive]}>
                    {lang === 'kk' ? '🇰🇿 Қазақша' : '🇷🇺 Русский'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const isMod      = profile.role === 'moderator' || profile.role === 'admin';
  const isAdmin    = profile.role === 'admin';
  const isBusiness = profile.role === 'business' || profile.role === 'admin';

  const roleLabel = ({
    user:      kk ? 'Пайдаланушы' : 'Пользователь',
    moderator: kk ? 'Модератор'   : 'Модератор',
    admin:     kk ? 'Администратор' : 'Администратор',
    business:  kk ? 'Бизнес'      : 'Бизнес',
  } as Record<string, string>)[profile.role] ?? profile.role;

  const initials = (profile.full_name ?? profile.email ?? 'U')[0].toUpperCase();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Avatar block */}
        <View style={styles.avatarBlock}>
          <View style={styles.avatarRing}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
          </View>
          <Text style={styles.name}>
            {profile.full_name ?? (kk ? 'Аты-жөні жоқ' : 'Имя не указано')}
          </Text>
          <Text style={styles.emailText}>{profile.email}</Text>
          <View style={styles.rolePill}>
            <View style={styles.roleDot} />
            <Text style={styles.roleText}>{roleLabel}</Text>
          </View>
        </View>

        {/* Language */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{kk ? 'Тіл' : 'Язык'}</Text>
          <View style={styles.langRow}>
            {(['kk', 'ru'] as Language[]).map((lang) => (
              <Pressable
                key={lang}
                style={[styles.langBtn, language === lang && styles.langBtnActive]}
                onPress={() => handleLanguageChange(lang)}
              >
                <Text style={[styles.langBtnText, language === lang && styles.langBtnTextActive]}>
                  {lang === 'kk' ? '🇰🇿 Қазақша' : '🇷🇺 Русский'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Menu */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{kk ? 'Мүмкіндіктер' : 'Возможности'}</Text>
          <View style={styles.menuCard}>
            <MenuRow label={kk ? 'Маршрут' : 'Маршрут'} tag="→" onPress={() => router.navigate('/route' as any)} last={!isBusiness && !isMod && !isAdmin} />
            {isBusiness && (
              <MenuRow label={kk ? 'AI Есептер' : 'AI Отчёты'} tag="→" onPress={() => router.navigate('/reports' as any)} last={!isMod && !isAdmin} />
            )}
            <MenuRow label={kk ? 'Жазылымдар' : 'Подписки'} tag="→" onPress={() => router.navigate('/pricing' as any)} last={!isMod && !isAdmin} />
            {isMod && (
              <MenuRow label={kk ? 'Модерация' : 'Модерация'} tag="→" accent onPress={() => router.navigate('/moderation' as any)} last={!isAdmin} />
            )}
            {isAdmin && (
              <MenuRow label={kk ? 'Төлемдер' : 'Платежи'} tag="→" accent onPress={() => router.navigate('/payments' as any)} last />
            )}
          </View>
        </View>

        <Pressable style={styles.signOutBtn} onPress={signOut}>
          <Text style={styles.signOutText}>{kk ? 'Аккаунттан шығу' : 'Выйти из аккаунта'}</Text>
        </Pressable>

        <Text style={styles.footer}>Qala Dosty · v1.0 · Алматы</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuRow({
  label, tag, onPress, accent = false, last = false,
}: {
  label: string;
  tag: string;
  onPress: () => void;
  accent?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.menuRow,
        last && styles.menuRowLast,
        pressed && { opacity: 0.65 },
      ]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={[styles.menuLabel, accent && { color: ACCENT }]}>{label}</Text>
      <Text style={[styles.menuTag, accent && { color: ACCENT }]}>{tag}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: BG },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },
  content: { padding: 22, paddingBottom: 44, maxWidth: 480, alignSelf: 'center', width: '100%' as any },

  /* Guest */
  guestTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 48 },
  logoDot:  { width: 8, height: 8, borderRadius: 4, backgroundColor: GREEN },
  brand:    { color: TEXT, fontSize: 15, fontWeight: '700' },
  guestHeading: {
    color: TEXT, fontSize: 40, fontWeight: '800',
    lineHeight: 46, letterSpacing: -1, marginBottom: 12,
  },
  guestSub: { color: MUTED, fontSize: 14, lineHeight: 21, marginBottom: 28 },
  ctaBtn: {
    backgroundColor: GREEN, borderRadius: 100,
    paddingVertical: 15, alignItems: 'center', marginBottom: 32,
  },
  ctaBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  plansBtn: {
    borderWidth: 1.5, borderColor: GREEN,
    borderRadius: 100, paddingVertical: 13, alignItems: 'center', marginBottom: 24,
  },
  plansBtnText: { color: GREEN, fontSize: 14, fontWeight: '700' },

  /* Avatar */
  avatarBlock: { alignItems: 'center', marginBottom: 36, paddingTop: 8 },
  avatarRing: {
    width: 84, height: 84, borderRadius: 42,
    borderWidth: 1, borderColor: BORDER,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 14,
  },
  avatar: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#E8F5E9',
    borderWidth: 1, borderColor: GREEN,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { color: GREEN, fontSize: 28, fontWeight: '800' },
  name: { color: TEXT, fontSize: 20, fontWeight: '700', letterSpacing: -0.4, marginBottom: 4 },
  emailText: { color: MUTED, fontSize: 13, marginBottom: 10 },
  rolePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
  },
  roleDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: GREEN },
  roleText: { color: MUTED, fontSize: 12, fontWeight: '600' },

  /* Sections */
  section: { marginBottom: 24 },
  sectionLabel: {
    color: DIM, fontSize: 11, fontWeight: '700',
    letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10,
  },
  langSection: { marginTop: 4 },
  langRow: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 4,
    gap: 4,
  },
  langBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  langBtnActive: { backgroundColor: '#E8F5E9', borderColor: GREEN },
  langBtnText: { color: MUTED, fontSize: 13, fontWeight: '600' },
  langBtnTextActive: { color: ACCENT },

  /* Menu */
  menuCard: {
    backgroundColor: SURFACE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  menuRowLast: { borderBottomWidth: 0 },
  menuLabel: { flex: 1, color: TEXT, fontSize: 14, fontWeight: '600' },
  menuTag:   { color: DIM, fontSize: 16 },

  /* Sign out */
  signOutBtn: {
    borderWidth: 1,
    borderColor: '#FFCDD2',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 28,
  },
  signOutText: { color: '#F87171', fontWeight: '600', fontSize: 14 },

  footer: { color: DIM, fontSize: 10, textAlign: 'center', letterSpacing: 1 },
});
