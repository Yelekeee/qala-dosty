// AI Reports screen – for business/admin users to generate district-level reports.
import { useLanguage } from '@/context/LanguageContext';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../Lib/supabase';

const ACCENT  = '#C5F135'
const GREEN   = '#1B4332';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const BG      = '#F7F8F3';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';

type AccessStatus = { hasAccess: boolean; role: string | null };

export default function ReportsScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  const [accessStatus, setAccessStatus] = useState<AccessStatus | null>(null);
  const [district, setDistrict] = useState('');
  const [generating, setGenerating] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const [reportTitle, setReportTitle] = useState('');
  const [error, setError] = useState('');

  const checkAccess = useCallback(async () => {
    const { data: session } = await supabase.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      setAccessStatus({ hasAccess: false, role: null });
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const role = profile?.role ?? 'user';
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gte('active_until', new Date().toISOString())
      .maybeSingle();

    const hasAccess = role === 'admin' || role === 'business' || sub !== null;
    setAccessStatus({ hasAccess, role });
  }, []);

  useEffect(() => {
    checkAccess();
  }, [checkAccess]);

  async function generateReport() {
    if (!district.trim()) {
      Alert.alert(kk ? 'Аудан енгіз' : 'Введи район');
      return;
    }
    setGenerating(true);
    setError('');
    setReport(null);

    try {
      const { data, error: fnErr } = await supabase.functions.invoke('ai-report', {
        body: { district: district.trim(), language },
      });

      if (fnErr) throw fnErr;
      setReport(data.content);
      setReportTitle(data.title ?? '');
    } catch (e) {
      setError(
        (e as Error).message ||
        (kk ? 'Есеп жасау мүмкін болмады.' : 'Не удалось сгенерировать отчёт.')
      );
    } finally {
      setGenerating(false);
    }
  }

  if (accessStatus === null) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={ACCENT} />
      </SafeAreaView>
    );
  }

  if (!accessStatus.hasAccess) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.paywallIcon}>
            <Text style={{ fontSize: 40 }}>📊</Text>
          </View>
          <Text style={styles.paywallTitle}>
            {kk ? 'Business жазылымы қажет' : 'Нужна подписка Business'}
          </Text>
          <Text style={styles.paywallSub}>
            {kk
              ? 'AI есептер — Business немесе City Pro жазылымы бар пайдаланушылар үшін. Аудан бойынша толық статистика, PDF экспорт.'
              : 'AI-отчёты доступны подписчикам Business или City Pro. Полная статистика по районам, экспорт PDF.'}
          </Text>
          <Pressable style={styles.btn} onPress={() => router.navigate('/pricing' as any)}>
            <Text style={styles.btnText}>
              {kk ? 'Жазылымдарды қарау →' : 'Посмотреть подписки →'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{kk ? 'AI Есептер' : 'AI Отчёты'}</Text>
        <Text style={styles.subtitle}>
          {kk ? 'Аудан бойынша қолжетімділік есебін жасау' : 'Генерация отчёта доступности по району'}
        </Text>

        <View style={styles.inputCard}>
          <Text style={styles.label}>{kk ? 'Аудан немесе аймақ:' : 'Район или зона:'}</Text>
          <TextInput
            style={styles.input}
            placeholder={kk ? 'Мысалы: Алмалы, Бостандық, орталық...' : 'Например: Алмалы, Бостандык, центр...'}
            placeholderTextColor={MUTED}
            value={district}
            onChangeText={setDistrict}
          />
        </View>

        <Pressable
          style={[styles.btn, generating && { opacity: 0.6 }]}
          onPress={generateReport}
          disabled={generating}
        >
          {generating ? (
            <>
              <ActivityIndicator color="#FFF" />
              <Text style={[styles.btnText, { marginLeft: 8 }]}>
                {kk ? 'AI есеп жасауда...' : 'AI генерирует отчёт...'}
              </Text>
            </>
          ) : (
            <Text style={styles.btnText}>
              {kk ? '📊 Есеп жасау' : '📊 Сгенерировать отчёт'}
            </Text>
          )}
        </Pressable>

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={generateReport} style={{ marginTop: 8 }}>
              <Text style={{ color: '#B91C1C', fontWeight: '700' }}>
                {kk ? 'Қайталау' : 'Повторить'}
              </Text>
            </Pressable>
          </View>
        )}

        {!!report && (
          <View style={styles.reportCard}>
            {!!reportTitle && <Text style={styles.reportTitle}>{reportTitle}</Text>}
            <Text style={styles.reportContent}>{report}</Text>
            <View style={styles.reportNote}>
              <Text style={styles.reportNoteText}>
                {kk
                  ? '⚠ Есеп AI жасады және маман тексеруін қажет етеді.'
                  : '⚠ Отчёт сгенерирован AI и требует экспертной проверки.'}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },
  content: { padding: 20, paddingBottom: 40 },
  paywallIcon: { alignItems: 'center', marginTop: 30, marginBottom: 16 },
  paywallTitle: { color: TEXT, fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 10 },
  paywallSub: { color: MUTED, fontSize: 14, lineHeight: 22, textAlign: 'center', marginBottom: 24 },
  title: { color: TEXT, fontSize: 26, fontWeight: '800', marginBottom: 4 },
  subtitle: { color: MUTED, fontSize: 13, marginBottom: 20 },
  inputCard: {
    backgroundColor: SURFACE, borderRadius: 16, padding: 16,
    marginBottom: 14, borderWidth: 1, borderColor: BORDER,
  },
  label: { color: TEXT, fontWeight: '700', fontSize: 13, marginBottom: 8 },
  input: {
    backgroundColor: BG, borderWidth: 1, borderColor: BORDER,
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, color: TEXT,
  },
  btn: {
    backgroundColor: GREEN, borderRadius: 100, paddingVertical: 16,
    alignItems: 'center', flexDirection: 'row', justifyContent: 'center',
    marginBottom: 16,
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  errorBox: {
    backgroundColor: '#FFEBEE', borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: '#3D1515', marginBottom: 16,
  },
  errorText: { color: '#FCA5A5', fontSize: 14 },
  reportCard: {
    backgroundColor: SURFACE, borderRadius: 18, padding: 20,
    borderWidth: 1, borderColor: BORDER,
  },
  reportTitle: { color: TEXT, fontWeight: '800', fontSize: 16, marginBottom: 12 },
  reportContent: { color: MUTED, fontSize: 13, lineHeight: 22 },
  reportNote: {
    marginTop: 16, backgroundColor: '#1A1200', borderRadius: 10,
    padding: 12, borderWidth: 1, borderColor: '#3D2D00',
  },
  reportNoteText: { color: '#FCD34D', fontSize: 12 },
});
