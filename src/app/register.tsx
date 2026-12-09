import { useLanguage, type Language } from '@/context/LanguageContext';
import { router } from 'expo-router';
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
const ACCENT  = '#C5F135'
const GREEN   = '#1B4332';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const DIM     = '#9CA3AF';
const ERROR   = '#F87171';

export default function RegisterScreen() {
  const { language, setLanguage } = useLanguage();
  const kk = language === 'kk';

  const [name, setName]         = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [loading, setLoading]   = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function handleRegister() {
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanName  = name.trim();

    if (!cleanName || !cleanEmail || !password || !confirm) {
      setErrorMsg(kk ? 'Барлық өрістерді толтыр.' : 'Заполни все поля.');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setErrorMsg(kk ? 'Дұрыс email мекенжайын енгіз.' : 'Введи корректный email адрес.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg(kk ? 'Құпиясөз кемінде 8 таңба болуы керек.' : 'Пароль должен быть не менее 8 символов.');
      return;
    }
    if (password !== confirm) {
      setErrorMsg(kk ? 'Құпиясөздер сәйкес емес.' : 'Пароли не совпадают.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: cleanName } },
      });
      if (error) throw error;

      if (data.session) {
        // Auto-confirmed – go straight to home
        router.navigate('/' as any);
      } else {
        // Email confirmation required
        setSuccessMsg(
          kk
            ? '✓ Тіркелу сәтті аяқталды! Поштаңды тексер — растау сілтемесі жіберілді.'
            : '✓ Регистрация прошла успешно! Проверь почту — мы отправили письмо подтверждения.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : kk ? 'Қате. Қайталап көр.' : 'Ошибка. Попробуй снова.');
    } finally {
      setLoading(false);
    }
  }

  const mismatch = confirm.length > 0 && password !== confirm;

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
                onPress={() => setLanguage(lang)}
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
            {kk ? 'Аккаунт\nқұру' : 'Создать\nаккаунт'}
          </Text>
          <Text style={styles.subheading}>
            {kk
              ? 'Қалаңды барлығына қолжетімді ет.'
              : 'Делай город доступным для всех.'}
          </Text>

          {/* Form */}
          <View style={styles.form}>
            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{kk ? 'Атың' : 'Имя'}</Text>
              <TextInput
                style={styles.input}
                placeholder={kk ? 'Мысалы: Арман' : 'Например: Арман'}
                placeholderTextColor={DIM}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                editable={!loading}
              />
            </View>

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
                placeholder={kk ? 'Кемінде 8 таңба' : 'Минимум 8 символов'}
                placeholderTextColor={DIM}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                editable={!loading}
              />
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{kk ? 'Құпиясөзді растау' : 'Подтверди пароль'}</Text>
              <TextInput
                style={[styles.input, mismatch && styles.inputError]}
                placeholder={kk ? 'Қайталап жаз' : 'Повтори пароль'}
                placeholderTextColor={DIM}
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry
                autoCapitalize="none"
                editable={!loading}
              />
              {mismatch && (
                <Text style={styles.errorText}>
                  {kk ? 'Құпиясөздер сәйкес емес' : 'Пароли не совпадают'}
                </Text>
              )}
            </View>

            <Pressable
              style={[styles.submitBtn, loading && styles.disabled]}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color="#000" />
                : <Text style={styles.submitText}>{kk ? 'Тіркелу' : 'Зарегистрироваться'}</Text>
              }
            </Pressable>

            {!!errorMsg && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            )}
            {!!successMsg && (
              <View style={styles.successBanner}>
                <Text style={styles.successBannerText}>{successMsg}</Text>
              </View>
            )}
          </View>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{kk ? 'немесе' : 'или'}</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            style={styles.secondaryBtn}
            onPress={() => router.replace('/auth')}
            disabled={loading}
          >
            <Text style={styles.secondaryText}>
              {kk ? 'Аккаунтың бар ма?  Кіру →' : 'Уже есть аккаунт?  Войти →'}
            </Text>
          </Pressable>

          <Text style={styles.footer}>QALA DOSTY · ALMATY</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  flex:    { flex: 1 },
  content: { flexGrow: 1, padding: 24, paddingTop: 16, paddingBottom: 40 },

  langRow: { flexDirection: 'row', alignSelf: 'flex-end', gap: 6, marginBottom: 40 },
  langBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: BORDER },
  langBtnActive: { borderColor: GREEN, backgroundColor: '#E8F5E9' },
  langBtnText: { color: MUTED, fontSize: 12, fontWeight: '600' },
  langBtnTextActive: { color: ACCENT },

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
  subheading: { color: MUTED, fontSize: 14, lineHeight: 21, marginBottom: 32 },

  form: { gap: 16, marginBottom: 24 },
  fieldWrap: { gap: 7 },
  fieldLabel: { color: MUTED, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  input: {
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: TEXT,
  },
  inputError: { borderColor: ERROR },
  errorText: { color: ERROR, fontSize: 12, marginTop: 2 },
  submitBtn: { backgroundColor: GREEN, borderRadius: 100, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  disabled:   { opacity: 0.5 },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },

  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: BORDER },
  dividerText: { color: DIM, fontSize: 12 },

  secondaryBtn: { borderWidth: 1, borderColor: BORDER, borderRadius: 100, paddingVertical: 14, alignItems: 'center' },
  secondaryText: { color: MUTED, fontSize: 14, fontWeight: '600' },

  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: { color: '#B91C1C', fontSize: 13, fontWeight: '500', textAlign: 'center' },
  successBanner: {
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    padding: 14,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  successBannerText: { color: '#15803D', fontSize: 13, fontWeight: '600', lineHeight: 20, textAlign: 'center' },
  footer: { color: DIM, fontSize: 10, letterSpacing: 2, textAlign: 'center', marginTop: 36 },
});
