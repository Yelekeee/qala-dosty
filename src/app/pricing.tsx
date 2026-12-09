import { useLanguage } from '@/context/LanguageContext';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
const ERROR   = '#F87171';

/* ── ИП details (hardcoded for invoice / QR) ── */
const IP = {
  name:    'ИП «Зарип Проект»',
  bin:     '720929402142',
  iik:     'KZ16722C000012900093',
  bank:    'АО "Kaspi Bank"',
  phone:   '+7 705 477 81 12',
  phoneRaw:'77054778112',
  email:   'urazalieva72@bk.ru',
  address: 'РК, 050030, г.Алматы, район Алатау, Мкр. Шанырак, Жанкожа батыра 220/6',
  director:'Уразалиева Г. З.',
};

type Plan = {
  id: string;
  code: string;
  name_kk: string;
  name_ru: string;
  price_kzt: number;
  period: string;
  features: string[];
};

type Step = 'choose' | 'userinfo' | 'paymethod' | 'kaspiqr' | 'invoice' | 'cardpay' | 'done';
type PayMethod = 'kaspi' | 'invoice' | 'card';

const FALLBACK_PLANS: Plan[] = [
  {
    id: 'free', code: 'free',
    name_kk: 'Тегін', name_ru: 'Бесплатно',
    price_kzt: 0, period: 'forever',
    features: ['Карта қолжетімді орындар', 'AI сканер (5 / ай)', 'Маршруттар'],
  },
  {
    id: 'business', code: 'business',
    name_kk: 'Бизнес', name_ru: 'Бизнес',
    price_kzt: 4900, period: 'month',
    features: ['Шексіз AI сканер', 'Орындарды басқару', 'Аналитика', 'Басымдықты модерация'],
  },
  {
    id: 'pro', code: 'pro',
    name_kk: 'Pro', name_ru: 'Pro',
    price_kzt: 29900, period: 'once',
    features: ['Бизнес мүмкіндіктері', 'API қолжетімдігі', 'Арнайы интеграция', 'Менеджер'],
  },
];

