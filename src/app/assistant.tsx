
import { useLanguage } from '@/context/LanguageContext';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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

const ACCENT  = '#C5F135'
const GREEN   = '#1B4332';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const BG      = '#F7F8F3';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

type SelectedImage = {
  uri: string;
  base64: string;
  mimeType: string;
};

const suggestionsKK = [
  'Маған қолжетімді орын табуға көмектес',
  'Пандус деген не?',
  'Қолжетімді маршрут туралы айтып бер',
  'Qala Dosty қалай жұмыс істейді?',
];

const suggestionsRU = [
  'Помоги найти доступное место',
  'Что такое пандус?',
  'Расскажи о безбарьерном маршруте',
  'Как работает Qala Dosty?',
];


type Place = {
  id: string;
  name: string;
  address: string;
  category: string;
  description: string | null;
  accessibility_status: 'accessible' | 'inaccessible';
};

async function getPlacesReply(
  question: string,
  language: 'kk' | 'ru'
): Promise<string | null> {
  const q = question.toLowerCase();

  // Анықтамалық сұрақтарға картадан орын іздемейміз.
  if (
    q.includes('деген не') ||
    q.includes('что такое') ||
    q.includes('түсіндір') ||
    q.includes('объясни')
  ) {
    return null;
  }

  const asksToFind =
    q.includes('тап') ||
    q.includes('ізде') ||
    q.includes('көрсет') ||
    q.includes('қайда') ||
    q.includes('бар ма') ||
    q.includes('найди') ||
    q.includes('покажи') ||
    q.includes('где') ||
    q.includes('адрес') ||
    q.includes('мекенжай') ||
    q.includes('орын') ||
    q.includes('мекеме') ||
    q.includes('место') ||
    q.includes('заведение');

  if (!asksToFind) return null;

  const { data, error } = await supabase
    .from('places')
    .select('id, name, address, category, description, accessibility_status')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    // silent — user sees a friendly message below
    return language === 'kk'
      ? 'Картадағы орындарды жүктеу кезінде қате болды. Кейінірек қайталап көрші.'
      : 'Не удалось загрузить места с карты. Попробуй ещё раз позже.';
  }

  const places = (data ?? []) as Place[];

  if (places.length === 0) {
    return language === 'kk'
      ? 'Әзірге картада расталған орындар жоқ. Жаңа орын қосу арқылы Qala Dosty картасын толықтыруға болады.'
      : 'Пока на карте нет подтверждённых мест. Ты можешь дополнить карту Qala Dosty, добавив новое место.';
  }

  const wantsInaccessible =
    q.includes('қолжетімсіз') ||
    (q.includes('доступ') && (q.includes('нет') || q.includes('недоступ'))) ||
    q.includes('пандус жоқ') ||
    q.includes('лифт жоқ') ||
    q.includes('без пандуса');

  const wantsAccessible =
    q.includes('қолжетімді') ||
    q.includes('доступный') ||
    q.includes('доступные') ||
    q.includes('доступное');

  const categoryTerms: string[] = [];
  if (q.includes('пандус')) categoryTerms.push('пандус');
  if (q.includes('лифт') || q.includes('көтергіш')) {
    categoryTerms.push('лифт', 'көтергіш');
  }
  if (q.includes('дәретхана') || q.includes('туалет')) {
    categoryTerms.push('дәретхана', 'туалет');
  }
  if (q.includes('кіреберіс') || q.includes('вход')) {
    categoryTerms.push('кіреберіс', 'вход', 'безбарьер');
  }

  let filtered = places;

  if (wantsInaccessible) {
    filtered = filtered.filter(
      (place) => place.accessibility_status === 'inaccessible'
    );
  } else if (wantsAccessible) {
    filtered = filtered.filter(
      (place) => place.accessibility_status === 'accessible'
    );
  }

  if (categoryTerms.length > 0) {
    filtered = filtered.filter((place) => {
      const category = (place.category ?? '').toLowerCase();
      const description = (place.description ?? '').toLowerCase();
      return categoryTerms.some(
        (term) => category.includes(term) || description.includes(term)
      );
    });
  }

  if (filtered.length === 0) {
    return language === 'kk'
      ? 'Сұрағыңа сәйкес расталған орын табылмады. Картадан басқа санаттарды қарап көр немесе кейінірек қайта тексер.'
      : 'По твоему запросу не найдено подтверждённых мест. Попробуй посмотреть другие категории на карте или проверить позже.';
  }

  const shown = filtered.slice(0, 5);
  const list = shown
    .map((place, index) => {
      const status =
        place.accessibility_status === 'accessible'
          ? language === 'kk' ? 'Қолжетімді деп белгіленген' : 'Отмечено как доступное'
          : language === 'kk' ? 'Қолжетімсіз деп белгіленген' : 'Отмечено как недоступное';
      const description = place.description
        ? `\n${language === 'kk' ? 'Ақпарат' : 'Информация'}: ${place.description}`
        : '';
      return `${index + 1}. ${place.name}\n${language === 'kk' ? 'Мекенжайы' : 'Адрес'}: ${place.address}\n${language === 'kk' ? 'Санаты' : 'Категория'}: ${place.category}\n${language === 'kk' ? 'Мәртебесі' : 'Статус'}: ${status}${description}`;
    })
    .join('\n\n');

  return language === 'kk'
    ? `Qala Dosty картасындағы расталған орындар:\n\n${list}\n\nЕскерту: ақпарат картадағы деректерге негізделген. Бармас бұрын орынның қазіргі жағдайын нақтылап алған дұрыс.`
    : `Подтверждённые места на карте Qala Dosty:\n\n${list}\n\nПримечание: информация основана на данных карты. Перед посещением лучше уточнить актуальное состояние места.`;
}

