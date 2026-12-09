// AI Scanner screen – takes a photo and analyses it for accessibility.
import { useLanguage } from '@/context/LanguageContext';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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

type ScanStatus = 'accessible' | 'partial' | 'inaccessible';

type ScanObject = {
  type: string;
  condition: 'good' | 'damaged' | 'non-compliant' | 'not_detected';
  confidence: number;
  problem: string | null;
};

type ScanResult = {
  valid: boolean;
  reason?: string;
  accessibility_score: number;
  accessibility_status: ScanStatus;
  objects: ScanObject[];
  problems: string[];
  recommendations: string[];
  latency_ms?: number;
};

const statusColor = (status: ScanStatus) => {
  if (status === 'accessible') return ACCENT;
  if (status === 'partial') return AMBER;
  return RED;
};

const statusLabel = (status: ScanStatus, kk: boolean) => {
  if (status === 'accessible') return kk ? 'Қолжетімді' : 'Доступно';
  if (status === 'partial') return kk ? 'Ішінара' : 'Частично';
  return kk ? 'Қолжетімсіз' : 'Недоступно';
};

const conditionIcon = (condition: ScanObject['condition']) => {
  if (condition === 'good') return '✓';
  if (condition === 'damaged') return '⚠';
  if (condition === 'non-compliant') return '✗';
  return '?';
};

