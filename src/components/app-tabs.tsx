// Native tab bar (iOS / Android) – 5 tabs with new light design.
import { useLanguage } from '@/context/LanguageContext';
import { NativeTabs } from 'expo-router/native-tabs';

const GREEN = '#1B4332';
const LIME  = '#C5F135';
const MUTED = '#9CA3AF';
const BG    = '#F7F8F3';

export default function AppTabs() {
  const { language } = useLanguage();
  const kk = language === 'kk';

  return (
    <NativeTabs
      backgroundColor={BG}
      indicatorColor={LIME}
      labelStyle={{
        selected: { color: GREEN },
        default: { color: MUTED },
      }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{kk ? 'Басты' : 'Главная'}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="map">
        <NativeTabs.Trigger.Label>{kk ? 'Карта' : 'Карта'}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="scanner">
        <NativeTabs.Trigger.Label>{kk ? 'Сканер' : 'Сканер'}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="assistant">
        <NativeTabs.Trigger.Label>Qala AI</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{kk ? 'Профиль' : 'Профиль'}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