export default function AssistantScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Сәлем! Мен Qala AI көмекшісімін. Қаладағы қолжетімді орта, қызметтер және Qala Dosty туралы сұрақтарыңа көмектесемін.',
    },
  ]);

  useEffect(() => {
    setMessages((previous) => {
      if (previous.length !== 1 || previous[0].role !== 'assistant') {
        return previous;
      }
      return [{
        role: 'assistant',
        content: kk
          ? 'Сәлем! Мен Qala AI көмекшісімін. Қаладағы қолжетімді орта, қызметтер және Qala Dosty туралы сұрақтарыңа көмектесемін.'
          : 'Привет! Я помощник Qala AI. Я помогу тебе с вопросами о доступной городской среде, услугах и возможностях Qala Dosty.',
      }];
    });
  }, [kk]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<SelectedImage | null>(null);

  const pickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          kk ? 'Рұқсат қажет' : 'Нужно разрешение',
          kk ? 'Фото таңдау үшін галереяға рұқсат бер.' : 'Разреши доступ к галерее, чтобы выбрать фото.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.65,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert(kk ? 'Қате' : 'Ошибка', kk ? 'Фотоны оқу мүмкін болмады.' : 'Не удалось прочитать фото.');
        return;
      }

      const mimeType = asset.mimeType || 'image/jpeg';
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        Alert.alert(kk ? 'Формат қолдау таппайды' : 'Формат не поддерживается', 'JPEG, PNG немесе WEBP таңда.');
        return;
      }

      setSelectedImage({ uri: asset.uri, base64: asset.base64, mimeType });
    } catch (error) {
      Alert.alert(kk ? 'Қате' : 'Ошибка', kk ? 'Фотоны таңдау мүмкін болмады.' : 'Не удалось выбрать фото.');
    }
  };

  // Қалған код осы жерде жалғасады

  const sendMessage = async (text?: string) => {
    const imageToSend = selectedImage;
    const typedQuestion = (text ?? input).trim();
    const question = typedQuestion || (imageToSend
      ? (kk ? 'Суреттегі қалалық инфрақұрылымның қолжетімділігін талда. Көрінетін белгілерді және анықталмаған тұстарды бөлек көрсет.' : 'Проанализируй доступность городской инфраструктуры на фото. Отдельно укажи видимые признаки и то, что нельзя определить.')
      : '');

    if ((!question && !imageToSend) || loading) return;
    if (question.length > 1000) return;

    // Пайдаланушы хабарламасын чатқа қосу
    setMessages((previous) => [
      ...previous,
      { role: 'user', content: imageToSend ? `${question}\n📷 ${kk ? 'Фото тіркелді' : 'Фото прикреплено'}` : question },
    ]);

    setInput('');
    setSelectedImage(null);
    setLoading(true);

    try {
      // Алдымен картадағы расталған орындарды іздеу
      const placesReply = imageToSend ? null : await getPlacesReply(question, language);
      let reply: string;

      if (placesReply !== null) {
        // Нақты орындар тек Supabase-тегі расталған деректерден алынады
        reply = placesReply;
      } else {
        // Қалған сұрақтарға Supabase Edge Function арқылы Gemini жауап береді
        // If image attached, use ai-scan; otherwise use ai-chat
        let data: any, error: any;
        if (imageToSend) {
          ({ data, error } = await supabase.functions.invoke('ai-scan', {
            body: {
              base64: imageToSend.base64,
              mime_type: imageToSend.mimeType,
              language,
            },
          }));
          // Convert scan result to a readable message
          if (data && data.valid !== false) {
            const statusLabel = data.accessibility_status === 'accessible'
              ? (language === 'kk' ? 'Қолжетімді' : 'Доступно')
              : data.accessibility_status === 'partial'
              ? (language === 'kk' ? 'Ішінара қолжетімді' : 'Частично доступно')
              : (language === 'kk' ? 'Қолжетімсіз' : 'Недоступно');
            const recs = (data.recommendations ?? []).map((r: string, i: number) => `${i+1}. ${r}`).join('\n');
            data = {
              reply: language === 'kk'
                ? `📊 Талдау нәтижесі:\n\nБалл: ${data.accessibility_score}/100 — ${statusLabel}\n\n${recs ? '💡 Ұсынымдар:\n' + recs : ''}`
                : `📊 Результат анализа:\n\nБалл: ${data.accessibility_score}/100 — ${statusLabel}\n\n${recs ? '💡 Рекомендации:\n' + recs : ''}`,
            };
          } else if (data && data.valid === false) {
            data = { reply: data.reason ?? (language === 'kk' ? 'Сурет танылмады.' : 'Изображение не распознано.') };
          }
        } else {
          ({ data, error } = await supabase.functions.invoke('ai-chat', {
            body: {
              question,
              language,
              history: messages.slice(-10).map((message) => ({
                role: message.role,
                content: message.content,
              })),
            },
          }));
        }

        if (error) {
          throw error;
        }

        if (!data || typeof data.reply !== 'string' || !data.reply.trim()) {
          throw new Error('AI returned an empty or invalid response');
        }

        reply = data.reply.trim();
      }

      setMessages((previous) => [
        ...previous,
        { role: 'assistant', content: reply },
      ]);
    } catch {
      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          content: kk
            ? 'AI көмекшісіне қосылу мүмкін болмады. Интернет байланысын тексеріп, қайта көрші.'
            : 'Не удалось подключиться к AI. Проверь интернет и попробуй ещё раз.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={styles.back}
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>

          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle}>Qala AI</Text>
            <Text style={styles.headerSubtitle}>
              {kk ? 'СЕНІҢ ҚАЛАЛЫҚ КӨМЕКШІҢ' : 'ТВОЙ ГОРОДСКОЙ ПОМОЩНИК'}
            </Text>
          </View>

          <View style={styles.aiIcon}>
            <Text style={styles.aiIconText}>Q</Text>
          </View>
        </View>

        <ScrollView
          style={styles.chat}
          contentContainerStyle={styles.chatContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              {kk ? 'Qala AI жасанды интеллект арқылы сұрақтарға жауап береді және картадағы расталған орындарды іздейді.' : 'Qala AI отвечает на вопросы с помощью искусственного интеллекта и ищет подтверждённые места на карте.'}
            </Text>
          </View>

          {messages.map((message, index) => (
            <View
              key={index}
              style={[
                styles.message,
                message.role === 'user'
                  ? styles.userMessage
                  : styles.aiMessage,
              ]}
            >
              <Text
                style={[
                  styles.messageText,
                  message.role === 'user' &&
                    styles.userMessageText,
                ]}
              >
                {message.content}
              </Text>
            </View>
          ))}

          {loading && (
            <View style={styles.loading}>
              <ActivityIndicator color={ACCENT} />
              <Text style={styles.loadingText}>
                {kk ? 'Qala AI жауап дайындауда...' : 'Qala AI готовит ответ...'}
              </Text>
            </View>
          )}

          {messages.length === 1 && (
            <View style={styles.suggestions}>
              <Text style={styles.suggestionTitle}>
                {kk ? 'Мыналардан баста:' : 'Попробуй спросить:'}
              </Text>

              {(kk ? suggestionsKK : suggestionsRU).map((item) => (
                <Pressable
                  key={item}
                  style={styles.suggestion}
                  onPress={() => sendMessage(item)}
                  disabled={loading}
                >
                  <Text style={styles.suggestionText}>
                    {item}
                  </Text>
                  <Text style={styles.suggestionArrow}>›</Text>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>

        <View style={styles.inputArea}>
          {selectedImage && (
            <View style={styles.imagePreviewWrap}>
              <Image source={{ uri: selectedImage.uri }} style={styles.imagePreview} />
              <Pressable onPress={() => setSelectedImage(null)} style={styles.removeImageButton}>
                <Text style={styles.removeImageText}>×</Text>
              </Pressable>
            </View>
          )}
          <Pressable
            style={styles.attachButton}
            onPress={pickImage}
            disabled={loading}
          >
            <Text style={styles.attachText}>＋</Text>
          </Pressable>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={kk ? 'Сұрағыңды жаз...' : 'Напиши свой вопрос...'}
            placeholderTextColor="#91A098"
            multiline
            maxLength={1000}
          />

          <Pressable
            style={[
              styles.sendButton,
              (loading || (!input.trim() && !selectedImage)) && styles.disabledButton,
            ]}
            onPress={() => sendMessage()}
            disabled={loading || (!input.trim() && !selectedImage)}
          >
            <Text style={styles.sendText}>↑</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    backgroundColor: SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  back: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backText: {
    color: ACCENT,
    fontSize: 34,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 10,
  },
  headerTitle: {
    color: TEXT,
    fontSize: 19,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: MUTED,
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 3,
  },
  aiIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: GREEN,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiIconText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  chat: {
    flex: 1,
  },
  chatContent: {
    padding: 17,
    paddingBottom: 25,
  },
  notice: {
    backgroundColor: SURFACE,
    padding: 12,
    borderRadius: 12,
    marginBottom: 20,
  },
  noticeText: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 17,
  },
  message: {
    maxWidth: '88%',
    padding: 14,
    borderRadius: 17,
    marginBottom: 12,
  },
  aiMessage: {
    alignSelf: 'flex-start',
    backgroundColor: SURFACE,
    borderBottomLeftRadius: 5,
  },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: GREEN,
    borderBottomRightRadius: 5,
  },
  messageText: {
    color: TEXT,
    fontSize: 14,
    lineHeight: 21,
  },
  userMessageText: {
    color: '#FFFFFF',
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
  },
  loadingText: {
    color: MUTED,
    fontSize: 12,
  },
  suggestions: {
    marginTop: 20,
    gap: 9,
  },
  suggestionTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 14,
    marginBottom: 3,
  },
  suggestion: {
    backgroundColor: SURFACE,
    borderRadius: 13,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  suggestionText: {
    flex: 1,
    color: TEXT,
    fontSize: 12,
  },
  suggestionArrow: {
    color: ACCENT,
    fontSize: 22,
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 9,
    backgroundColor: SURFACE,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  imagePreviewWrap: {
    position: 'absolute',
    bottom: 66,
    left: 14,
    backgroundColor: SURFACE,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  imagePreview: {
    width: 58,
    height: 58,
    borderRadius: 8,
  },
  removeImageButton: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TEXT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeImageText: {
    color: '#FFFFFF',
    fontSize: 17,
    lineHeight: 20,
  },
  attachButton: {
    width: 42,
    height: 45,
    borderRadius: 14,
    backgroundColor: SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BORDER,
  },
  attachText: {
    color: ACCENT,
    fontSize: 26,
    fontWeight: '600',
  },
  input: {
    flex: 1,
    minHeight: 45,
    maxHeight: 100,
    backgroundColor: BG,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: TEXT,
    fontSize: 14,
  },
  sendButton: {
    width: 45,
    height: 45,
    borderRadius: 100,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  sendText: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '700',
  },
});