export default function ScannerScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState('image/jpeg');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<boolean | null>(null);

  async function pickFromGallery() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(kk ? 'Рұқсат қажет' : 'Нужно разрешение',
          kk ? 'Галереяға рұқсат бер.' : 'Разреши доступ к галерее.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        setImageUri(asset.uri);
        setImageBase64(asset.base64 ?? null);
        setImageMime(asset.mimeType ?? 'image/jpeg');
        setResult(null);
        setError('');
      }
    } catch {
      Alert.alert(kk ? 'Қате' : 'Ошибка', kk ? 'Фото таңдау мүмкін болмады.' : 'Не удалось выбрать фото.');
    }
  }

  async function takePhoto() {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(kk ? 'Рұқсат қажет' : 'Нужно разрешение',
          kk ? 'Камераға рұқсат бер.' : 'Разреши доступ к камере.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        setImageUri(asset.uri);
        setImageBase64(asset.base64 ?? null);
        setImageMime(asset.mimeType ?? 'image/jpeg');
        setResult(null);
        setError('');
      }
    } catch {
      Alert.alert(kk ? 'Қате' : 'Ошибка', kk ? 'Камера ашылмады.' : 'Не удалось открыть камеру.');
    }
  }

  async function analyse() {
    if (!imageBase64 && !imageUri) return;
    setScanning(true);
    setError('');
    setResult(null);
    setFeedback(null);

    try {
      const { data, error: fnErr } = await supabase.functions.invoke('ai-scan', {
        body: {
          base64: imageBase64,
          mime_type: imageMime,
          language,
        },
      });

      if (fnErr) throw fnErr;
      if (!data?.valid && data?.reason) {
        setError(data.reason);
        return;
      }
      setResult(data as ScanResult);
    } catch (e) {
      setError(
        kk
          ? 'Талдау мүмкін болмады. Интернет байланысын тексеріп, қайта көр.'
          : 'Не удалось выполнить анализ. Проверь подключение к интернету.'
      );
    } finally {
      setScanning(false);
    }
  }

  async function sendFeedback(isCorrect: boolean) {
    setFeedback(isCorrect);
    try {
      // Update the latest scan for this session (best-effort)
      const { data: session } = await supabase.auth.getSession();
      if (session.session?.user.id) {
        await supabase
          .from('ai_scans')
          .update({ is_correct: isCorrect })
          .eq('user_id', session.session.user.id)
          .order('created_at', { ascending: false })
          .limit(1);
      }
    } catch { /* non-fatal */ }
  }

  function addToMap() {
    if (!result) return;
    const params = new URLSearchParams({
      scan_score: String(result.accessibility_score),
      scan_status: result.accessibility_status,
    });
    router.navigate(`/map?${params.toString()}` as any);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>AI</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>{kk ? 'AI Сканер' : 'AI Сканер'}</Text>
            <Text style={styles.headerSub}>
              {kk ? 'Суретті жүктеп, қолжетімділікті тексер' : 'Загрузи фото и проверь доступность'}
            </Text>
          </View>
        </View>

        {/* Image area */}
        <View style={styles.imageArea}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
          ) : (
            <View style={styles.placeholder}>
              <View style={styles.placeholderIconBox}>
                <Ionicons name="camera-outline" size={36} color={MUTED} />
              </View>
              <Text style={styles.placeholderText}>
                {kk ? 'Фото жоқ' : 'Фото не выбрано'}
              </Text>
            </View>
          )}
        </View>

        {/* Action buttons */}
        <View style={styles.row}>
          <Pressable
            style={[styles.btn, styles.btnSecondary, { flex: 1 }]}
            onPress={takePhoto}
            disabled={scanning}
            accessibilityLabel={kk ? 'Камерадан фото түсіру' : 'Сделать фото камерой'}
          >
            <Ionicons name="camera-outline" size={18} color={TEXT} style={{ marginRight: 6 }} />
            <Text style={styles.btnSecText}>{kk ? 'Камера' : 'Камера'}</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, styles.btnSecondary, { flex: 1 }]}
            onPress={pickFromGallery}
            disabled={scanning}
            accessibilityLabel={kk ? 'Галереядан таңдау' : 'Выбрать из галереи'}
          >
            <Ionicons name="images-outline" size={18} color={TEXT} style={{ marginRight: 6 }} />
            <Text style={styles.btnSecText}>{kk ? 'Галерея' : 'Галерея'}</Text>
          </Pressable>
        </View>

        {imageUri && !scanning && !result && (
          <Pressable
            style={[styles.btn, styles.btnPrimary]}
            onPress={analyse}
            accessibilityLabel={kk ? 'Талдауды бастау' : 'Начать анализ'}
          >
            <Ionicons name="search-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.btnPrimText}>
              {kk ? 'Талдауды бастау' : 'Начать анализ'}
            </Text>
          </Pressable>
        )}

        {/* Loading */}
        {scanning && (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={ACCENT} size="large" />
            <Text style={styles.loadingText}>
              {kk ? 'Талдануда... AI суретті тексеруде' : 'Анализируем... AI проверяет фото'}
            </Text>
          </View>
        )}

        {/* Error */}
        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={analyse}>
              <Text style={styles.retryText}>{kk ? 'Қайталау' : 'Повторить'}</Text>
            </Pressable>
          </View>
        )}

        {/* Result */}
        {result && (
          <View style={styles.resultCard}>
            {/* Score ring */}
            <View style={styles.scoreRow}>
              <View style={[styles.scoreRing, { borderColor: statusColor(result.accessibility_status) }]}>
                <Text style={[styles.scoreNum, { color: statusColor(result.accessibility_status) }]}>
                  {result.accessibility_score}
                </Text>
              </View>
              <View style={{ flex: 1, marginLeft: 16 }}>
                <View style={[styles.badge, { backgroundColor: statusColor(result.accessibility_status) + '20', borderColor: statusColor(result.accessibility_status) }]}>
                  <Text style={[styles.badgeText, { color: statusColor(result.accessibility_status) }]}>
                    {statusLabel(result.accessibility_status, kk)}
                  </Text>
                </View>
                <Text style={styles.scoreLabel}>
                  {kk ? 'Қолжетімділік балы' : 'Балл доступности'}
                </Text>
                {result.latency_ms && (
                  <Text style={styles.latencyText}>{(result.latency_ms / 1000).toFixed(1)}с</Text>
                )}
              </View>
            </View>

            {/* Objects */}
            {result.objects.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>
                  {kk ? 'Анықталған нысандар' : 'Обнаруженные элементы'}
                </Text>
                {result.objects.map((obj, i) => (
                  <View key={i} style={styles.objectRow}>
                    <Text style={[
                      styles.objectIcon,
                      { color: obj.condition === 'good' ? ACCENT : obj.condition === 'not_detected' ? MUTED : RED }
                    ]}>
                      {conditionIcon(obj.condition)}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.objectType}>{obj.type}</Text>
                      {obj.problem && <Text style={styles.objectProblem}>{obj.problem}</Text>}
                    </View>
                    <Text style={styles.confidence}>{Math.round(obj.confidence * 100)}%</Text>
                  </View>
                ))}
              </>
            )}

            {/* Recommendations */}
            {result.recommendations.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>
                  {kk ? 'Ұсынымдар' : 'Рекомендации'}
                </Text>
                {result.recommendations.map((rec, i) => (
                  <View key={i} style={styles.recRow}>
                    <Text style={styles.recNum}>{i + 1}</Text>
                    <Text style={styles.recText}>{rec}</Text>
                  </View>
                ))}
              </>
            )}

            {/* Feedback */}
            <View style={styles.feedbackRow}>
              <Text style={styles.feedbackLabel}>
                {kk ? 'Нәтиже дұрыс па?' : 'Результат верный?'}
              </Text>
              <Pressable
                style={[styles.feedbackBtn, feedback === true && styles.feedbackActive]}
                onPress={() => sendFeedback(true)}
                accessibilityLabel={kk ? 'Дұрыс' : 'Верно'}
              >
                <Text>✓ {kk ? 'Дұрыс' : 'Верно'}</Text>
              </Pressable>
              <Pressable
                style={[styles.feedbackBtn, feedback === false && styles.feedbackActiveRed]}
                onPress={() => sendFeedback(false)}
                accessibilityLabel={kk ? 'Қате' : 'Неверно'}
              >
                <Text>✗ {kk ? 'Қате' : 'Неверно'}</Text>
              </Pressable>
            </View>

            {/* CTA */}
            <Pressable
              style={[styles.btn, styles.btnPrimary, { marginTop: 8 }]}
              onPress={addToMap}
              accessibilityLabel={kk ? 'Картаға қосу' : 'Добавить на карту'}
            >
              <Ionicons name="location-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.btnPrimText}>
                {kk ? 'Картаға қосу' : 'Добавить на карту'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Info box */}
        {!result && !scanning && (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>
              {kk ? 'Қалай жұмыс істейді?' : 'Как это работает?'}
            </Text>
            <Text style={styles.infoText}>
              {kk
                ? 'Фото жүктеп, AI пандус, тактильді жол, кіреберіс және басқа элементтерді автоматты анықтайды. Нәтиже — 0–100 балл және ұсынымдар.'
                : 'Загрузи фото — AI автоматически определит пандусы, тактильную плитку, входы и другие элементы. Результат — балл 0–100 и рекомендации.'}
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
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  headerIcon: {
    width: 48, height: 48, borderRadius: 15, backgroundColor: GREEN,
    alignItems: 'center', justifyContent: 'center',
  },
  headerIconText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  headerTitle: { color: TEXT, fontSize: 22, fontWeight: '800' },
  headerSub: { color: MUTED, fontSize: 12, marginTop: 2 },
  imageArea: {
    height: 220, borderRadius: 18, overflow: 'hidden',
    backgroundColor: SURFACE, marginBottom: 16,
    borderWidth: 2, borderColor: BORDER, borderStyle: 'dashed',
  },
  preview: { width: '100%', height: '100%' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  placeholderIconBox: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#F0F0EA', alignItems: 'center', justifyContent: 'center' },
  placeholderText: { color: MUTED, fontSize: 14 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  btn: {
    borderRadius: 100, paddingVertical: 15, paddingHorizontal: 18,
    alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row',
  },
  btnPrimary: { backgroundColor: GREEN },
  btnSecondary: { backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER },
  btnPrimText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  btnSecText: { color: TEXT, fontSize: 13, fontWeight: '600' },
  loadingBox: {
    alignItems: 'center', padding: 24,
    backgroundColor: SURFACE, borderRadius: 16, marginTop: 12,
  },
  loadingText: { color: MUTED, marginTop: 12, textAlign: 'center', lineHeight: 20 },
  errorBox: {
    backgroundColor: '#FFEBEE', borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: '#3D1515', marginTop: 12,
  },
  errorText: { color: '#FCA5A5', fontSize: 14, lineHeight: 20 },
  retryBtn: { marginTop: 12, alignSelf: 'flex-start' },
  retryText: { color: RED, fontWeight: '700' },
  resultCard: {
    backgroundColor: SURFACE, borderRadius: 20, padding: 20,
    marginTop: 16, borderWidth: 1, borderColor: BORDER,
  },
  scoreRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  scoreRing: {
    width: 80, height: 80, borderRadius: 40, borderWidth: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  scoreNum: { fontSize: 26, fontWeight: '800' },
  badge: {
    alignSelf: 'flex-start', borderRadius: 20, borderWidth: 1,
    paddingHorizontal: 12, paddingVertical: 5, marginBottom: 6,
  },
  badgeText: { fontSize: 13, fontWeight: '700' },
  scoreLabel: { color: MUTED, fontSize: 11, marginBottom: 2 },
  latencyText: { color: MUTED, fontSize: 10 },
  sectionTitle: { color: TEXT, fontWeight: '800', fontSize: 14, marginTop: 16, marginBottom: 8 },
  objectRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  objectIcon: { fontSize: 16, fontWeight: '700', width: 20 },
  objectType: { color: TEXT, fontSize: 13, fontWeight: '600' },
  objectProblem: { color: MUTED, fontSize: 11, marginTop: 2 },
  confidence: { color: MUTED, fontSize: 11 },
  recRow: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    marginBottom: 8,
  },
  recNum: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: GREEN,
    color: '#FFFFFF', textAlign: 'center', fontWeight: '800', fontSize: 12,
    lineHeight: 24,
  },
  recText: { flex: 1, color: TEXT, fontSize: 13, lineHeight: 19 },
  feedbackRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: BORDER,
  },
  feedbackLabel: { flex: 1, color: MUTED, fontSize: 12 },
  feedbackBtn: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
    backgroundColor: BORDER,
  },
  feedbackActive: { backgroundColor: '#E8F5E9' },
  feedbackActiveRed: { backgroundColor: '#FFEBEE' },
  infoBox: {
    backgroundColor: SURFACE, borderRadius: 16, padding: 16, marginTop: 20,
  },
  infoTitle: { color: TEXT, fontWeight: '800', fontSize: 14, marginBottom: 6 },
  infoText: { color: MUTED, fontSize: 13, lineHeight: 20 },
});
