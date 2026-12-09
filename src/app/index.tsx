import { useLanguage } from '@/context/LanguageContext';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const BG     = '#F7F8F3';
const GREEN  = '#1B4332';
const LIME   = '#C5F135';
const TEXT   = '#1A1A1A';
const MUTED  = '#6B7280';
const WHITE  = '#FFFFFF';
const BORDER = '#E8EDDF';

export default function HomeScreen() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  /* ── Home screen content ── */
  const features: { iconName: keyof typeof Ionicons.glyphMap; iconBg: string; iconColor: string; title: string; desc: string; action: string }[] = [
    {
      iconName: 'accessibility', iconBg: '#E8F4FD', iconColor: '#1E6FBF',
      title: kk ? 'Қолжетімді орындар' : 'Доступные места',
      desc: kk ? 'Кафелер, дүкендер, ғимараттар' : 'Кафе, магазины, здания',
      action: 'map',
    },
    {
      iconName: 'map-outline', iconBg: '#E8F5E9', iconColor: '#2E7D32',
      title: kk ? 'Қала картасы' : 'Карта города',
      desc: kk ? 'Алматы қолжетімділік картасы' : 'Карта доступности Алматы',
      action: 'map',
    },
    {
      iconName: 'navigate-outline', iconBg: '#FFF3E0', iconColor: '#E65100',
      title: kk ? 'Кедергісіз маршрут' : 'Безбарьерный маршрут',
      desc: kk ? 'Арба үшін ыңғайлы жол' : 'Удобный путь для коляски',
      action: 'route',
    },
    {
      iconName: 'location-outline', iconBg: '#FCE4EC', iconColor: '#C62828',
      title: kk ? 'Орын қосу' : 'Добавить место',
      desc: kk ? 'Пайдалы орынды бөліс' : 'Поделись полезным местом',
      action: 'map',
    },
    {
      iconName: 'sparkles-outline', iconBg: '#EDE7F6', iconColor: '#6A1B9A',
      title: 'Qala AI',
      desc: kk ? 'Ақылды қалалық көмекші' : 'Умный городской помощник',
      action: 'assistant',
    },
  ];

  const open = (action: string) => {
    if (action === 'assistant') { router.navigate('/assistant' as any); return; }
    if (action === 'route') { router.navigate('/route' as any); return; }
    router.navigate('/map' as any);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoRow}>
            <View style={styles.logoBox}>
              <Text style={styles.logoLetter}>Q</Text>
            </View>
            <View>
              <Text style={styles.logoName}>Qala Dosty</Text>
              <Text style={styles.logoCity}>{kk ? 'Алматы · Қолжетімді қала' : 'Алматы · Доступный город'}</Text>
            </View>
          </View>
          <Pressable style={styles.profileBtn} onPress={() => router.navigate('/profile' as any)}>
            <Ionicons name="person-outline" size={18} color={TEXT} />
          </Pressable>
        </View>

        {/* Hero card */}
        <View style={styles.hero}>
          {/* Sky gradient layers */}
          <View style={StyleSheet.absoluteFill}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0F2D1A' }]} />
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '55%', backgroundColor: '#1B4332', opacity: 0.9 }} />
            <View style={{ position: 'absolute', top: 0, right: 0, width: 120, height: 120, borderRadius: 60, backgroundColor: '#C5F135', opacity: 0.06 }} />
          </View>

          {/* City skyline – buildings */}
          <View pointerEvents="none" style={styles.cityscape}>
            {/* Background mountain range */}
            <View style={[styles.mountain, { width: 180, height: 90, left: -10, opacity: 0.18, borderTopLeftRadius: 90, borderTopRightRadius: 90 }]} />
            <View style={[styles.mountain, { width: 220, height: 110, left: 80, opacity: 0.14, borderTopLeftRadius: 110, borderTopRightRadius: 110 }]} />
            <View style={[styles.mountain, { width: 160, height: 75, right: -10, opacity: 0.16, borderTopLeftRadius: 80, borderTopRightRadius: 80 }]} />

            {/* Buildings row */}
            <View style={[styles.building, { width: 28, height: 55, left: 8, bottom: 0 }]} />
            <View style={[styles.building, { width: 20, height: 38, left: 38, bottom: 0 }]} />
            <View style={[styles.building, { width: 32, height: 70, left: 60, bottom: 0 }]} />
            <View style={[styles.building, { width: 18, height: 44, left: 94, bottom: 0 }]} />
            <View style={[styles.building, { width: 36, height: 62, left: 114, bottom: 0 }]} />
            <View style={[styles.building, { width: 22, height: 50, left: 152, bottom: 0 }]} />
            <View style={[styles.building, { width: 30, height: 80, left: 176, bottom: 0 }]} />
            <View style={[styles.building, { width: 24, height: 46, left: 208, bottom: 0 }]} />
            <View style={[styles.building, { width: 28, height: 58, right: 50, bottom: 0 }]} />
            <View style={[styles.building, { width: 44, height: 68, right: 4, bottom: 0 }]} />

            {/* Windows */}
            <View style={[styles.window, { left: 65, bottom: 48 }]} />
            <View style={[styles.window, { left: 72, bottom: 36 }]} />
            <View style={[styles.window, { left: 65, bottom: 24 }]} />
            <View style={[styles.window, { left: 183, bottom: 55 }]} />
            <View style={[styles.window, { left: 191, bottom: 42 }]} />
            <View style={[styles.window, { left: 183, bottom: 29 }]} />
          </View>

          {/* Content */}
          <View style={styles.heroContent}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>ALMATY · INCLUSIVE CITY</Text>
            </View>
            <Text style={styles.heroTitle}>
              {kk ? 'Сенің\nқалаң.\nКедергісіз.' : 'Твой\nгород.\nБез\nбарьеров.'}
            </Text>
            <Text style={styles.heroDesc}>
              {kk
                ? 'Қолжетімді орындарды тап, зертте және шектеусіз кеңістік құруға көмектес.'
                : 'Находи доступные места, изучай город и помогай создавать пространство без ограничений.'}
            </Text>
            <View style={styles.heroButtons}>
              <Pressable style={styles.heroBtnWhite} onPress={() => router.navigate('/map' as any)}>
                <Text style={styles.heroBtnWhiteText}>{kk ? 'Бастау →' : 'Начать →'}</Text>
              </Pressable>
              <Pressable style={styles.heroBtnOutline} onPress={() => router.navigate('/map' as any)}>
                <Ionicons name="map-outline" size={15} color={WHITE} style={{ marginRight: 4 }} />
                <Text style={styles.heroBtnOutlineText}>{kk ? 'Карта' : 'Карта'}</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Stats */}
        <View style={styles.stats}>
          {[['28+', kk ? 'орын' : 'мест'], ['AI', kk ? 'сканер' : 'сканер'], ['∞', kk ? 'маршрут' : 'маршрут']].map(([n, l], i, arr) => (
            <View key={n} style={styles.statCell}>
              <Text style={styles.statNum}>{n}</Text>
              <Text style={styles.statLabel}>{l}</Text>
              {i < arr.length - 1 && <View style={styles.statDivider} />}
            </View>
          ))}
        </View>

        {/* Status pills */}
        <View style={styles.pills}>
          <View style={[styles.pill, { backgroundColor: '#E8F5E9', borderColor: '#A5D6A7' }]}>
            <View style={[styles.dot, { backgroundColor: '#4CAF50' }]} />
            <Text style={[styles.pillText, { color: '#2E7D32' }]}>{kk ? 'Қолжетімді' : 'Доступно'}</Text>
          </View>
          <View style={[styles.pill, { backgroundColor: '#FFF8E1', borderColor: '#FFE082' }]}>
            <View style={[styles.dot, { backgroundColor: '#FFC107' }]} />
            <Text style={[styles.pillText, { color: '#F57F17' }]}>{kk ? 'Ішінара' : 'Частично'}</Text>
          </View>
          <View style={[styles.pill, { backgroundColor: '#FFEBEE', borderColor: '#FFCDD2' }]}>
            <View style={[styles.dot, { backgroundColor: '#F44336' }]} />
            <Text style={[styles.pillText, { color: '#C62828' }]}>{kk ? 'Жоқ' : 'Нет'}</Text>
          </View>
        </View>

        {/* Features */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{kk ? 'Мүмкіндіктер' : 'Возможности'}</Text>
          <Text style={styles.sectionCount}>05</Text>
        </View>

        <View style={styles.featureList}>
          {features.map((f, i) => (
            <Pressable
              key={i}
              style={({ pressed }) => [styles.featureRow, i === features.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.7 }]}
              onPress={() => open(f.action)}
            >
              <View style={[styles.featureIcon, { backgroundColor: f.iconBg }]}>
                <Ionicons name={f.iconName} size={22} color={f.iconColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureDesc}>{f.desc}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={MUTED} />
            </Pressable>
          ))}
        </View>

        {/* CTA */}
        <Pressable style={styles.ctaCard} onPress={() => router.navigate('/map' as any)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.ctaTitle}>{kk ? 'Қолжетімді орынды білесің бе?' : 'Знаешь доступное место?'}</Text>
            <Text style={styles.ctaDesc}>{kk ? 'Оны картаға қосып, басқаларға көмектес.' : 'Добавь его на карту и помоги другим.'}</Text>
          </View>
          <View style={styles.ctaPlus}>
            <Ionicons name="add" size={26} color={GREEN} />
          </View>
        </Pressable>

        {/* Bottom buttons */}
        <Pressable style={styles.btnPrimary} onPress={() => router.navigate('/map' as any)}>
          <Text style={styles.btnPrimaryText}>{kk ? 'Бастау →' : 'Начать →'}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
          <Pressable style={[styles.btnOutline, { flex: 1 }]} onPress={() => router.navigate('/map' as any)}>
            <Ionicons name="map-outline" size={15} color={GREEN} style={{ marginRight: 6 }} />
            <Text style={styles.btnOutlineText}>{kk ? 'Карта' : 'Карта'}</Text>
          </Pressable>
          <Pressable style={[styles.btnLime, { flex: 1 }]} onPress={() => router.navigate('/map' as any)}>
            <Ionicons name="add" size={16} color={GREEN} style={{ marginRight: 4 }} />
            <Text style={styles.btnLimeText}>{kk ? 'Қосу' : 'Добавить'}</Text>
          </Pressable>
        </View>

        {/* Mission */}
        <View style={styles.mission}>
          <Text style={styles.missionTag}>{kk ? 'МИССИЯ' : 'МИССИЯ'}</Text>
          <Text style={styles.missionText}>{kk ? 'Қолжетімділік — әр адамның құқығы. Бірге жасаймыз.' : 'Доступность — право каждого. Создаём вместе.'}</Text>
        </View>

        <Text style={styles.footer}>QALA DOSTY · ALMATY</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 44 },

  /* Header */
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, paddingTop: 4 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoLetter: { color: LIME, fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  logoName: { color: TEXT, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  logoCity: { color: MUTED, fontSize: 10, marginTop: 1 },
  profileBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: WHITE, borderWidth: 1, borderColor: BORDER, justifyContent: 'center', alignItems: 'center' },

  /* Hero */
  hero: { borderRadius: 24, marginBottom: 16, overflow: 'hidden', minHeight: 300 },
  heroContent: { padding: 24, paddingBottom: 100 },
  heroBadge: { backgroundColor: LIME, borderRadius: 100, paddingHorizontal: 12, paddingVertical: 5, alignSelf: 'flex-start', marginBottom: 20 },
  heroBadgeText: { color: GREEN, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: WHITE, fontSize: 44, fontWeight: '800', lineHeight: 50, letterSpacing: -1.5, marginBottom: 12 },
  heroDesc: { color: 'rgba(255,255,255,0.65)', fontSize: 13, lineHeight: 20, marginBottom: 24, maxWidth: 260 },
  heroButtons: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  heroBtnWhite: { backgroundColor: WHITE, borderRadius: 100, paddingVertical: 12, paddingHorizontal: 22 },
  heroBtnWhiteText: { color: GREEN, fontWeight: '800', fontSize: 14 },
  heroBtnOutline: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 100, paddingVertical: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroBtnOutlineText: { color: WHITE, fontWeight: '700', fontSize: 13 },
  /* City skyline */
  cityscape: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 110 },
  mountain: { position: 'absolute', bottom: 0, backgroundColor: WHITE },
  building: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.12)', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  window: { position: 'absolute', width: 5, height: 5, backgroundColor: LIME, borderRadius: 1, opacity: 0.9 },

  /* Stats */
  stats: { flexDirection: 'row', backgroundColor: WHITE, borderRadius: 16, borderWidth: 1, borderColor: BORDER, marginBottom: 16, paddingVertical: 16 },
  statCell: { flex: 1, alignItems: 'center', position: 'relative' },
  statNum: { color: GREEN, fontSize: 20, fontWeight: '800' },
  statLabel: { color: MUTED, fontSize: 11, marginTop: 2 },
  statDivider: { position: 'absolute', right: 0, top: 4, bottom: 4, width: 1, backgroundColor: BORDER },

  /* Pills */
  pills: { flexDirection: 'row', gap: 8, marginBottom: 24, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 100, paddingHorizontal: 10, paddingVertical: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },

  /* Section */
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: TEXT, fontSize: 18, fontWeight: '800' },
  sectionCount: { color: MUTED, fontSize: 12, fontWeight: '600' },

  /* Features */
  featureList: { backgroundColor: WHITE, borderRadius: 20, borderWidth: 1, borderColor: BORDER, overflow: 'hidden', marginBottom: 16 },
  featureRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, gap: 14, borderBottomWidth: 1, borderBottomColor: BORDER },
  featureIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { color: TEXT, fontSize: 14, fontWeight: '700', marginBottom: 1 },
  featureDesc: { color: MUTED, fontSize: 11 },

  /* CTA */
  ctaCard: { backgroundColor: WHITE, borderRadius: 20, borderWidth: 1, borderColor: BORDER, padding: 20, flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  ctaTitle: { color: TEXT, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  ctaDesc: { color: MUTED, fontSize: 12, lineHeight: 17 },
  ctaPlus: { width: 42, height: 42, borderRadius: 21, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },

  /* Buttons */
  btnPrimary: { backgroundColor: GREEN, borderRadius: 100, paddingVertical: 16, alignItems: 'center', marginBottom: 10 },
  btnPrimaryText: { color: WHITE, fontWeight: '800', fontSize: 16 },
  btnOutline: { borderWidth: 1.5, borderColor: GREEN, borderRadius: 100, paddingVertical: 13, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  btnOutlineText: { color: GREEN, fontWeight: '700', fontSize: 13 },
  btnLime: { backgroundColor: LIME, borderRadius: 100, paddingVertical: 13, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  btnLimeText: { color: GREEN, fontWeight: '700', fontSize: 13 },

  /* Mission */
  mission: { backgroundColor: GREEN, borderRadius: 20, padding: 22, marginBottom: 32 },
  missionTag: { color: LIME, fontSize: 10, fontWeight: '800', letterSpacing: 2, marginBottom: 8 },
  missionText: { color: WHITE, fontSize: 16, fontWeight: '600', lineHeight: 24 },

  footer: { color: MUTED, fontSize: 10, letterSpacing: 2, textAlign: 'center' },
});
