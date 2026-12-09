// Admin Payments screen – lists pending payments, confirm/reject, PDF export.
import { useLanguage } from '@/context/LanguageContext';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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
const ACCENT  = '#C5F135';
const GREEN   = '#1B4332';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const DIM     = '#9CA3AF';

type Payment = {
  id: string;
  amount_kzt: number;
  payer_phone: string | null;
  payer_name: string | null;
  status: string;
  created_at: string;
  plan_name: string | null;
};

function webConfirm(msg: string): boolean {
  if (Platform.OS === 'web') return window.confirm(msg);
  return true; // native uses Alert below
}

export default function PaymentsScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  const [loading, setLoading]       = useState(true);
  const [isAdmin, setIsAdmin]       = useState(false);
  const [payments, setPayments]     = useState<Payment[]>([]);
  const [allPayments, setAllPayments] = useState<Payment[]>([]);
  const [processing, setProcessing] = useState<string | null>(null);
  const [exporting, setExporting]   = useState(false);

  const mapPayments = useCallback((data: any[]) =>
    data.map((p: any) => ({
      id: p.id,
      amount_kzt: p.amount_kzt,
      payer_phone: p.payer_phone ?? null,
      payer_name: p.payer_name ?? null,
      status: p.status,
      created_at: p.created_at,
      plan_name: language === 'kk' ? p.plans?.name_kk : p.plans?.name_ru,
    })), [language]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const user = session.session?.user;
      if (!user) { setIsAdmin(false); return; }

      const { data: profile } = await supabase
        .from('profiles').select('role').eq('id', user.id).maybeSingle();

      if (profile?.role !== 'admin') { setIsAdmin(false); return; }
      setIsAdmin(true);

      // Pending (shown in list)
      const { data: pending } = await supabase
        .from('payments')
        .select('id, amount_kzt, payer_phone, payer_name, status, created_at, plans(name_kk, name_ru)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      setPayments(mapPayments(pending ?? []));

      // All (for export)
      const { data: all } = await supabase
        .from('payments')
        .select('id, amount_kzt, payer_phone, payer_name, status, created_at, plans(name_kk, name_ru)')
        .order('created_at', { ascending: false });

      setAllPayments(mapPayments(all ?? []));
    } finally {
      setLoading(false);
    }
  }, [language, mapPayments]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  /* ── Confirm payment ── */
  async function confirmPayment(payment: Payment) {
    const question = kk
      ? `${payment.amount_kzt.toLocaleString()} ₸ төлемін растайсың ба?`
      : `Подтвердить оплату ${payment.amount_kzt.toLocaleString()} ₸?`;

    if (Platform.OS !== 'web') {
      const { Alert } = require('react-native');
      Alert.alert(kk ? 'Растау' : 'Подтвердить', question, [
        { text: kk ? 'Болдырмау' : 'Отмена', style: 'cancel' },
        { text: kk ? 'Растау' : 'Подтвердить', onPress: () => doConfirm(payment) },
      ]);
      return;
    }
    if (window.confirm(question)) doConfirm(payment);
  }

  async function doConfirm(payment: Payment) {
    setProcessing(payment.id);
    try {
      const { data: session } = await supabase.auth.getSession();
      const user = session.session?.user;
      await supabase.from('payments').update({
        status: 'paid',
        confirmed_at: new Date().toISOString(),
        confirmed_by: user?.id,
      }).eq('id', payment.id);

      const { data: payRow } = await supabase
        .from('payments').select('plan_id, user_id').eq('id', payment.id).single();

      if (payRow?.plan_id) {
        const { data: plan } = await supabase
          .from('plans').select('id, period').eq('id', payRow.plan_id).maybeSingle();

        if (plan) {
          const activeUntil = plan.period === 'month'
            ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

          await supabase.from('subscriptions').insert({
            user_id: payRow.user_id,
            plan_id: plan.id,
            status: 'active',
            active_until: activeUntil,
          });
        }
      }
      loadData();
    } finally {
      setProcessing(null);
    }
  }

  /* ── Reject payment ── */
  async function rejectPayment(payment: Payment) {
    const question = kk ? 'Төлемді қабылдамайсың ба?' : 'Отклонить этот платёж?';
    if (Platform.OS !== 'web') {
      const { Alert } = require('react-native');
      Alert.alert('', question, [
        { text: kk ? 'Болдырмау' : 'Отмена', style: 'cancel' },
        { text: kk ? 'Қабылдамау' : 'Отклонить', style: 'destructive', onPress: () => doReject(payment) },
      ]);
      return;
    }
    if (window.confirm(question)) doReject(payment);
  }

  async function doReject(payment: Payment) {
    setProcessing(payment.id);
    try {
      await supabase.from('payments').update({ status: 'rejected' }).eq('id', payment.id);
      loadData();
    } finally {
      setProcessing(null);
    }
  }

  /* ── PDF export ── */
  function exportPDF() {
    if (Platform.OS !== 'web') {
      const { Alert } = require('react-native');
      Alert.alert('', kk ? 'PDF экспорт тек веб нұсқасында қолжетімді.' : 'PDF экспорт доступен только в веб-версии.');
      return;
    }
    setExporting(true);

    const totalPaid    = allPayments.filter(p => p.status === 'paid').reduce((s, p) => s + p.amount_kzt, 0);
    const totalPending = allPayments.filter(p => p.status === 'pending').reduce((s, p) => s + p.amount_kzt, 0);
    const now          = new Date().toLocaleString('ru-KZ');

    const statusLabel = (s: string) => {
      if (s === 'paid')     return '<span style="color:#15803D;font-weight:700">✓ Расталды</span>';
      if (s === 'rejected') return '<span style="color:#B91C1C;font-weight:700">✗ Қабылданбады</span>';
      return '<span style="color:#D97706;font-weight:700">⏳ Күтуде</span>';
    };

    const rows = allPayments.map(p => `
      <tr>
        <td>${p.id.slice(0, 8)}</td>
        <td>${p.plan_name ?? '—'}</td>
        <td style="font-weight:700">${p.amount_kzt.toLocaleString()} ₸</td>
        <td>${p.payer_name ?? '—'}</td>
        <td>${p.payer_phone ?? '—'}</td>
        <td>${statusLabel(p.status)}</td>
        <td>${new Date(p.created_at).toLocaleDateString('ru-KZ')}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html>
<html lang="kk">
<head>
  <meta charset="UTF-8"/>
  <title>Qala Dosty — Төлемдер есебі</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: -apple-system, Arial, sans-serif; padding: 32px; color: #1A1A1A; }
    .header { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:28px; border-bottom:2px solid #1B4332; padding-bottom:16px; }
    .brand { font-size:22px; font-weight:800; color:#1B4332; }
    .brand span { color:#C5F135; }
    .meta { font-size:11px; color:#6B7280; text-align:right; }
    .summary { display:flex; gap:16px; margin-bottom:28px; }
    .stat { flex:1; background:#F0FAE8; border:1px solid #E8EDDF; border-radius:12px; padding:14px 18px; }
    .stat-label { font-size:11px; color:#6B7280; font-weight:600; letter-spacing:1px; text-transform:uppercase; margin-bottom:4px; }
    .stat-value { font-size:22px; font-weight:800; color:#1B4332; }
    .stat-value.accent { color:#C5F135; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    thead tr { background:#1B4332; color:#fff; }
    thead th { padding:10px 12px; text-align:left; font-weight:700; font-size:11px; letter-spacing:0.5px; }
    tbody tr:nth-child(even) { background:#F7F8F3; }
    tbody tr:hover { background:#E8F5E9; }
    tbody td { padding:10px 12px; border-bottom:1px solid #E8EDDF; vertical-align:middle; }
    .footer { margin-top:28px; text-align:center; font-size:10px; color:#9CA3AF; letter-spacing:1px; }
    @media print {
      body { padding: 16px; }
      .no-print { display:none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Qala <span>Dosty</span></div>
      <div style="font-size:13px;color:#6B7280;margin-top:4px">Төлемдер есебі · Payments Report</div>
    </div>
    <div class="meta">
      <div>Жасалған: ${now}</div>
      <div>Барлығы: ${allPayments.length} жазба</div>
    </div>
  </div>

  <div class="summary">
    <div class="stat">
      <div class="stat-label">Расталған</div>
      <div class="stat-value">${totalPaid.toLocaleString()} ₸</div>
    </div>
    <div class="stat">
      <div class="stat-label">Күтуде</div>
      <div class="stat-value accent">${totalPending.toLocaleString()} ₸</div>
    </div>
    <div class="stat">
      <div class="stat-label">Жазбалар саны</div>
      <div class="stat-value">${allPayments.length}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>ID</th>
        <th>Жоспар</th>
        <th>Сома</th>
        <th>Аты-жөні</th>
        <th>Телефон</th>
        <th>Мәртебе</th>
        <th>Күні</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="footer">QALA DOSTY · ALMATY · ${new Date().getFullYear()}</div>

  <script>window.onload = function(){ window.print(); }</script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url  = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setExporting(false);
  }

  /* ── Render ── */
  if (loading) {
    return <SafeAreaView style={styles.center}><ActivityIndicator color={ACCENT} /></SafeAreaView>;
  }

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.accessTitle}>{kk ? 'Рұқсат жоқ' : 'Нет доступа'}</Text>
        <Text style={styles.accessSub}>{kk ? 'Тек администраторлар үшін.' : 'Только для администраторов.'}</Text>
      </SafeAreaView>
    );
  }

  const paidTotal = allPayments.filter(p => p.status === 'paid').reduce((s, p) => s + p.amount_kzt, 0);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View>
          <Text style={styles.pageTitle}>{kk ? 'Төлемдер' : 'Платежи'}</Text>
          <Text style={styles.pageSub}>{kk ? 'Күтудегі растаулар' : 'Ожидают подтверждения'}</Text>
        </View>
        <Pressable
          style={[styles.exportBtn, exporting && { opacity: 0.6 }]}
          onPress={exportPDF}
          disabled={exporting}
        >
          <Text style={styles.exportBtnText}>↓ PDF</Text>
        </Pressable>
      </View>

      {/* Summary strip */}
      <View style={styles.summaryRow}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>{kk ? 'Расталған' : 'Принято'}</Text>
          <Text style={styles.statValue}>{paidTotal.toLocaleString()} ₸</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>{kk ? 'Күтуде' : 'Ожидание'}</Text>
          <Text style={[styles.statValue, { color: '#F59E0B' }]}>{payments.length}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>{kk ? 'Барлығы' : 'Всего'}</Text>
          <Text style={styles.statValue}>{allPayments.length}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {payments.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>✓</Text>
            <Text style={styles.emptyText}>
              {kk ? 'Күтудегі төлемдер жоқ' : 'Нет ожидающих платежей'}
            </Text>
          </View>
        ) : (
          payments.map((p) => (
            <View key={p.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.planName}>{p.plan_name ?? '—'}</Text>
                  <Text style={styles.amount}>{p.amount_kzt.toLocaleString()} ₸</Text>
                </View>
                <View style={styles.pendingBadge}>
                  <Text style={styles.pendingText}>{kk ? 'Күтуде' : 'Ожидание'}</Text>
                </View>
              </View>

              {!!p.payer_name && (
                <Text style={styles.payerName}>👤 {p.payer_name}</Text>
              )}

              <View style={styles.metaRow}>
                <Text style={styles.metaItem}>📱 {p.payer_phone ?? '—'}</Text>
                <Text style={styles.metaItem}>{new Date(p.created_at).toLocaleDateString()}</Text>
              </View>

              <Text style={styles.paymentId}>ID: {p.id.slice(0, 8)}</Text>

              <View style={styles.actions}>
                <Pressable
                  style={[styles.approveBtn, processing !== null && { opacity: 0.5 }]}
                  disabled={processing !== null}
                  onPress={() => confirmPayment(p)}
                >
                  {processing === p.id
                    ? <ActivityIndicator color="#000" size="small" />
                    : <Text style={styles.approveBtnText}>{kk ? 'Растау' : 'Принять'}</Text>
                  }
                </Pressable>
                <Pressable
                  style={[styles.rejectBtn, processing !== null && { opacity: 0.5 }]}
                  disabled={processing !== null}
                  onPress={() => rejectPayment(p)}
                >
                  <Text style={styles.rejectBtnText}>{kk ? 'Қабылдамау' : 'Отклонить'}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: BG },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG, padding: 24 },

  header: {
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  pageTitle: { color: TEXT, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  pageSub:   { color: MUTED, fontSize: 13, marginTop: 2 },

  exportBtn: {
    backgroundColor: GREEN, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  exportBtnText: { color: ACCENT, fontWeight: '800', fontSize: 13 },

  summaryRow: {
    flexDirection: 'row', gap: 10,
    paddingHorizontal: 16, marginBottom: 12,
  },
  statBox: {
    flex: 1, backgroundColor: SURFACE,
    borderRadius: 12, borderWidth: 1, borderColor: BORDER,
    padding: 12,
  },
  statLabel: { color: DIM, fontSize: 10, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 },
  statValue: { color: GREEN, fontSize: 16, fontWeight: '800' },

  accessTitle: { color: TEXT, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  accessSub:   { color: MUTED, textAlign: 'center' },

  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },

  empty: { paddingVertical: 60, alignItems: 'center' },
  emptyIcon: { color: ACCENT, fontSize: 32, marginBottom: 12 },
  emptyText: { color: MUTED, textAlign: 'center', fontSize: 14 },

  card: {
    backgroundColor: SURFACE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER, padding: 16,
  },
  cardTop: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', marginBottom: 10,
  },
  planName:  { color: MUTED, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  amount:    { color: TEXT, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  payerName: { color: TEXT, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  pendingBadge: {
    backgroundColor: '#FFFDE7', borderWidth: 1, borderColor: '#FFF176',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
  },
  pendingText: { color: '#F59E0B', fontSize: 11, fontWeight: '700' },

  metaRow:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  metaItem:  { color: MUTED, fontSize: 12 },
  paymentId: { color: DIM, fontSize: 11, marginBottom: 14 },

  actions:  { flexDirection: 'row', gap: 8 },
  approveBtn: {
    flex: 1, backgroundColor: GREEN,
    borderRadius: 10, padding: 12, alignItems: 'center',
  },
  approveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  rejectBtn: {
    flex: 1, borderWidth: 1, borderColor: '#FFCDD2',
    borderRadius: 10, padding: 12, alignItems: 'center',
  },
  rejectBtnText: { color: '#F87171', fontWeight: '700', fontSize: 13 },
});
