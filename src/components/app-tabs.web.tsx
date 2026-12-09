// Web adaptive layout:
//   Desktop (≥768px) → left sidebar + no tab bar
//   Mobile  (<768px) → custom bottom tab bar (5 evenly-spaced icons)
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '@/context/LanguageContext';
import { Tabs, router, usePathname } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

const GREEN   = '#1B4332';
const LIME    = '#C5F135';
const MUTED   = '#9CA3AF';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';
const TEXT    = '#1A1A1A';

const SIDEBAR_W  = 230;
const BREAKPOINT = 768;

// Full-page flows that hide the sidebar
const MODAL_PATHS = ['/auth', '/register'];

// The 5 main tab definitions (order must match Tabs.Screen order)
const MAIN_TABS = [
  { name: 'index',     path: '/',          icon: 'home-outline'     as const, iconActive: 'home'       as const, label: (kk: boolean) => kk ? 'Басты'    : 'Главная' },
  { name: 'map',       path: '/map',        icon: 'map-outline'      as const, iconActive: 'map'        as const, label: (_kk: boolean) => 'Карта' },
  { name: 'scanner',   path: '/scanner',    icon: 'scan-outline'     as const, iconActive: 'scan'       as const, label: (_kk: boolean) => 'Сканер', scanner: true },
  { name: 'assistant', path: '/assistant',  icon: 'sparkles-outline' as const, iconActive: 'sparkles'  as const, label: (_kk: boolean) => 'Qala AI' },
  { name: 'profile',   path: '/profile',    icon: 'person-outline'   as const, iconActive: 'person'    as const, label: (kk: boolean) => kk ? 'Профиль' : 'Профиль' },
];

function isActive(itemPath: string, pathname: string) {
  if (itemPath === '/') return pathname === '/';
  return pathname === itemPath || pathname.startsWith(itemPath + '/');
}

// ─── Desktop sidebar ──────────────────────────────────────────────────────────
function Sidebar({ kk }: { kk: boolean }) {
  const pathname = usePathname();
  return (
    <View style={sb.root}>
      <View style={sb.brand}>
        <View style={sb.dot} />
        <Text style={sb.brandText}>Qala Dosty</Text>
      </View>

      <View style={sb.nav}>
        {MAIN_TABS.map((tab) => {
          const active = isActive(tab.path, pathname);
          return (
            <Pressable
              key={tab.name}
              style={({ pressed }) => [sb.item, active && sb.itemActive, pressed && !active && sb.itemHover]}
              onPress={() => router.navigate(tab.path as any)}
              accessibilityRole="button"
            >
              {tab.scanner ? (
                <View style={[sb.scanBubble, active && sb.scanBubbleActive]}>
                  <Ionicons name={active ? tab.iconActive : tab.icon} size={18} color={active ? GREEN : MUTED} />
                </View>
              ) : (
                <Ionicons name={active ? tab.iconActive : tab.icon} size={20} color={active ? GREEN : MUTED} />
              )}
              <Text style={[sb.label, active && sb.labelActive]}>{tab.label(kk)}</Text>
              {active && <View style={sb.pip} />}
            </Pressable>
          );
        })}
      </View>

      <Text style={sb.footer}>Qala Dosty · v1.0</Text>
    </View>
  );
}

