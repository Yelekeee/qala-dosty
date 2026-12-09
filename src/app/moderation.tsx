import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../Lib/supabase';

type PendingPlace = {
  id: string;
  name: string;
  description: string | null;
  address: string;
  category: string;
  latitude: number;
  longitude: number;
};

type PendingReport = {
  id: string;
  category: string;
  description: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  reporter_id: string;
  created_at: string;
};

export default function ModerationScreen() {
  const [loading, setLoading] = useState(true);
  const [isModerator, setIsModerator] = useState(false);
  const [places, setPlaces] = useState<PendingPlace[]>([]);
  const [reports, setReports] = useState<PendingReport[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [aiHints, setAiHints] = useState<Record<string, { recommendation: string; reasons: string[]; loading: boolean }>>({});

  async function loadAiHint(place: PendingPlace) {
    setAiHints((prev) => ({ ...prev, [place.id]: { recommendation: '', reasons: [], loading: true } }));
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('ai-moderate', {
        body: { place_id: place.id },
      });
      if (fnErr || !data) throw fnErr ?? new Error('no data');
      setAiHints((prev) => ({
        ...prev,
        [place.id]: { recommendation: data.recommendation, reasons: data.reasons ?? [], loading: false },
      }));
    } catch {
      setAiHints((prev) => ({ ...prev, [place.id]: { recommendation: 'check', reasons: ['AI қол жетімсіз'], loading: false } }));
    }
  }

  const loadPendingPlaces = useCallback(async () => {
    const { data, error } = await supabase
      .from('places')
      .select('id, name, description, address, category, latitude, longitude')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setPlaces((data ?? []) as PendingPlace[]);
  }, []);

  const loadPendingReports = useCallback(async () => {
    const { data, error } = await supabase
      .from('place_reports')
      .select('id, category, description, address, latitude, longitude, status, reporter_id, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(
        `Не удалось загрузить сообщения о проблемах: ${error.message}`
      );
      return;
    }

    setReports((data ?? []) as PendingReport[]);
  }, []);

  const checkModerator = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    setIsModerator(false);
    setPlaces([]);
    setReports([]);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const user = sessionData.session?.user;

      if (!user) {
        setIsModerator(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (profile?.role !== 'moderator') {
        setIsModerator(false);
        return;
      }

      setIsModerator(true);
      await Promise.all([loadPendingPlaces(), loadPendingReports()]);
    } catch (error) {
      setIsModerator(false);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Не удалось проверить доступ'
      );
    } finally {
      setLoading(false);
    }
  }, [loadPendingPlaces, loadPendingReports]);

  useFocusEffect(
    useCallback(() => {
      checkModerator();
    }, [checkModerator])
  );

  async function verifyModerator() {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;
    if (!user) {
      Alert.alert('Ошибка', 'Необходимо войти в аккаунт.');
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (profile?.role !== 'moderator') {
      setIsModerator(false);
      setPlaces([]);
      setReports([]);
      Alert.alert(
        'Доступ запрещён',
        'Это действие доступно только модераторам.'
      );
      return null;
    }

    return user;
  }

  async function changePlaceStatus(
    place: PendingPlace,
    status: 'approved' | 'rejected'
  ) {
    setProcessingId(place.id);

    try {
      const user = await verifyModerator();
      if (!user) return;

      const { error } = await supabase
        .from('places')
        .update({ status: status })
        .eq('id', place.id);

      if (error) throw error;

      setPlaces((previous) =>
        previous.filter((item) => item.id !== place.id)
      );

      Alert.alert(
        status === 'approved' ? 'Место подтверждено' : 'Место отклонено',
        status === 'approved'
          ? 'Место опубликовано на общей карте.'
          : 'Предложение отклонено.'
      );
    } catch (error) {
      Alert.alert(
        'Ошибка',
        error instanceof Error ? error.message : 'Не удалось изменить статус'
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function changeReportStatus(
    report: PendingReport,
    status: 'resolved' | 'rejected'
  ) {
    setProcessingId(report.id);

    try {
      const user = await verifyModerator();
      if (!user) return;

      const { error } = await supabase
        .from('place_reports')
        .update({ status })
        .eq('id', report.id);

      if (error) throw error;

      setReports((previous) =>
        previous.filter((item) => item.id !== report.id)
      );

      Alert.alert(
        status === 'resolved' ? 'Хабарлама қабылданды' : 'Хабарлама қабылданбады',
        status === 'resolved'
          ? 'Мәселе тексеруге қабылданды.'
          : 'Хабарлама қабылданбады.'
      );
    } catch (error) {
      Alert.alert(
        'Ошибка',
        error instanceof Error
          ? error.message
          : 'Не удалось изменить статус сообщения'
      );
    } finally {
      setProcessingId(null);
    }
  }

  function confirmPlaceAction(
    place: PendingPlace,
    status: 'approved' | 'rejected'
  ) {
    const question = `${status === 'approved' ? 'Подтвердить' : 'Отклонить'} предложение «${place.name}»?`;
    if (Platform.OS === 'web') {
      if (window.confirm(question)) changePlaceStatus(place, status);
      return;
    }
    Alert.alert(
      status === 'approved' ? 'Подтвердить место?' : 'Отклонить место?',
      question,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: status === 'approved' ? 'Подтвердить' : 'Отклонить',
          style: status === 'rejected' ? 'destructive' : 'default',
          onPress: () => changePlaceStatus(place, status),
        },
      ]
    );
  }

  function confirmReportAction(
    report: PendingReport,
    status: 'resolved' | 'rejected'
  ) {
    const question = `${status === 'resolved' ? 'Принять' : 'Отклонить'} хабарламаны?\n\nКатегория: ${report.category}\n${report.description}`;
    if (Platform.OS === 'web') {
      if (window.confirm(question)) changeReportStatus(report, status);
      return;
    }
    Alert.alert(
      status === 'resolved' ? 'Принять сообщение?' : 'Отклонить сообщение?',
      `Категория: ${report.category}\n\n${report.description}`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: status === 'resolved' ? 'Принять' : 'Отклонить',
          style: status === 'rejected' ? 'destructive' : 'default',
          onPress: () => changeReportStatus(report, status),
        },
      ]
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#287A67" />
        <Text style={styles.muted}>Проверяем доступ...</Text>
      </SafeAreaView>
    );
  }

  if (!isModerator) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>Доступ ограничен</Text>
        <Text style={styles.muted}>
          Этот раздел доступен только модераторам Qala Dosty.
        </Text>

        {errorMessage ? (
          <Text style={styles.errorText}>{errorMessage}</Text>
        ) : null}

        <Pressable style={styles.refreshButton} onPress={checkModerator}>
          <Text style={styles.refreshText}>Проверить снова</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Модерация</Text>
        <Text style={styles.subtitle}>
          Проверка мест и сообщений о проблемах
        </Text>
      </View>

      {errorMessage ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={checkModerator}>
            <Text style={styles.retryText}>Повторить</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Новые места</Text>
          <Text style={styles.sectionCount}>{places.length}</Text>
        </View>

        <View style={styles.counter}>
          <Text style={styles.counterNumber}>{places.length}</Text>
          <Text style={styles.counterText}>
            предложений ожидают проверки
          </Text>
        </View>

        {places.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Пока нет новых мест</Text>
            <Text style={styles.muted}>
              Здесь появятся места, отправленные пользователями.
            </Text>
          </View>
        ) : (
          places.map((place) => (
            <View key={place.id} style={styles.card}>
              <Text style={styles.placeName}>{place.name}</Text>
              <Text style={styles.category}>Категория: {place.category}</Text>
              <Text style={styles.description}>
                {place.description || 'Описание отсутствует'}
              </Text>
              <Text style={styles.address}>{place.address}</Text>
              <Text style={styles.coordinates}>
                {Number(place.latitude).toFixed(6)},{' '}
                {Number(place.longitude).toFixed(6)}
              </Text>

              {/* AI moderation hint */}
              {aiHints[place.id] ? (
                <View style={{ backgroundColor: aiHints[place.id].recommendation === 'approve' ? '#D1FAE5' : aiHints[place.id].recommendation === 'reject' ? '#FEE2E2' : '#FEF3C7', borderRadius: 10, padding: 10, marginTop: 10 }}>
                  <Text style={{ fontWeight: '700', fontSize: 12 }}>
                    AI: {aiHints[place.id].loading ? '...' : aiHints[place.id].recommendation === 'approve' ? '✓ Растауға болады' : aiHints[place.id].recommendation === 'reject' ? '✗ Қабылдамаған дұрыс' : '⚠ Тексеру қажет'}
                  </Text>
                  {aiHints[place.id].reasons.map((r, i) => <Text key={i} style={{ fontSize: 11, marginTop: 2 }}>• {r}</Text>)}
                </View>
              ) : (
                <Pressable onPress={() => loadAiHint(place)} style={{ marginTop: 8 }}>
                  <Text style={{ color: '#287A67', fontSize: 12, fontWeight: '600' }}>🤖 AI ұсынысын алу</Text>
                </Pressable>
              )}

              <View style={styles.actions}>
                <Pressable
                  style={[
                    styles.approveButton,
                    processingId !== null && styles.disabled,
                  ]}
                  disabled={processingId !== null}
                  onPress={() => confirmPlaceAction(place, 'approved')}
                >
                  <Text style={styles.buttonText}>Подтвердить</Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.rejectButton,
                    processingId !== null && styles.disabled,
                  ]}
                  disabled={processingId !== null}
                  onPress={() => confirmPlaceAction(place, 'rejected')}
                >
                  <Text style={styles.buttonText}>Отклонить</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Мәселелер туралы хабарламалар</Text>
          <Text style={styles.sectionCount}>{reports.length}</Text>
        </View>

        <View style={styles.counter}>
          <Text style={styles.counterNumber}>{reports.length}</Text>
          <Text style={styles.counterText}>
            хабарлама модерацияны күтуде
          </Text>
        </View>

        {reports.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Жаңа хабарламалар жоқ</Text>
            <Text style={styles.muted}>
              Пайдаланушылар жіберген мәселелер осы жерде көрінеді.
            </Text>
          </View>
        ) : (
          reports.map((report) => (
            <View key={report.id} style={styles.card}>
              <Text style={styles.placeName}>{report.category}</Text>
              <Text style={styles.description}>
                {report.description || 'Сипаттама жоқ'}
              </Text>
              <Text style={styles.address}>
                {report.address || 'Мекенжай көрсетілмеген'}
              </Text>
              {report.latitude != null && report.longitude != null ? (
                <Text style={styles.coordinates}>
                  {Number(report.latitude).toFixed(6)},{' '}
                  {Number(report.longitude).toFixed(6)}
                </Text>
              ) : null}
              <Text style={styles.reportMeta}>
                Жіберілген: {new Date(report.created_at).toLocaleString()}
              </Text>

              <View style={styles.actions}>
                <Pressable
                  style={[
                    styles.approveButton,
                    processingId !== null && styles.disabled,
                  ]}
                  disabled={processingId !== null}
                  onPress={() => confirmReportAction(report, 'resolved')}
                >
                  <Text style={styles.buttonText}>Қабылдау</Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.rejectButton,
                    processingId !== null && styles.disabled,
                  ]}
                  disabled={processingId !== null}
                  onPress={() => confirmReportAction(report, 'rejected')}
                >
                  <Text style={styles.buttonText}>Отклонить</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Pressable style={styles.refreshButton} onPress={checkModerator}>
        <Text style={styles.refreshText}>Обновить список</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7F5',
  },
  center: {
    flex: 1,
    backgroundColor: '#F5F7F5',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 12,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#205E50',
  },
  subtitle: {
    color: '#718078',
    marginTop: 5,
    fontSize: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: '#205E50',
  },
  sectionCount: {
    color: '#287A67',
    fontWeight: '800',
    fontSize: 17,
    marginLeft: 10,
  },
  counter: {
    marginBottom: 12,
    padding: 16,
    borderRadius: 15,
    backgroundColor: '#E5F1EB',
  },
  counterNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: '#205E50',
  },
  counterText: {
    color: '#53675E',
    marginTop: 3,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2EAE5',
  },
  placeName: {
    fontSize: 19,
    fontWeight: '700',
    color: '#205E50',
  },
  category: {
    color: '#287A67',
    marginTop: 7,
    fontWeight: '600',
  },
  description: {
    color: '#53675E',
    marginTop: 9,
    lineHeight: 20,
  },
  address: {
    color: '#53675E',
    marginTop: 9,
    fontSize: 13,
  },
  coordinates: {
    color: '#89968F',
    marginTop: 4,
    fontSize: 12,
  },
  reportMeta: {
    color: '#89968F',
    marginTop: 8,
    fontSize: 11,
  },
  actions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 16,
  },
  approveButton: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#287A67',
  },
  rejectButton: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#B94B4B',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  disabled: {
    opacity: 0.5,
  },
  empty: {
    padding: 25,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    marginTop: 10,
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#205E50',
    marginBottom: 7,
    textAlign: 'center',
  },
  muted: {
    color: '#718078',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  errorBox: {
    margin: 16,
    padding: 14,
    backgroundColor: '#FCEAEA',
    borderRadius: 12,
  },
  errorText: {
    color: '#A33D3D',
    marginTop: 8,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 10,
  },
  retryText: {
    color: '#205E50',
    fontWeight: '700',
  },
  refreshButton: {
    margin: 16,
    marginTop: 5,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#E5F1EB',
    alignItems: 'center',
  },
  refreshText: {
    color: '#205E50',
    fontWeight: '700',
  },
});
