import { useLanguage, type Language } from '@/context/LanguageContext';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../Lib/supabase';

const BG      = '#F7F8F3';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';
const ACCENT  = '#C5F135';
const GREEN   = '#1B4332';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const DIM     = '#9CA3AF';

export default function AuthScreen() {
  const { language, setLanguage } = useLanguage();
  const kk = language === 'kk';

  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleLanguageChange(nextLanguage: Language) {
    await setLanguage(nextLanguage);
  }

  async function handleAuth() {
    setErrorMsg('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg(kk ? 'Барлық өрістерді толтыр.' : 'Заполни все поля.');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setErrorMsg(kk ? 'Дұрыс email енгіз.' : 'Введи корректный email.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) throw error;
      router.navigate('/' as any);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : kk ? 'Қате. Қайталап көр.' : 'Ошибка. Попробуй снова.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

          {/* Lang toggle */}
          <View style={styles.langRow}>
            {(['kk', 'ru'] as Language[]).map((lang) => (
              <Pressable
                key={lang}
                style={[styles.langBtn, language === lang && styles.langBtnActive]}
                onPress={() => handleLanguageChange(lang)}
                disabled={loading}
              >
                <Text style={[styles.langBtnText, language === lang && styles.langBtnTextActive]}>
                  {lang === 'kk' ? '🇰🇿 ҚАЗ' : '🇷🇺 РУС'}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Brand */}
          <View style={styles.brandWrap}>
            <View style={styles.logoDot} />
            <Text style={styles.brand}>Qala Dosty</Text>
          </View>

          <Text style={styles.heading}>
            {kk ? 'Қайта\nқош келдің' : 'С возвра-\nщением'}
          </Text>
          <Text style={styles.subheading}>
            {kk
              ? 'Аккаунтыңа кіріп жалғастыр.'
              : 'Войди, чтобы продолжить.'}
          </Text>

          {/* Form */}
          <View style={styles.form}>
            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={DIM}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
              />
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{kk ? 'Құпиясөз' : 'Пароль'}</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={DIM}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                editable={!loading}
              />
            </View>

            <Pressable
              style={[styles.submitBtn, loading && styles.disabled]}
              onPress={handleAuth}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color="#000" />
                : <Text style={styles.submitText}>{kk ? 'Кіру' : 'Войти'}</Text>
              }
            </Pressable>

            {!!errorMsg && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            )}
          </View>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{kk ? 'немесе' : 'или'}</Text>
            <View style={styles.dividerLine} />
          </View>

          <Link href={'/register' as any} asChild>
            <Pressable style={styles.secondaryBtn} disabled={loading}>
              <Text style={styles.secondaryText}>
                {kk ? 'Аккаунт жоқ па?  Тіркелу →' : 'Нет аккаунта?  Зарегистрироваться →'}
              </Text>
            </Pressable>
          </Link>

          <Text style={styles.footer}>QALA DOSTY · ALMATY</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  flex:    { flex: 1 },
  content: { flexGrow: 1, padding: 24, paddingTop: 16, paddingBottom: 40, maxWidth: 480, alignSelf: 'center', width: '100%' as any },

  langRow: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    gap: 6,
    marginBottom: 40,
  },
  langBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  langBtnActive: { borderColor: GREEN, backgroundColor: '#E8F5E9' },
  langBtnText: { color: MUTED, fontSize: 12, fontWeight: '600' },
  langBtnTextActive: { color: GREEN },

  brandWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 28 },
  logoDot:   { width: 8, height: 8, borderRadius: 4, backgroundColor: GREEN },
  brand:     { color: TEXT, fontSize: 15, fontWeight: '700' },

  heading: {
    color: TEXT,
    fontSize: 44,
    fontWeight: '800',
    lineHeight: 50,
    letterSpacing: -1.2,
    marginBottom: 10,
  },
  subheading: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 32,
  },

  form: { gap: 16, marginBottom: 24 },
  fieldWrap: { gap: 7 },
  fieldLabel: { color: TEXT, fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  input: {
    backgroundColor: SURFACE,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: TEXT,
  },
  submitBtn: {
    backgroundColor: GREEN,
    borderRadius: 100,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  disabled:   { opacity: 0.5 },
  submitText: { color: '#FFF', fontWeight: '800', fontSize: 16 },

  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: BORDER },
  dividerText: { color: DIM, fontSize: 12 },

  secondaryBtn: {
    borderWidth: 1.5,
    borderColor: GREEN,
    borderRadius: 100,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryText: { color: GREEN, fontSize: 14, fontWeight: '700' },

  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  footer: {
    color: DIM,
    fontSize: 10,
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 36,
  },
});