const sb = StyleSheet.create({
  root: {
    width: SIDEBAR_W,
    backgroundColor: SURFACE,
    borderRightWidth: 1,
    borderRightColor: BORDER,
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 14,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 36, paddingHorizontal: 8 },
  dot:   { width: 9, height: 9, borderRadius: 5, backgroundColor: GREEN },
  brandText: { color: TEXT, fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  nav:   { flex: 1, gap: 2 },
  item:  { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 10, borderRadius: 10, gap: 11 },
  itemActive:  { backgroundColor: '#E8F5E9' },
  itemHover:   { backgroundColor: '#F3F4F6' },
  label:       { flex: 1, fontSize: 13, fontWeight: '600', color: MUTED },
  labelActive: { color: GREEN },
  pip:         { width: 6, height: 6, borderRadius: 3, backgroundColor: LIME },
  scanBubble:       { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8EDDF', alignItems: 'center', justifyContent: 'center' },
  scanBubbleActive: { backgroundColor: LIME },
  footer: { marginTop: 24, paddingHorizontal: 10, color: '#C4C9C2', fontSize: 10, letterSpacing: 0.5 },
});

// ─── Mobile bottom tab bar ────────────────────────────────────────────────────
function MobileTabBar(_props: BottomTabBarProps) {
  const { language } = useLanguage();
  const kk = language === 'kk';
  const pathname = usePathname();

  // Hide bar on auth / register flows
  if (MODAL_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return null;
  }

  return (
    <View style={mob.bar}>
      {MAIN_TABS.map((tab) => {
        const focused = isActive(tab.path, pathname);
        return (
          <Pressable
            key={tab.name}
            style={({ pressed }) => [mob.item, pressed && { opacity: 0.7 }]}
            onPress={() => router.navigate(tab.path as any)}
            accessibilityRole="button"
            accessibilityLabel={tab.label(kk)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {tab.scanner ? (
              <View style={[mob.scanBubble, focused && mob.scanBubbleActive]}>
                <Ionicons name={focused ? tab.iconActive : tab.icon} size={20} color={focused ? GREEN : '#fff'} />
              </View>
            ) : (
              <View style={mob.iconWrap}>
                <Ionicons name={focused ? tab.iconActive : tab.icon} size={24} color={focused ? GREEN : MUTED} />
                {focused && <View style={mob.pip} />}
              </View>
            )}
            <Text style={[mob.label, focused && mob.labelActive]}>{tab.label(kk)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const mob = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    paddingTop: 8,
    paddingBottom: 20, // safe area for home indicator
    paddingHorizontal: 4,
    // ensure it sits above everything
    zIndex: 100,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    minHeight: 50,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
    color: MUTED,
    marginTop: 3,
  },
  labelActive: {
    color: GREEN,
  },
  pip: {
    width: 4, height: 4, borderRadius: 2,
    backgroundColor: LIME,
    marginTop: 2,
  },
  scanBubble: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#E8EDDF',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 2,
  },
  scanBubbleActive: { backgroundColor: GREEN },
});

// ─── Root component ───────────────────────────────────────────────────────────
export default function AppTabs() {
  const { language } = useLanguage();
  const kk = language === 'kk';
  const { width } = useWindowDimensions();
  const isDesktop = width >= BREAKPOINT;
  const pathname = usePathname();

  const hideNav = MODAL_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  return (
    <View style={[root.shell, isDesktop && root.row]}>
      {isDesktop && !hideNav && <Sidebar kk={kk} />}

      <View style={root.content}>
        <Tabs
          screenOptions={{ headerShown: false }}
          tabBar={isDesktop
            ? () => null
            : (props) => <MobileTabBar {...props} />
          }
        >
          <Tabs.Screen name="index"     options={{ title: kk ? 'Басты' : 'Главная' }} />
          <Tabs.Screen name="map"       options={{ title: 'Карта' }} />
          <Tabs.Screen name="scanner"   options={{ title: 'Сканер' }} />
          <Tabs.Screen name="assistant" options={{ title: 'Qala AI' }} />
          <Tabs.Screen name="profile"   options={{ title: kk ? 'Профиль' : 'Профиль' }} />

          {/* Hidden screens – navigable via router.push/navigate */}
          <Tabs.Screen name="auth"       options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="register"   options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="moderation" options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="route"      options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="reports"    options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="pricing"    options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="payments"   options={{ tabBarButton: () => null }} />
          <Tabs.Screen name="explore"    options={{ tabBarButton: () => null }} />
        </Tabs>
      </View>
    </View>
  );
}

const root = StyleSheet.create({
  shell:   { flex: 1 },
  row:     { flexDirection: 'row' },
  content: { flex: 1 },
});