function formatCardNumber(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiry(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return digits.slice(0, 2) + '/' + digits.slice(2);
  return digits;
}

function invoiceNumber(id: string | null) {
  const d = new Date();
  const yy = d.getFullYear().toString().slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const tail = id ? id.slice(-4).toUpperCase() : Math.floor(Math.random() * 9000 + 1000).toString();
  return `ЗП-${yy}${mm}-${tail}`;
}

function todayStr() {
  const d = new Date();
  return `${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')}.${d.getFullYear()}`;
}

export default function PricingScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  const [plans, setPlans]       = useState<Plan[]>([]);
  const [loading, setLoading]   = useState(true);
  const [selected, setSelected] = useState<Plan | null>(null);
  const [step, setStep]         = useState<Step>('choose');
  const [payMethod, setPayMethod] = useState<PayMethod>('kaspi');
  const [submitting, setSubmitting] = useState(false);
  const [paymentId, setPaymentId]   = useState<string | null>(null);
  const [errorMsg, setErrorMsg]     = useState('');

  /* — User info fields — */
  const [firstName,  setFirstName]  = useState('');
  const [lastName,   setLastName]   = useState('');
  const [patronymic, setPatronymic] = useState('');
  const [city,       setCity]       = useState('');
  const [phone,      setPhone]      = useState('');

  /* — Card fields — */
  const [cardNumber, setCardNumber] = useState('');
  const [expiry,     setExpiry]     = useState('');
  const [cvc,        setCvc]        = useState('');
  const [cardName,   setCardName]   = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from('plans').select('*').order('price_kzt');
        const all = (data ?? []) as Plan[];
        const mapped = all.map((p) => ({
          ...p,
          features: Array.isArray(p.features) ? p.features : JSON.parse(String(p.features ?? '[]')),
        }));
        setPlans(mapped.length > 0 ? mapped : FALLBACK_PLANS);
      } catch {
        setPlans(FALLBACK_PLANS);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function alertMsg(msg: string) {
    if (Platform.OS === 'web') { window.alert(msg); return; }
    const { Alert } = require('react-native');
    Alert.alert('', msg);
  }

  async function startPayment(plan: Plan) {
    if (plan.price_kzt === 0) {
      alertMsg(kk ? 'Сен қазірдің өзінде тегін жоспарды пайдаланасың.' : 'Ты уже используешь бесплатный план.');
      return;
    }
    let user: { id: string } | null = null;
    try {
      const r = await Promise.race([
        supabase.auth.getSession(),
        new Promise<null>((res) => setTimeout(() => res(null), 2000)),
      ]);
      user = (r as any)?.data?.session?.user ?? null;
    } catch { /* guest */ }

    if (!user) {
      const go = Platform.OS === 'web'
        ? window.confirm(kk ? 'Алдымен тіркел немесе кір. Кіру бетіне өту?' : 'Сначала войди. Перейти на страницу входа?')
        : true;
      if (go) router.navigate('/auth' as any);
      return;
    }
    setSelected(plan);
    setErrorMsg('');
    setFirstName(''); setLastName(''); setPatronymic('');
    setCity(''); setPhone('');
    setCardNumber(''); setExpiry(''); setCvc(''); setCardName('');
    setStep('userinfo');
  }

  function submitUserInfo() {
    setErrorMsg('');
    if (!firstName.trim() || !lastName.trim() || !patronymic.trim() || !city.trim() || !phone.trim()) {
      setErrorMsg(kk ? 'Барлық өрістерді толтыр.' : 'Заполни все поля.');
      return;
    }
    if (phone.trim().replace(/\D/g, '').length < 10) {
      setErrorMsg(kk ? 'Телефон нөмірін тексер.' : 'Проверь номер телефона.');
      return;
    }
    setStep('paymethod');
  }

  /* Save a pending payment record (used by Kaspi + Invoice paths) */
  async function savePaymentRecord(method: PayMethod): Promise<string | null> {
    try {
      const r = await Promise.race([
        supabase.auth.getSession(),
        new Promise<null>((res) => setTimeout(() => res(null), 2000)),
      ]);
      const user = (r as any)?.data?.session?.user ?? null;
      if (user && selected) {
        const { data: planRow } = await supabase.from('plans').select('id').eq('code', selected.code).maybeSingle();
        const { data: payment } = await supabase
          .from('payments')
          .insert({
            user_id: user.id,
            plan_id: planRow?.id,
            amount_kzt: selected.price_kzt,
            status: 'pending',
            method,
            payer_phone: phone.trim(),
            payer_name: `${lastName.trim()} ${firstName.trim()} ${patronymic.trim()}`,
          })
          .select('id')
          .single();
        return payment?.id ?? null;
      }
    } catch { /* ignore */ }
    return null;
  }

  async function chooseKaspi() {
    setSubmitting(true);
    const id = await savePaymentRecord('kaspi');
    setPaymentId(id);
    setSubmitting(false);
    setStep('kaspiqr');
  }

  async function chooseInvoice() {
    setSubmitting(true);
    const id = await savePaymentRecord('invoice');
    setPaymentId(id);
    setSubmitting(false);
    setStep('invoice');
  }

  async function submitPayment() {
    setErrorMsg('');
    const rawCard = cardNumber.replace(/\s/g, '');
    if (rawCard.length < 16) { setErrorMsg(kk ? 'Карта нөмірін толық енгіз.' : 'Введи полный номер карты.'); return; }
    if (expiry.length < 5)   { setErrorMsg(kk ? 'Жарамдылық мерзімін енгіз.' : 'Введи срок действия.'); return; }
    if (cvc.length < 3)      { setErrorMsg(kk ? 'CVC кодын енгіз.' : 'Введи CVC код.'); return; }
    if (!cardName.trim())    { setErrorMsg(kk ? 'Карта иесінің атын енгіз.' : 'Введи имя владельца карты.'); return; }

    setSubmitting(true);
    try {
      const id = await savePaymentRecord('card');
      setPaymentId(id);
      setStep('done');
    } catch {
      setErrorMsg(kk ? 'Төлем кезінде қате шықты. Қайталап көр.' : 'Ошибка при оплате. Попробуй снова.');
    } finally {
      setSubmitting(false);
    }
  }

  /* ── Loading ── */
  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={ACCENT} />
      </SafeAreaView>
    );
  }

  /* ── Done ── */
  if (step === 'done' && selected) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.doneWrap}>
          <View style={styles.doneIcon}>
            <Text style={styles.doneIconText}>✓</Text>
          </View>
          <Text style={styles.doneTitle}>
            {kk ? 'Өтінім қабылданды!' : 'Заявка принята!'}
          </Text>
          <Text style={styles.doneSub}>
            {kk
              ? `«${selected.name_kk}» жазылымы белсенделуде. Тексеру 1–24 сағат алады.`
              : `Подписка «${selected.name_ru}» активируется. Проверка занимает 1–24 часа.`}
          </Text>

          <View style={styles.receiptBox}>
            <Row label={kk ? 'Жоспар' : 'Тариф'}        value={kk ? selected.name_kk : selected.name_ru} />
            <Row label={kk ? 'Сома' : 'Сумма'}           value={`${selected.price_kzt.toLocaleString()} ₸`} accent />
            <Row label={kk ? 'Телефон' : 'Телефон'}      value={phone} />
            <Row label={kk ? 'Аты-жөні' : 'ФИО'}        value={`${lastName} ${firstName} ${patronymic}`} last />
          </View>

          <Pressable style={styles.primaryBtn} onPress={() => setStep('choose')}>
            <Text style={styles.primaryBtnText}>{kk ? 'Артқа' : 'Назад'}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  /* ── User info form ── */
  if (step === 'userinfo' && selected) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setStep('choose')} style={styles.backBtn}>
            <Text style={styles.backText}>← {kk ? 'Артқа' : 'Назад'}</Text>
          </Pressable>

          <Text style={styles.stepLabel}>1 / 3</Text>
          <Text style={styles.payName}>{kk ? 'Дербес деректер' : 'Личные данные'}</Text>
          <Text style={styles.stepSub}>
            {kk ? 'Төлем растауы үшін қажет.' : 'Необходимо для подтверждения платежа.'}
          </Text>

          <View style={styles.form}>
            <Field label={kk ? 'Аты *' : 'Имя *'}
              value={firstName} onChange={setFirstName}
              placeholder={kk ? 'Арман' : 'Арман'} />
            <Field label={kk ? 'Тегі *' : 'Фамилия *'}
              value={lastName} onChange={setLastName}
              placeholder={kk ? 'Сейітов' : 'Сейтов'} />
            <Field label={kk ? 'Әкесінің аты *' : 'Отчество *'}
              value={patronymic} onChange={setPatronymic}
              placeholder={kk ? 'Болатұлы' : 'Болатович'} />
            <Field label={kk ? 'Қала *' : 'Город *'}
              value={city} onChange={setCity}
              placeholder="Алматы" />
            <Field label={kk ? 'Телефон нөмірі *' : 'Номер телефона *'}
              value={phone} onChange={setPhone}
              placeholder="+7 777 000 00 00"
              keyboardType="phone-pad" />
          </View>

          {!!errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <Pressable style={styles.primaryBtn} onPress={submitUserInfo}>
            <Text style={styles.primaryBtnText}>{kk ? 'Жалғастыру →' : 'Продолжить →'}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ── Payment method selection ── */
  if (step === 'paymethod' && selected) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setStep('userinfo')} style={styles.backBtn}>
            <Text style={styles.backText}>← {kk ? 'Артқа' : 'Назад'}</Text>
          </Pressable>

          <Text style={styles.stepLabel}>2 / 3</Text>
          <Text style={styles.payName}>{kk ? 'Төлем тәсілі' : 'Способ оплаты'}</Text>
          <Text style={styles.stepSub}>
            {kk ? 'Ыңғайлы тәсілді таңда.' : 'Выбери удобный способ.'}
          </Text>

          {/* Amount pill */}
          <View style={styles.amountPill}>
            <Text style={styles.amountLabel}>{kk ? 'Төлем сомасы' : 'Сумма к оплате'}</Text>
            <Text style={styles.amountValue}>{selected.price_kzt.toLocaleString()} ₸</Text>
          </View>

          <View style={styles.methodList}>
            {/* Kaspi */}
            <Pressable
              style={[styles.methodCard, payMethod === 'kaspi' && styles.methodCardActive]}
              onPress={() => setPayMethod('kaspi')}
            >
              <View style={styles.methodIcon}>
                <Text style={styles.methodIconText}>📱</Text>
              </View>
              <View style={styles.methodBody}>
                <Text style={styles.methodTitle}>
                  {kk ? 'Kaspi Gold / QR' : 'Kaspi Gold / QR'}
                </Text>
                <Text style={styles.methodDesc}>
                  {kk ? 'Kaspi қосымшасы арқылы аудару' : 'Перевод через приложение Kaspi'}
                </Text>
              </View>
              <View style={[styles.methodRadio, payMethod === 'kaspi' && styles.methodRadioActive]}>
                {payMethod === 'kaspi' && <View style={styles.methodRadioDot} />}
              </View>
            </Pressable>

            {/* Invoice */}
            <Pressable
              style={[styles.methodCard, payMethod === 'invoice' && styles.methodCardActive]}
              onPress={() => setPayMethod('invoice')}
            >
              <View style={styles.methodIcon}>
                <Text style={styles.methodIconText}>🧾</Text>
              </View>
              <View style={styles.methodBody}>
                <Text style={styles.methodTitle}>
                  {kk ? 'Есеп-шот (Счет на оплату)' : 'Счет на оплату'}
                </Text>
                <Text style={styles.methodDesc}>
                  {kk ? 'Банктік аудару үшін ресми есеп-шот' : 'Официальный счёт для банковского перевода'}
                </Text>
              </View>
              <View style={[styles.methodRadio, payMethod === 'invoice' && styles.methodRadioActive]}>
                {payMethod === 'invoice' && <View style={styles.methodRadioDot} />}
              </View>
            </Pressable>

            {/* Card */}
            <Pressable
              style={[styles.methodCard, payMethod === 'card' && styles.methodCardActive]}
              onPress={() => setPayMethod('card')}
            >
              <View style={styles.methodIcon}>
                <Text style={styles.methodIconText}>💳</Text>
              </View>
              <View style={styles.methodBody}>
                <Text style={styles.methodTitle}>
                  {kk ? 'Банк картасы' : 'Банковская карта'}
                </Text>
                <Text style={styles.methodDesc}>
                  {kk ? 'Карта деректерін енгіз' : 'Введи данные карты'}
                </Text>
              </View>
              <View style={[styles.methodRadio, payMethod === 'card' && styles.methodRadioActive]}>
                {payMethod === 'card' && <View style={styles.methodRadioDot} />}
              </View>
            </Pressable>
          </View>

          <Pressable
            style={[styles.primaryBtn, submitting && { opacity: 0.5 }]}
            disabled={submitting}
            onPress={() => {
              if (payMethod === 'kaspi')   chooseKaspi();
              else if (payMethod === 'invoice') chooseInvoice();
              else setStep('cardpay');
            }}
          >
            {submitting
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.primaryBtnText}>{kk ? 'Жалғастыру →' : 'Продолжить →'}</Text>
            }
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ── Kaspi QR ── */
  if (step === 'kaspiqr' && selected) {
    const qrData = encodeURIComponent(
      `Kaspi Gold: ${IP.phone}\nИП Зарип Проект\nСумма: ${selected.price_kzt.toLocaleString()} ₸\nТариф: ${kk ? selected.name_kk : selected.name_ru}`
    );
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=12&data=${qrData}`;

    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setStep('paymethod')} style={styles.backBtn}>
            <Text style={styles.backText}>← {kk ? 'Артқа' : 'Назад'}</Text>
          </Pressable>

          <Text style={styles.stepLabel}>3 / 3</Text>
          <Text style={styles.payName}>Kaspi Gold</Text>
          <Text style={styles.stepSub}>
            {kk
              ? 'QR кодын сканерлеңіз немесе телефон нөміріне аударыңыз.'
              : 'Отсканируй QR-код или переведи на номер телефона.'}
          </Text>

          {/* QR code */}
          <View style={styles.qrBox}>
            <Image
              source={{ uri: qrUrl }}
              style={styles.qrImage}
              resizeMode="contain"
            />
            <Text style={styles.qrHint}>
              {kk ? 'Kaspi қосымшасымен сканерлеңіз' : 'Сканируй приложением Kaspi'}
            </Text>
          </View>

          {/* Payment details */}
          <View style={styles.kaspiBox}>
            <Text style={styles.kaspiBoxTitle}>
              {kk ? 'Аударым деректері' : 'Реквизиты для перевода'}
            </Text>
            <KaspiRow label={kk ? 'Алушы' : 'Получатель'} value={IP.name} />
            <KaspiRow label={kk ? 'Телефон (Kaspi Gold)' : 'Телефон (Kaspi Gold)'} value={IP.phone} highlight />
            <KaspiRow label={kk ? 'ИИК (банктік аудару)' : 'ИИК (банк. перевод)'} value={IP.iik} />
            <KaspiRow label={kk ? 'Банк' : 'Банк'} value={IP.bank} />
            <KaspiRow label={kk ? 'БИН/ИИН' : 'БИН/ИИН'} value={IP.bin} />
            <KaspiRow label={kk ? 'Сома' : 'Сумма'} value={`${selected.price_kzt.toLocaleString()} ₸`} highlight />
            <KaspiRow label={kk ? 'Мақсаты' : 'Назначение'} value={`${kk ? selected.name_kk : selected.name_ru} — Qala Dosty`} last />
          </View>

          <View style={styles.infoNote}>
            <Text style={styles.infoNoteText}>
              {kk
                ? 'Аударымды жасағаннан кейін, әкімші 1–24 сағат ішінде жазылымды белсендіреді.'
                : 'После перевода администратор активирует подписку в течение 1–24 часов.'}
            </Text>
          </View>

          <Pressable style={styles.primaryBtn} onPress={() => setStep('done')}>
            <Text style={styles.primaryBtnText}>
              {kk ? 'Аудардым ✓' : 'Я перевёл ✓'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ── Invoice (Счет на оплату) ── */
  if (step === 'invoice' && selected) {
    const invNum = invoiceNumber(paymentId);
    const today  = todayStr();
    const buyerName = `${lastName} ${firstName} ${patronymic}`.trim();

    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setStep('paymethod')} style={styles.backBtn}>
            <Text style={styles.backText}>← {kk ? 'Артқа' : 'Назад'}</Text>
          </Pressable>

          <Text style={styles.stepLabel}>3 / 3</Text>
          <Text style={styles.payName}>{kk ? 'Есеп-шот' : 'Счёт на оплату'}</Text>
          <Text style={styles.stepSub}>
            {kk
              ? 'Скриншот немесе PDF ретінде сақтаңыз.'
              : 'Сохрани скриншот или PDF для оплаты.'}
          </Text>

          {/* Invoice document */}
          <View style={styles.invoiceDoc}>
            {/* Header */}
            <View style={styles.invoiceHeader}>
              <View style={styles.invoiceLogoBox}>
                <Text style={styles.invoiceLogoText}>ЗП</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.invoiceTitle}>{IP.name}</Text>
                <Text style={styles.invoiceMeta}>БИН: {IP.bin}</Text>
              </View>
            </View>

            <View style={styles.invoiceDivider} />

            {/* Invoice number & date */}
            <View style={styles.invoiceRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.invoiceFieldLabel}>{kk ? 'Есеп-шот №' : 'Счёт №'}</Text>
                <Text style={styles.invoiceFieldValue}>{invNum}</Text>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={styles.invoiceFieldLabel}>{kk ? 'Күні' : 'Дата'}</Text>
                <Text style={styles.invoiceFieldValue}>{today}</Text>
              </View>
            </View>

            <View style={styles.invoiceDivider} />

            {/* Seller */}
            <Text style={styles.invoiceSectionLabel}>{kk ? 'Жеткізуші' : 'Поставщик'}</Text>
            <InvLine label={kk ? 'Атауы' : 'Наименование'}  value={IP.name} />
            <InvLine label="БИН/ИИН"  value={IP.bin} />
            <InvLine label="ИИК"       value={IP.iik} />
            <InvLine label={kk ? 'Банк' : 'Банк'}           value={IP.bank} />
            <InvLine label={kk ? 'Телефон' : 'Телефон'}     value={IP.phone} />
            <InvLine label={kk ? 'Мекенжай' : 'Адрес'}      value={IP.address} />

            <View style={styles.invoiceDivider} />

            {/* Buyer */}
            <Text style={styles.invoiceSectionLabel}>{kk ? 'Төлеуші' : 'Плательщик'}</Text>
            <InvLine label={kk ? 'Аты-жөні' : 'ФИО'}        value={buyerName} />
            <InvLine label={kk ? 'Телефон' : 'Телефон'}     value={phone} />
            <InvLine label={kk ? 'Қала' : 'Город'}          value={city} />

            <View style={styles.invoiceDivider} />

            {/* Services table */}
            <Text style={styles.invoiceSectionLabel}>{kk ? 'Қызмет' : 'Услуга'}</Text>
            <View style={styles.invoiceTableHead}>
              <Text style={[styles.invoiceThCell, { flex: 3 }]}>{kk ? 'Атауы' : 'Наименование'}</Text>
              <Text style={[styles.invoiceThCell, { flex: 1, textAlign: 'right' }]}>{kk ? 'Саны' : 'Кол-во'}</Text>
              <Text style={[styles.invoiceThCell, { flex: 2, textAlign: 'right' }]}>{kk ? 'Сома' : 'Сумма'}</Text>
            </View>
            <View style={styles.invoiceTableRow}>
              <Text style={[styles.invoiceTdCell, { flex: 3 }]}>
                {`Qala Dosty — ${kk ? selected.name_kk : selected.name_ru}`}
              </Text>
              <Text style={[styles.invoiceTdCell, { flex: 1, textAlign: 'right' }]}>1</Text>
              <Text style={[styles.invoiceTdCell, { flex: 2, textAlign: 'right', fontWeight: '700' }]}>
                {`${selected.price_kzt.toLocaleString()} ₸`}
              </Text>
            </View>

            {/* Total */}
            <View style={styles.invoiceTotalRow}>
              <Text style={styles.invoiceTotalLabel}>{kk ? 'Барлығы:' : 'Итого:'}</Text>
              <Text style={styles.invoiceTotalValue}>{selected.price_kzt.toLocaleString()} ₸</Text>
            </View>

            <View style={styles.invoiceDivider} />

            {/* Signature */}
            <View style={styles.invoiceSignRow}>
              <Text style={styles.invoiceSignLabel}>
                {kk ? 'Директор / Басшы:' : 'Директор / Руководитель:'}
              </Text>
              <Text style={styles.invoiceSignName}>{IP.director}</Text>
            </View>
          </View>

          <View style={styles.infoNote}>
            <Text style={styles.infoNoteText}>
              {kk
                ? 'Есеп-шотты скриншот ретінде сақтаңыз. Төлемнен кейін 1–24 сағат ішінде жазылым белсенделеді.'
                : 'Сохрани счёт как скриншот. Подписка активируется в течение 1–24 часов после оплаты.'}
            </Text>
          </View>

          <Pressable style={styles.primaryBtn} onPress={() => setStep('done')}>
            <Text style={styles.primaryBtnText}>
              {kk ? 'Төледім ✓' : 'Я оплатил ✓'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ── Card payment form ── */
  if (step === 'cardpay' && selected) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setStep('paymethod')} style={styles.backBtn}>
            <Text style={styles.backText}>← {kk ? 'Артқа' : 'Назад'}</Text>
          </Pressable>

          <Text style={styles.stepLabel}>3 / 3</Text>
          <Text style={styles.payName}>{kk ? 'Төлем картасы' : 'Платёжная карта'}</Text>

          {/* Amount pill */}
          <View style={styles.amountPill}>
            <Text style={styles.amountLabel}>{kk ? 'Төлем сомасы' : 'Сумма к оплате'}</Text>
            <Text style={styles.amountValue}>{selected.price_kzt.toLocaleString()} ₸</Text>
          </View>

          {/* Card visual */}
          <View style={styles.cardVisual}>
            <View style={styles.cardChip} />
            <Text style={styles.cardVisualNumber}>
              {cardNumber || '•••• •••• •••• ••••'}
            </Text>
            <View style={styles.cardVisualRow}>
              <View>
                <Text style={styles.cardVisualLabel}>{kk ? 'МЕРЗІМІ' : 'СРОК'}</Text>
                <Text style={styles.cardVisualValue}>{expiry || 'MM/YY'}</Text>
              </View>
              <View style={styles.cardBrands}>
                <View style={[styles.brandCircle, { backgroundColor: '#EB001B' }]} />
                <View style={[styles.brandCircle, { backgroundColor: '#F79E1B', marginLeft: -10 }]} />
              </View>
            </View>
          </View>

          <View style={styles.form}>
            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{kk ? 'Карта нөмірі' : 'Номер карты'}</Text>
              <TextInput
                style={styles.input}
                placeholder="0000 0000 0000 0000"
                placeholderTextColor={DIM}
                value={cardNumber}
                onChangeText={(t) => setCardNumber(formatCardNumber(t))}
                keyboardType="numeric"
                maxLength={19}
              />
            </View>

            <View style={styles.row2}>
              <View style={[styles.fieldWrap, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>{kk ? 'Мерзімі' : 'Срок действия'}</Text>
                <TextInput
                  style={styles.input}
                  placeholder="MM/YY"
                  placeholderTextColor={DIM}
                  value={expiry}
                  onChangeText={(t) => setExpiry(formatExpiry(t))}
                  keyboardType="numeric"
                  maxLength={5}
                />
              </View>
              <View style={[styles.fieldWrap, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>CVC</Text>
                <TextInput
                  style={styles.input}
                  placeholder="•••"
                  placeholderTextColor={DIM}
                  value={cvc}
                  onChangeText={(t) => setCvc(t.replace(/\D/g,'').slice(0,3))}
                  keyboardType="numeric"
                  maxLength={3}
                  secureTextEntry
                />
              </View>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{kk ? 'Карта иесінің аты' : 'Имя на карте'}</Text>
              <TextInput
                style={styles.input}
                placeholder="ARMAN SEITOV"
                placeholderTextColor={DIM}
                value={cardName}
                onChangeText={(t) => setCardName(t.toUpperCase())}
                autoCapitalize="characters"
              />
            </View>
          </View>

          {!!errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <Pressable
            style={[styles.payNowBtn, submitting && { opacity: 0.5 }]}
            onPress={submitPayment}
            disabled={submitting}
          >
            {submitting
              ? <ActivityIndicator color="#000" />
              : <Text style={styles.payNowText}>
                  {kk ? `${selected.price_kzt.toLocaleString()} ₸ төлеу` : `Оплатить ${selected.price_kzt.toLocaleString()} ₸`}
                </Text>
            }
          </Pressable>

          <View style={styles.secureRow}>
            <Text style={styles.secureText}>🔒 {kk ? 'Қауіпсіз төлем' : 'Безопасный платёж'}</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ── Plans list ── */
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>{kk ? 'Жазылымдар' : 'Подписки'}</Text>
        <Text style={styles.pageSub}>{kk ? 'Бизнес мүмкіндіктерді аш' : 'Открой бизнес-возможности'}</Text>

        <View style={styles.planList}>
          {plans.map((plan) => {
            const isPopular = plan.code === 'business';
            const isFree    = plan.price_kzt === 0;
            return (
              <Pressable
                key={plan.id}
                style={({ pressed }) => [
                  styles.planCard,
                  isPopular && styles.planCardPopular,
                  pressed && { opacity: 0.85 },
                ]}
                onPress={() => startPayment(plan)}
              >
                <View style={styles.planHeader}>
                  <View>
                    <Text style={styles.planName}>{kk ? plan.name_kk : plan.name_ru}</Text>
                    <View style={styles.priceRow}>
                      <Text style={[styles.planPrice, isFree && { color: MUTED }]}>
                        {isFree ? (kk ? 'Тегін' : 'Бесплатно') : `${plan.price_kzt.toLocaleString()} ₸`}
                      </Text>
                      {!isFree && (
                        <Text style={styles.planPeriod}>
                          {' '}/ {plan.period === 'month' ? (kk ? 'ай' : 'мес') : (kk ? 'бір рет' : 'разово')}
                        </Text>
                      )}
                    </View>
                  </View>
                  {isPopular && (
                    <View style={styles.popularBadge}>
                      <Text style={styles.popularText}>{kk ? 'Танымал' : 'Популярный'}</Text>
                    </View>
                  )}
                </View>

                <View style={styles.featureList}>
                  {plan.features.map((f, fi) => (
                    <View key={fi} style={styles.featureRow}>
                      <Text style={styles.checkmark}>✓</Text>
                      <Text style={styles.featureText}>{f}</Text>
                    </View>
                  ))}
                </View>

                {!isFree && (
                  <View style={[styles.payBtn, isPopular && styles.payBtnPopular]}>
                    <Text style={[styles.payBtnText, isPopular && styles.payBtnTextPopular]}>
                      {kk ? 'Төлеу →' : 'Оплатить →'}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ── Small helpers ── */
function Field({ label, value, onChange, placeholder, keyboardType }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboardType?: any;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={DIM}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType ?? 'default'}
      />
    </View>
  );
}

function Row({ label, value, accent = false, last = false }: {
  label: string; value: string; accent?: boolean; last?: boolean;
}) {
  return (
    <View style={[styles.receiptRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.receiptLabel}>{label}</Text>
      <Text style={[styles.receiptValue, accent && { color: ACCENT, fontWeight: '800' }]}>{value}</Text>
    </View>
  );
}

function KaspiRow({ label, value, highlight = false, last = false }: {
  label: string; value: string; highlight?: boolean; last?: boolean;
}) {
  return (
    <View style={[styles.kaspiRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.kaspiRowLabel}>{label}</Text>
      <Text style={[styles.kaspiRowValue, highlight && { color: GREEN, fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

function InvLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.invLine}>
      <Text style={styles.invLineLabel}>{label}:</Text>
      <Text style={styles.invLineValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: BG },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },
  content: { padding: 20, paddingBottom: 48, maxWidth: 480, alignSelf: 'center', width: '100%' as any },

  pageTitle: { color: TEXT, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 4 },
  pageSub:   { color: MUTED, fontSize: 14, marginBottom: 24 },

  /* Plans */
  planList: { gap: 12 },
  planCard: {
    backgroundColor: SURFACE, borderRadius: 18,
    borderWidth: 1, borderColor: BORDER, padding: 20,
  },
  planCardPopular: { borderColor: GREEN, backgroundColor: '#F0FAE8' },
  planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  planName:  { color: TEXT, fontSize: 17, fontWeight: '700', marginBottom: 4 },
  priceRow:  { flexDirection: 'row', alignItems: 'baseline' },
  planPrice: { color: ACCENT, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  planPeriod: { color: MUTED, fontSize: 13 },
  popularBadge: { backgroundColor: GREEN, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  popularText:  { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  featureList: { gap: 8, marginBottom: 16 },
  featureRow:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkmark:   { color: ACCENT, fontSize: 13, fontWeight: '800', width: 16 },
  featureText: { color: MUTED, fontSize: 13, flex: 1 },
  payBtn: { borderWidth: 1, borderColor: BORDER, borderRadius: 10, padding: 12, alignItems: 'center' },
  payBtnPopular: { backgroundColor: GREEN, borderColor: GREEN },
  payBtnText:    { color: MUTED, fontWeight: '700', fontSize: 13 },
  payBtnTextPopular: { color: '#FFFFFF' },

  /* Steps common */
  backBtn:  { marginBottom: 20 },
  backText: { color: MUTED, fontSize: 15 },
  stepLabel: { color: DIM, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 4 },
  payName:   { color: TEXT, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginBottom: 6 },
  stepSub:   { color: MUTED, fontSize: 13, marginBottom: 24 },

  form: { gap: 14, marginBottom: 20 },
  row2: { flexDirection: 'row', gap: 12 },
  fieldWrap: { gap: 7 },
  fieldLabel: { color: MUTED, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  input: {
    backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 15, color: TEXT,
  },
  errorText: { color: ERROR, fontSize: 13, marginBottom: 12, textAlign: 'center' },

  primaryBtn: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginBottom: 12 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },

  /* Amount pill */
  amountPill: {
    backgroundColor: GREEN, borderRadius: 14,
    padding: 16, marginBottom: 20,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  amountLabel: { color: '#A8D5B5', fontSize: 12, fontWeight: '600' },
  amountValue: { color: ACCENT, fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },

  /* Payment method selection */
  methodList: { gap: 12, marginBottom: 24 },
  methodCard: {
    backgroundColor: SURFACE, borderRadius: 14,
    borderWidth: 1.5, borderColor: BORDER,
    padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  methodCardActive: { borderColor: GREEN, backgroundColor: '#F0FAE8' },
  methodIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: BG, justifyContent: 'center', alignItems: 'center',
  },
  methodIconText: { fontSize: 22 },
  methodBody: { flex: 1 },
  methodTitle: { color: TEXT, fontSize: 15, fontWeight: '700', marginBottom: 2 },
  methodDesc:  { color: MUTED, fontSize: 12, lineHeight: 17 },
  methodRadio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: BORDER,
    justifyContent: 'center', alignItems: 'center',
  },
  methodRadioActive: { borderColor: GREEN },
  methodRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: GREEN },

  /* Kaspi QR */
  qrBox: {
    backgroundColor: SURFACE, borderRadius: 18,
    borderWidth: 1, borderColor: BORDER,
    padding: 20, alignItems: 'center', marginBottom: 16,
  },
  qrImage: { width: 220, height: 220, marginBottom: 12 },
  qrHint: { color: MUTED, fontSize: 13 },
  kaspiBox: {
    backgroundColor: SURFACE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER, marginBottom: 16, overflow: 'hidden',
  },
  kaspiBoxTitle: {
    color: TEXT, fontSize: 13, fontWeight: '700',
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8,
    backgroundColor: '#F0FAE8',
  },
  kaspiRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  kaspiRowLabel: { color: MUTED, fontSize: 12, flex: 1 },
  kaspiRowValue: { color: TEXT, fontSize: 13, fontWeight: '600', flex: 2, textAlign: 'right' },

  /* Invoice */
  invoiceDoc: {
    backgroundColor: SURFACE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER,
    padding: 18, marginBottom: 16,
  },
  invoiceHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  invoiceLogoBox: {
    width: 48, height: 48, borderRadius: 12,
    backgroundColor: GREEN, justifyContent: 'center', alignItems: 'center',
  },
  invoiceLogoText: { color: ACCENT, fontSize: 16, fontWeight: '900' },
  invoiceTitle: { color: TEXT, fontSize: 15, fontWeight: '800', marginBottom: 2 },
  invoiceMeta:  { color: MUTED, fontSize: 12 },
  invoiceDivider: { height: 1, backgroundColor: BORDER, marginVertical: 12 },
  invoiceRow: { flexDirection: 'row', marginBottom: 4 },
  invoiceFieldLabel: { color: MUTED, fontSize: 11, fontWeight: '600', letterSpacing: 0.3, marginBottom: 2 },
  invoiceFieldValue: { color: TEXT, fontSize: 14, fontWeight: '700' },
  invoiceSectionLabel: {
    color: GREEN, fontSize: 11, fontWeight: '800',
    letterSpacing: 1, textTransform: 'uppercase' as any, marginBottom: 8,
  },
  invLine: { flexDirection: 'row', marginBottom: 5, flexWrap: 'wrap' as any },
  invLineLabel: { color: MUTED, fontSize: 12, width: 110 },
  invLineValue: { color: TEXT, fontSize: 12, fontWeight: '600', flex: 1 },
  invoiceTableHead: {
    flexDirection: 'row', backgroundColor: '#F7F8F3',
    borderRadius: 6, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 2,
  },
  invoiceThCell: { color: MUTED, fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  invoiceTableRow: {
    flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  invoiceTdCell: { color: TEXT, fontSize: 12 },
  invoiceTotalRow: {
    flexDirection: 'row', justifyContent: 'flex-end',
    alignItems: 'center', gap: 12, paddingTop: 10,
  },
  invoiceTotalLabel: { color: MUTED, fontSize: 13, fontWeight: '600' },
  invoiceTotalValue: { color: GREEN, fontSize: 18, fontWeight: '900' },
  invoiceSignRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  invoiceSignLabel: { color: MUTED, fontSize: 12 },
  invoiceSignName:  { color: TEXT, fontSize: 13, fontWeight: '700' },

  /* Info note */
  infoNote: {
    backgroundColor: '#FFF9E6', borderRadius: 10,
    borderWidth: 1, borderColor: '#FDE68A',
    padding: 14, marginBottom: 16,
  },
  infoNoteText: { color: '#92400E', fontSize: 13, lineHeight: 19 },

  /* Card visual */
  cardVisual: {
    backgroundColor: '#1B4332',
    borderRadius: 18, padding: 22, marginBottom: 24,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  cardChip: { width: 36, height: 28, borderRadius: 6, backgroundColor: '#C5F135', marginBottom: 24, opacity: 0.9 },
  cardVisualNumber: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', letterSpacing: 3, marginBottom: 20 },
  cardVisualRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardVisualLabel:  { color: '#A8D5B5', fontSize: 9, letterSpacing: 1.5, marginBottom: 2 },
  cardVisualValue:  { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  cardBrands: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: { width: 28, height: 28, borderRadius: 14, opacity: 0.9 },

  /* Pay button */
  payNowBtn: {
    backgroundColor: ACCENT, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginBottom: 12,
  },
  payNowText: { color: '#000000', fontWeight: '800', fontSize: 16 },
  secureRow:  { alignItems: 'center', marginBottom: 8 },
  secureText: { color: DIM, fontSize: 12 },

  /* Receipt / done */
  doneWrap: { flex: 1, padding: 24, paddingTop: 60 },
  doneIcon: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#E8F5E9', borderWidth: 1, borderColor: GREEN,
    justifyContent: 'center', alignItems: 'center', marginBottom: 20, alignSelf: 'center',
  },
  doneIconText: { color: ACCENT, fontSize: 32, fontWeight: '800' },
  doneTitle: { color: TEXT, fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  doneSub:   { color: MUTED, textAlign: 'center', lineHeight: 21, marginBottom: 24 },
  receiptBox: {
    backgroundColor: SURFACE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER, marginBottom: 24, overflow: 'hidden',
  },
  receiptRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 13,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  receiptLabel: { color: MUTED, fontSize: 13 },
  receiptValue: { color: TEXT, fontSize: 13, fontWeight: '600', maxWidth: '55%' as any, textAlign: 'right' },
});
