// Accessible Route screen – finds a wheelchair-friendly route with AI explanation.
import { useLanguage } from '@/context/LanguageContext';
import * as Location from 'expo-location';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

const ACCENT  = '#C5F135'
const GREEN   = '#1B4332';
const AMBER = '#F59E0B';
const RED = '#EF4444';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const BG      = '#F7F8F3';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';

type Warning = {
  id: string;
  name: string;
  address: string;
  status: string;
  score: number | null;
};

type RouteResult = {
  distance_m: number;
  duration_s: number;
  warnings: Warning[];
  ai_explanation: string;
  steps: string[];
};

export default function RouteScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RouteResult | null>(null);
  const [error, setError] = useState('');
  const [useMyLocation, setUseMyLocation] = useState(false);
  const [myLocation, setMyLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  async function getMyLocation() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        kk ? 'Рұқсат қажет' : 'Нужно разрешение',
        kk ? 'Геолокацияға рұқсат бер.' : 'Разреши геолокацию.'
      );
      return;
    }
    const loc = await Location.getCurrentPositionAsync({});
    setMyLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    setUseMyLocation(true);
    setFromText(kk ? 'Менің орным' : 'Моё местоположение');
  }

  async function geocode(text: string): Promise<{ latitude: number; longitude: number } | null> {
    // Try Nominatim geocoding for Almaty
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text + ' Almaty')}&format=json&limit=1`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = await res.json();
      if (data[0]) {
        return { latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) };
      }
    } catch { /* fall through */ }
    return null;
  }

  async function findRoute() {
    if (!fromText.trim() || !toText.trim()) {
      Alert.alert(
        kk ? 'Өрістерді толтыр' : 'Заполни поля',
        kk ? 'Бастапқы және соңғы нүктені енгіз.' : 'Введи начальную и конечную точку.'
      );
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      let from = useMyLocation ? myLocation : null;
      let to: { latitude: number; longitude: number } | null = null;

      if (!from) {
        from = await geocode(fromText);
        if (!from) throw new Error(kk ? '"Бастапқы нүкте" табылмады.' : '"Откуда" не найдено.');
      }

      to = await geocode(toText);
      if (!to) throw new Error(kk ? '"Соңғы нүкте" табылмады.' : '"Куда" не найдено.');

      const { data, error: fnErr } = await supabase.functions.invoke('ai-route', {
        body: { from, to, language },
      });

      if (fnErr) throw fnErr;
      setResult(data as RouteResult);
    } catch (e) {
      setError(
        (e as Error).message ||
        (kk ? 'Маршрут табу мүмкін болмады.' : 'Не удалось найти маршрут.')
      );
    } finally {
      setLoading(false);
    }
  }

  const statusColor = (status: string) => {
    if (status === 'accessible') return ACCENT;
    if (status === 'partial') return AMBER;
    return RED;
  };

  const statusLabel = (status: string) => {
    if (status === 'accessible') return kk ? 'Қолжетімді' : 'Доступно';
    if (status === 'partial') return kk ? 'Ішінара' : 'Частично';
    return kk ? 'Қолжетімсіз' : 'Недоступно';
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>{kk ? 'Кедергісіз маршрут' : 'Безбарьерный маршрут'}</Text>
          <Text style={styles.subtitle}>
            {kk ? 'AI қолжетімді жолды табады' : 'AI найдёт доступный путь'}
          </Text>
        </View>

        <View style={styles.inputCard}>
          <View style={styles.inputRow}>
            <View style={[styles.dot, { backgroundColor: GREEN }]} />
            <TextInput
              style={styles.input}
              placeholder={kk ? 'Бастапқы нүкте...' : 'Откуда...'}
              placeholderTextColor={MUTED}
              value={fromText}
              onChangeText={setFromText}
              editable={!useMyLocation}
            />
            <Pressable
              style={styles.locationBtn}
              onPress={getMyLocation}
              accessibilityLabel={kk ? 'Менің орнымды пайдалану' : 'Использовать моё место'}
            >
              <Text style={styles.locationBtnText}>📍</Text>
            </Pressable>
          </View>

          <View style={styles.divider} />

          <View style={styles.inputRow}>
            <View style={[styles.dot, { backgroundColor: RED }]} />
            <TextInput
              style={styles.input}
              placeholder={kk ? 'Соңғы нүкте...' : 'Куда...'}
              placeholderTextColor={MUTED}
              value={toText}
              onChangeText={setToText}
            />
          </View>
        </View>

        <Pressable
          style={[styles.btn, loading && { opacity: 0.6 }]}
          onPress={findRoute}
          disabled={loading}
          accessibilityLabel={kk ? 'Маршрут табу' : 'Найти маршрут'}
        >
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.btnText}>
              {kk ? '🧭 Маршрут табу' : '🧭 Найти маршрут'}
            </Text>
          )}
        </Pressable>

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={findRoute} style={{ marginTop: 8 }}>
              <Text style={{ color: RED, fontWeight: '700' }}>
                {kk ? 'Қайталау' : 'Повторить'}
              </Text>
            </Pressable>
          </View>
        )}

        {result && (
          <>
            {/* Summary card */}
            <View style={styles.summaryCard}>
              <View style={styles.statRow}>
                <View style={styles.stat}>
                  <Text style={styles.statNum}>
                    {(result.distance_m / 1000).toFixed(1)} км
                  </Text>
                  <Text style={styles.statLabel}>{kk ? 'Қашықтық' : 'Расстояние'}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={styles.statNum}>
                    {Math.ceil(result.duration_s / 60)} {kk ? 'мин' : 'мин'}
                  </Text>
                  <Text style={styles.statLabel}>{kk ? 'Уақыт' : 'Время'}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={[styles.statNum, { color: result.warnings.length > 0 ? AMBER : ACCENT }]}>
                    {result.warnings.length}
                  </Text>
                  <Text style={styles.statLabel}>{kk ? 'Кедергі' : 'Препятствий'}</Text>
                </View>
              </View>

              <View style={styles.aiExplain}>
                <Text style={styles.aiIcon}>AI</Text>
                <Text style={styles.aiText}>{result.ai_explanation}</Text>
              </View>
            </View>

            {/* Warnings */}
            {result.warnings.length > 0 && (
              <View style={styles.warningsSection}>
                <Text style={styles.sectionTitle}>
                  {kk ? '⚠ Маршруттағы кедергілер' : '⚠ Препятствия на маршруте'}
                </Text>
                {result.warnings.map((w, i) => (
                  <View key={w.id ?? i} style={styles.warningCard}>
                    <View style={[styles.warningDot, { backgroundColor: statusColor(w.status) }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.warningName}>{w.name}</Text>
                      <Text style={styles.warningAddress}>{w.address}</Text>
                      <Text style={[styles.warningStatus, { color: statusColor(w.status) }]}>
                        {statusLabel(w.status)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Steps */}
            {result.steps.length > 0 && (
              <View style={styles.stepsSection}>
                <Text style={styles.sectionTitle}>
                  {kk ? 'Жол нұсқауы' : 'Пошаговые указания'}
                </Text>
                {result.steps.map((step, i) => (
                  <View key={i} style={styles.stepRow}>
                    <Text style={styles.stepNum}>{i + 1}</Text>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {/* Info box */}
        {!result && !loading && (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>
              {kk
                ? 'Маршрут арнайы "инвалид арбасы" жолымен (wheelchair профайл) ізделеді. Қолжетімсіз нысандар туралы ескертулер береді.'
                : 'Маршрут прокладывается по wheelchair-профилю OpenRouteService. Система предупреждает о недоступных объектах на пути.'}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  content: { padding: 20, paddingBottom: 40 },
  header: { marginBottom: 20 },
  title: { color: TEXT, fontSize: 24, fontWeight: '800' },
  subtitle: { color: MUTED, fontSize: 13, marginTop: 4 },
  inputCard: {
    backgroundColor: SURFACE, borderRadius: 18,
    padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: BORDER,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  input: {
    flex: 1, fontSize: 14, color: TEXT,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  locationBtn: {
    padding: 6, borderRadius: 8, backgroundColor: BORDER,
  },
  locationBtnText: { fontSize: 16 },
  divider: { height: 1, backgroundColor: BORDER, marginVertical: 10, marginLeft: 22 },
  btn: {
    backgroundColor: GREEN, borderRadius: 100, paddingVertical: 16,
    alignItems: 'center', marginBottom: 14,
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  errorBox: {
    backgroundColor: '#FFEBEE', borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: '#3D1515',
  },
  errorText: { color: '#FCA5A5', fontSize: 14 },
  summaryCard: {
    backgroundColor: SURFACE, borderRadius: 18, padding: 18,
    marginTop: 4, borderWidth: 1, borderColor: BORDER,
  },
  statRow: { flexDirection: 'row', marginBottom: 16 },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { color: TEXT, fontSize: 20, fontWeight: '800' },
  statLabel: { color: MUTED, fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, backgroundColor: BORDER },
  aiExplain: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    backgroundColor: '#111A00', borderRadius: 12, padding: 12,
  },
  aiIcon: {
    backgroundColor: GREEN, color: '#FFFFFF', fontSize: 10, fontWeight: '800',
    paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6,
  },
  aiText: { flex: 1, color: TEXT, fontSize: 13, lineHeight: 20 },
  warningsSection: { marginTop: 16 },
  sectionTitle: { color: TEXT, fontWeight: '800', fontSize: 15, marginBottom: 10 },
  warningCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: SURFACE, borderRadius: 12, padding: 12,
    marginBottom: 8, borderWidth: 1, borderColor: BORDER,
  },
  warningDot: { width: 12, height: 12, borderRadius: 6 },
  warningName: { color: TEXT, fontWeight: '700', fontSize: 13 },
  warningAddress: { color: MUTED, fontSize: 11, marginTop: 2 },
  warningStatus: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  stepsSection: { marginTop: 16 },
  stepRow: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    marginBottom: 8,
  },
  stepNum: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: BORDER,
    textAlign: 'center', lineHeight: 24, color: ACCENT, fontWeight: '800', fontSize: 12,
  },
  stepText: { flex: 1, color: TEXT, fontSize: 13, lineHeight: 19 },
  infoBox: {
    backgroundColor: SURFACE, borderRadius: 14, padding: 14, marginTop: 12,
  },
  infoText: { color: MUTED, fontSize: 13, lineHeight: 20 },
});
