import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { MapPressEvent, Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../Lib/supabase';

const ACCENT  = '#C5F135'
const GREEN   = '#1B4332';
const RED = '#EF4444';
const TEXT    = '#1A1A1A';
const MUTED   = '#6B7280';
const BG      = '#F7F8F3';
const SURFACE = '#FFFFFF';
const BORDER  = '#E8EDDF';

const ALMATY_REGION = {
  latitude: 43.2389,
  longitude: 76.8897,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

const CATEGORIES: { name: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'Пандус', icon: 'accessibility-outline' },
  { name: 'Лифт', icon: 'arrow-up-outline' },
  { name: 'Доступный туалет', icon: 'water-outline' },
  { name: 'Безбарьерный вход', icon: 'enter-outline' },
];

type AccessibilityStatus = 'accessible' | 'inaccessible';

type AccessiblePlace = {
  id: string | number;
  title: string;
  description: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
  accessibilityStatus: AccessibilityStatus;
};

type Coordinates = {
  latitude: number;
  longitude: number;
};


// Координат бойынша мекенжай мен картада тіркелген орын атауын іздеу.
async function getAddressFromCoordinates(
  latitude: number,
  longitude: number
): Promise<{ address: string; name: string }> {
  // Алдымен OpenStreetMap: ол кейбір нүктелер үшін ғимарат/орын атауын да береді.
  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
      `&lat=${encodeURIComponent(String(latitude))}` +
      `&lon=${encodeURIComponent(String(longitude))}` +
      `&zoom=18&addressdetails=1&accept-language=ru`;

    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) throw new Error(`OpenStreetMap error: ${response.status}`);

    const data = await response.json();
    const address =
      typeof data.display_name === 'string' ? data.display_name : '';
    const name = typeof data.name === 'string' ? data.name : '';

    if (address.trim() || name.trim()) return { address, name };
  } catch (error) {
    console.log('OpenStreetMap reverse geocoding error:', error);
  }

  // OpenStreetMap жауап бермесе, Expo Location мекенжайын қолданамыз.
  try {
    const result = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (result.length > 0) {
      const item = result[0];
      const address = [
        item.street,
        item.streetNumber,
        item.district,
        item.city,
        item.subregion,
        item.region,
      ]
        .filter(Boolean)
        .filter((value, index, array) => array.indexOf(value) === index)
        .join(', ');

      return { address, name: '' };
    }
  } catch (error) {
    console.log('Expo reverse geocoding error:', error);
  }

  return { address: '', name: '' };
}

export default function MapScreen() {
  const { scan_score, scan_status } = useLocalSearchParams<{ scan_score?: string; scan_status?: string }>();
  const scanHandled = useRef(false);

  const [region, setRegion] = useState(ALMATY_REGION);
  const [loading, setLoading] = useState(true);
  const [locationError, setLocationError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('');
  const [accessibilityStatus, setAccessibilityStatus] =
    useState<AccessibilityStatus>('accessible');

  const [filter, setFilter] = useState('Все');
  const [statusFilter, setStatusFilter] = useState('Все');

  const [places, setPlaces] = useState<AccessiblePlace[]>([]);

  const [formVisible, setFormVisible] = useState(false);
  const [coordinates, setCoordinates] =
    useState<Coordinates | null>(null);

  const [placeName, setPlaceName] = useState('');
  const [placeAddress, setPlaceAddress] = useState('');
  const [placeDescription, setPlaceDescription] = useState('');

  const [hasRamp, setHasRamp] = useState(false);
  const [hasStepFreeEntrance, setHasStepFreeEntrance] =
    useState(false);
  const [hasAccessibleToilet, setHasAccessibleToilet] =
    useState(false);

  const [saving, setSaving] = useState(false);
  const [addressLoading, setAddressLoading] = useState(false);

  // Inline add-place panel
  const [addPanelVisible, setAddPanelVisible] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<AccessibilityStatus | null>(null);

  // Мәселе туралы хабарлау
  const [reportMode, setReportMode] = useState(false);
  const [reportPanelVisible, setReportPanelVisible] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportCategory, setReportCategory] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportAddress, setReportAddress] = useState('');
  const [reportCoordinates, setReportCoordinates] = useState<Coordinates | null>(null);
  const [reportAddressLoading, setReportAddressLoading] = useState(false);
  const [reportSaving, setReportSaving] = useState(false);

  useEffect(() => {
    getUserLocation();
    loadPlaces();
  }, []);

  // If arriving from Scanner, pre-fill accessibility status and open add form.
  useEffect(() => {
    if (scan_status && !scanHandled.current) {
      scanHandled.current = true;
      const status: AccessibilityStatus =
        scan_status === 'inaccessible' ? 'inaccessible' : 'accessible';
      setAccessibilityStatus(status);
      // Prompt the user to tap a location on the map
      Alert.alert(
        scan_status === 'inaccessible' ? 'Қолжетімсіз нысан' : 'Қолжетімді нысан',
        `AI балы: ${scan_score ?? '—'}. Картадан нысанның орнын таңдаңыз.`,
      );
    }
  }, [scan_status]);

  async function getUserLocation() {
    try {
      const { status } =
        await Location.requestForegroundPermissionsAsync();

      if (status !== 'granted') {
        setLocationError(
          'Геолокация не предоставлена. Показана карта Алматы.'
        );
        return;
      }

      const location = await Location.getCurrentPositionAsync({});

      setRegion({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      });
    } catch {
      setLocationError('Не удалось определить местоположение.');
    } finally {
      setLoading(false);
    }
  }

  async function loadPlaces() {
    const { data, error } = await supabase
      .from('places')
      .select(
        'id, name, description, category, address, latitude, longitude, accessibility_status'
      )
      .eq('status', 'approved');

    if (error) {
      Alert.alert('Ошибка', 'Не удалось загрузить места с сервера.');
      console.log(error.message);
      return;
    }

    const loadedPlaces: AccessiblePlace[] = (data ?? [])
      .filter(
        (place) =>
          place.latitude != null && place.longitude != null
      )
      .map((place) => ({
        id: place.id,
        title: place.name,
        description: place.description ?? '',
        category: place.category ?? '',
        address: place.address ?? '',
        latitude: Number(place.latitude),
        longitude: Number(place.longitude),
        accessibilityStatus:
          place.accessibility_status === 'inaccessible'
            ? 'inaccessible'
            : 'accessible',
      }));

    setPlaces(loadedPlaces);
  }

  function openAddPanel() {
    setAddPanelVisible(true);
    setPendingStatus(null);
    setSelectedCategory('');
    setReportPanelVisible(false);
    setReportMode(false);
  }

  function closeAddPanel() {
    setAddPanelVisible(false);
    setPendingStatus(null);
    setSelectedCategory('');
  }

  function openReportPanel() {
    setReportPanelVisible(true);
    setReportCategory('');
    setReportMode(false);
    setAddPanelVisible(false);
    setPendingStatus(null);
    setSelectedCategory('');
  }

  function closeReportPanel() {
    setReportPanelVisible(false);
    setReportMode(false);
    setReportCategory('');
    setReportDescription('');
    setReportAddress('');
    setReportCoordinates(null);
  }

  function confirmAddSelection() {
    if (!pendingStatus || !selectedCategory) return;
    setAccessibilityStatus(pendingStatus);
    setAddPanelVisible(false);
    // selectedCategory stays set → map tap opens form
  }

  function closeReport() {
    setReportVisible(false);
    setReportMode(false);
    setReportPanelVisible(false);
    setReportCategory('');
    setReportDescription('');
    setReportAddress('');
    setReportCoordinates(null);
  }

  async function submitReport() {
    if (!reportCoordinates) {
      Alert.alert('Нүкте таңдалмаған', 'Алдымен картадан мәселе тұрған орынды таңда.');
      return;
    }
    if (!reportDescription.trim()) {
      Alert.alert('Сипаттама қажет', 'Мәселені қысқаша сипаттап жаз.');
      return;
    }
    if (!reportAddress.trim()) {
      Alert.alert('Мекенжай қажет', 'Мекенжайды енгіз немесе автоматты анықталғанын күт.');
      return;
    }

    setReportSaving(true);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;

      let userId = sessionData.session?.user.id;
      if (!userId) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
        userId = data.user?.id;
      }
      if (!userId) throw new Error('Пользователь не анықталды.');

      const { error } = await supabase.from('place_reports').insert({
        place_id: null,
        reporter_id: userId,
        category: reportCategory,
        description: reportDescription.trim(),
        status: 'pending',
        created_by: userId,
        address: reportAddress.trim(),
        latitude: reportCoordinates.latitude,
        longitude: reportCoordinates.longitude,
      });
      if (error) throw error;

      closeReport();
      Alert.alert('Хабарлама жіберілді!', 'Рақмет! Хабарлама модерацияға жіберілді.');
    } catch (error) {
      Alert.alert('Жіберу қатесі', error instanceof Error ? error.message : 'Хабарламаны жіберу мүмкін болмады.');
    } finally {
      setReportSaving(false);
    }
  }

  async function handleMapPress(event: MapPressEvent) {
    const coordinate = event.nativeEvent.coordinate;

    if (reportMode) {
      setReportCoordinates(coordinate);
      setReportVisible(true);
      setReportAddressLoading(true);
      setReportAddress('');
      try {
        const result = await getAddressFromCoordinates(coordinate.latitude, coordinate.longitude);
        if (result.address) setReportAddress(result.address);
      } catch (error) {
        console.log('Report address error:', error);
      } finally {
        setReportAddressLoading(false);
      }
      return;
    }

    if (!selectedCategory) return;

    setCoordinates(coordinate);
    setFormVisible(true);
    setAddressLoading(true);
    setPlaceAddress('');

    try {
      const result = await getAddressFromCoordinates(
        coordinate.latitude,
        coordinate.longitude
      );

      if (result.address) {
        setPlaceAddress(result.address);
      } else {
        Alert.alert(
          'Мекенжай анықталмады',
          'Бұл нүктенің мекенжайын автоматты түрде таба алмадық. Мекенжайды қолмен енгізе аласың.'
        );
      }

      // Нүктенің атауы карта деректерінде болса ғана автоматты толтырылады.
      // Кәдімгі көшеде немесе ғимараттан тыс нүктеде атау болмауы мүмкін.
      if (result.name) {
        setPlaceName(result.name);
      }
    } finally {
      setAddressLoading(false);
    }
  }

  function closeForm() {
    setFormVisible(false);
    setCoordinates(null);
    setSelectedCategory('');
    setPlaceName('');
    setPlaceAddress('');
    setPlaceDescription('');
    setHasRamp(false);
    setHasStepFreeEntrance(false);
    setHasAccessibleToilet(false);
  }

  async function submitPlace() {
    if (!placeName.trim()) {
      Alert.alert('Внимание', 'Введи название места.');
      return;
    }

    if (!placeAddress.trim()) {
      Alert.alert('Внимание', 'Введи адрес места.');
      return;
    }

    if (!coordinates) {
      Alert.alert('Ошибка', 'Не удалось определить координаты.');
      return;
    }

    setSaving(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) {
        Alert.alert('Ошибка входа', sessionError.message);
        return;
      }

      let userId = sessionData.session?.user.id;

      if (!userId) {
        const { data, error } =
          await supabase.auth.signInAnonymously();

        if (error) {
          Alert.alert('Ошибка входа', error.message);
          return;
        }

        userId = data.user?.id;
      }

      if (!userId) {
        Alert.alert('Ошибка', 'Не удалось определить пользователя.');
        return;
      }

      const { error } = await supabase.from('places').insert({
        name: placeName.trim(),
        description: placeDescription.trim(),
        city: 'Алматы',
        address: placeAddress.trim(),
        category: selectedCategory,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,

        accessibility_status: accessibilityStatus,

        wheelchair_access: hasRamp,
        step_free_entrance: hasStepFreeEntrance,
        accessible_toilet: hasAccessibleToilet,

        status: 'pending',
        created_by: userId,
      });

      if (error) {
        Alert.alert('Ошибка сохранения', error.message);
        console.log(error.message);
        return;
      }

      closeForm();

      Alert.alert(
        'Место отправлено!',
        'Спасибо за помощь! Информация отправлена на модерацию. После проверки место появится на карте.'
      );

      await loadPlaces();
    } catch (error) {
      Alert.alert(
        'Ошибка',
        error instanceof Error
          ? error.message
          : 'Не удалось сохранить место.'
      );
    } finally {
      setSaving(false);
    }
  }

  function showPlace(place: AccessiblePlace) {
    const statusText =
      place.accessibilityStatus === 'accessible'
        ? '🟢 Доступное место'
        : '🔴 Недоступное место';

    Alert.alert(
      place.title,
      `${statusText}\n\nКатегория: ${place.category}\nАдрес: ${place.address}\n\n${place.description || 'Описание отсутствует'}`,
      [{ text: 'Закрыть' }]
    );
  }

  const filteredPlaces = places.filter((place) => {
    const categoryMatches =
      filter === 'Все' || place.category === filter;

    const statusMatches =
      statusFilter === 'Все' ||
      place.accessibilityStatus === statusFilter;

    return categoryMatches && statusMatches;
  });

  const REPORT_CATEGORIES = [
    'Пандус жоқ / жарамсыз',
    'Лифт істемейді',
    'Өту жолы жабық',
    'Доступный туалет мәселесі',
    'Басқа мәселе',
  ];

  return (
    <SafeAreaView style={styles.container}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoBox}>
            <Ionicons name="map" size={18} color="#fff" />
          </View>
          <View>
            <Text style={styles.logo}>Карта города</Text>
            <Text style={styles.subtitle}>Алматы · доступность</Text>
          </View>
        </View>
        <View style={styles.legend}>
          <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: '#4CAF50' }]} /><Text style={styles.legendText}>Доступно</Text></View>
          <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: RED }]} /><Text style={styles.legendText}>Нет</Text></View>
        </View>
      </View>

      {/* ── Filters ── */}
      <View style={styles.filtersCard}>
        {/* Row 1 — status */}
        <View style={styles.filterRow}>
          <Text style={styles.filterLabel}>Доступность</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {[
              { label: 'Все', value: 'Все', dot: null },
              { label: 'Доступные', value: 'accessible', dot: '#4CAF50' },
              { label: 'Недоступные', value: 'inaccessible', dot: RED },
            ].map((item) => (
              <Pressable
                key={item.value}
                onPress={() => setStatusFilter(item.value)}
                style={[styles.chip, statusFilter === item.value && styles.chipActive]}
              >
                {item.dot && <View style={[styles.chipDot, { backgroundColor: item.dot }]} />}
                <Text style={[styles.chipText, statusFilter === item.value && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Divider */}
        <View style={styles.filterDivider} />

        {/* Row 2 — category */}
        <View style={styles.filterRow}>
          <Text style={styles.filterLabel}>Категория</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {[{ name: 'Все', icon: null as keyof typeof Ionicons.glyphMap | null }, ...CATEGORIES].map((item) => (
              <Pressable
                key={item.name}
                onPress={() => setFilter(item.name)}
                style={[styles.chip, filter === item.name && styles.chipActive]}
              >
                {item.icon && (
                  <Ionicons name={item.icon} size={12} color={filter === item.name ? GREEN : MUTED} style={{ marginRight: 4 }} />
                )}
                <Text style={[styles.chipText, filter === item.name && styles.chipTextActive]}>{item.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>

      {loading && (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={GREEN} />
          <Text style={styles.loadingText}>Определяем местоположение…</Text>
        </View>
      )}
      {!!locationError && <Text style={styles.locationError}>{locationError}</Text>}

      {/* ── Map ── */}
      <MapView
        style={styles.map}
        region={region}
        onRegionChangeComplete={setRegion}
        onPress={handleMapPress}
        showsUserLocation
        showsMyLocationButton
        showsCompass
      >
        {filteredPlaces.map((place) => (
          <Marker
            key={String(place.id)}
            coordinate={{ latitude: place.latitude, longitude: place.longitude }}
            title={place.title}
            description={place.category}
            pinColor={place.accessibilityStatus === 'accessible' ? '#4CAF50' : RED}
            onPress={() => showPlace(place)}
          />
        ))}
      </MapView>

      {/* ── Bottom panel ── */}
      {addPanelVisible ? (
        <View style={styles.panel}>
          <View style={styles.panelHandle} />
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>Жаңа орын қосу</Text>
            <Pressable style={styles.panelClose} onPress={closeAddPanel}>
              <Ionicons name="close" size={18} color={MUTED} />
            </Pressable>
          </View>

          <Text style={styles.panelLabel}>Қолжетімділік жағдайы</Text>
          <View style={styles.panelChipRow}>
            {([
              { label: 'Қолжетімді', value: 'accessible' as AccessibilityStatus, dot: '#4CAF50' },
              { label: 'Қолжетімсіз', value: 'inaccessible' as AccessibilityStatus, dot: RED },
            ]).map((item) => (
              <Pressable
                key={item.value}
                onPress={() => setPendingStatus(item.value)}
                style={[styles.panelChip, pendingStatus === item.value && styles.panelChipActive]}
              >
                <View style={[styles.chipDot, { backgroundColor: item.dot }]} />
                <Text style={[styles.panelChipText, pendingStatus === item.value && styles.panelChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.panelLabel}>Категория</Text>
          <View style={styles.panelChipRow}>
            {CATEGORIES.map((item) => (
              <Pressable
                key={item.name}
                onPress={() => setSelectedCategory(item.name)}
                style={[styles.panelChip, selectedCategory === item.name && styles.panelChipActive]}
              >
                <Ionicons name={item.icon} size={13} color={selectedCategory === item.name ? GREEN : MUTED} style={{ marginRight: 4 }} />
                <Text style={[styles.panelChipText, selectedCategory === item.name && styles.panelChipTextActive]}>
                  {item.name}
                </Text>
              </Pressable>
            ))}
          </View>

          {pendingStatus && selectedCategory ? (
            <Pressable style={styles.panelBtn} onPress={confirmAddSelection}>
              <Ionicons name="location-outline" size={16} color={GREEN} style={{ marginRight: 6 }} />
              <Text style={styles.panelBtnText}>Картадан нүктені таңда</Text>
            </Pressable>
          ) : (
            <View style={styles.panelHint}>
              <Ionicons name="information-circle-outline" size={15} color={MUTED} style={{ marginRight: 6 }} />
              <Text style={styles.panelHintText}>Жағдай мен категорияны таңда</Text>
            </View>
          )}
        </View>

      ) : reportPanelVisible ? (
        <View style={styles.panel}>
          <View style={styles.panelHandle} />
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>Мәселе туралы хабарлау</Text>
            <Pressable style={styles.panelClose} onPress={closeReportPanel}>
              <Ionicons name="close" size={18} color={MUTED} />
            </Pressable>
          </View>

          <Text style={styles.panelLabel}>Мәселе түрін таңда</Text>
          <View style={styles.reportChipList}>
            {REPORT_CATEGORIES.map((cat) => (
              <Pressable
                key={cat}
                onPress={() => {
                  setReportCategory(cat);
                  setReportMode(true);
                  setReportPanelVisible(false);
                }}
                style={[styles.reportChip, reportCategory === cat && styles.panelChipActive]}
              >
                <Ionicons name="flag-outline" size={13} color={reportCategory === cat ? GREEN : MUTED} style={{ marginRight: 6 }} />
                <Text style={[styles.reportChipText, reportCategory === cat && styles.panelChipTextActive]}>{cat}</Text>
              </Pressable>
            ))}
          </View>
        </View>

      ) : selectedCategory || reportMode ? (
        <View style={styles.hintBar}>
          <Ionicons name="location-outline" size={16} color={GREEN} style={{ marginRight: 8 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.selectedText}>{reportMode ? reportCategory : selectedCategory}</Text>
            <Text style={styles.hint}>Картадан нүктені басыңыз</Text>
          </View>
          <Pressable style={styles.cancelBtn} onPress={() => { setSelectedCategory(''); setReportMode(false); }}>
            <Ionicons name="close" size={16} color={MUTED} />
          </Pressable>
        </View>

      ) : (
        <View style={styles.actionButtons}>
          <Pressable style={styles.addButton} onPress={openAddPanel}>
            <Ionicons name="add" size={18} color={GREEN} style={{ marginRight: 6 }} />
            <Text style={styles.addButtonText}>Добавить место</Text>
          </Pressable>
          <Pressable style={styles.reportButton} onPress={openReportPanel}>
            <Ionicons name="flag-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.reportBtnText}>Хабарлау</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.bottomInfo}>
        <Ionicons name="checkmark-circle-outline" size={13} color={MUTED} style={{ marginRight: 5 }} />
        <Text style={styles.bottomText}>{filteredPlaces.length} мест · новые появятся после модерации</Text>
      </View>

      <Modal
        visible={formVisible}
        animationType="slide"
        transparent
        onRequestClose={closeForm}
      >
        <KeyboardAvoidingView
          style={styles.modalBackground}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.modalTitle}>
                Новое место
              </Text>

              <Text style={styles.modalSubtitle}>
                Заполни информацию о месте
              </Text>

              <View
                style={[
                  styles.statusBadge,
                  accessibilityStatus === 'accessible'
                    ? styles.accessibleBadge
                    : styles.inaccessibleBadge,
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={[styles.dot, { backgroundColor: accessibilityStatus === 'accessible' ? '#4CAF50' : RED }]} />
                  <Text style={styles.statusBadgeText}>
                    {accessibilityStatus === 'accessible' ? 'Доступное место' : 'Недоступное место'}
                  </Text>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Категория</Text>

              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>
                  {selectedCategory}
                </Text>
              </View>

              <Text style={styles.fieldLabel}>
                Название места *
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Например: ТРЦ Dostyk Plaza"
                placeholderTextColor="#9AA59E"
                value={placeName}
                onChangeText={setPlaceName}
              />

              <Text style={styles.fieldLabel}>Координаты выбранной точки</Text>
              <Text style={styles.coordinateText}>
                {coordinates
                  ? `${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)}`
                  : 'Координаты не выбраны'}
              </Text>

              <Text style={styles.fieldLabel}>Адрес *</Text>

              <TextInput
                style={styles.input}
                placeholder={
                  addressLoading
                    ? 'Определяем адрес...'
                    : 'Адрес места'
                }
                placeholderTextColor="#9AA59E"
                value={placeAddress}
                onChangeText={setPlaceAddress}
              />

              {addressLoading ? (
                <Text style={styles.hint}>
                  Определяем адрес по координатам...
                </Text>
              ) : !placeAddress ? (
                <Text style={styles.hint}>
                  Адрес не определился автоматически — введи его вручную.
                </Text>
              ) : null}

              <Text style={styles.fieldLabel}>Описание</Text>

              <TextInput
                style={[styles.input, styles.descriptionInput]}
                placeholder="Расскажи подробнее о месте..."
                placeholderTextColor="#9AA59E"
                value={placeDescription}
                onChangeText={setPlaceDescription}
                multiline
                textAlignVertical="top"
              />

              <Text style={styles.sectionTitle}>
                Условия доступности
              </Text>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  Есть пандус
                </Text>
                <Switch
                  value={hasRamp}
                  onValueChange={setHasRamp}
                  trackColor={{ false: '#3F3F46', true: ACCENT }}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  Безбарьерный вход
                </Text>
                <Switch
                  value={hasStepFreeEntrance}
                  onValueChange={setHasStepFreeEntrance}
                  trackColor={{ false: '#3F3F46', true: ACCENT }}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  Доступный туалет
                </Text>
                <Switch
                  value={hasAccessibleToilet}
                  onValueChange={setHasAccessibleToilet}
                  trackColor={{ false: '#3F3F46', true: ACCENT }}
                />
              </View>

              <Text style={styles.requiredNote}>
                * Обязательные поля
              </Text>

              <Pressable
                style={[
                  styles.submitButton,
                  saving && styles.disabledButton,
                ]}
                onPress={submitPlace}
                disabled={saving || addressLoading}
              >
                {saving ? (
                  <ActivityIndicator color={GREEN} />
                ) : (
                  <>
                    <Ionicons name="checkmark-outline" size={16} color={GREEN} style={{ marginRight: 6 }} />
                    <Text style={styles.submitButtonText}>Отправить на модерацию</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={styles.closeButton}
                onPress={closeForm}
                disabled={saving}
              >
                <Text style={styles.closeButtonText}>
                  Отмена
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={reportVisible}
        animationType="slide"
        transparent
        onRequestClose={closeReport}
      >
        <KeyboardAvoidingView
          style={styles.modalBackground}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Мәселе туралы хабарлау</Text>
              <Text style={styles.modalSubtitle}>Хабарлама модерацияға жіберіледі</Text>

              <Text style={styles.fieldLabel}>Мәселе түрі</Text>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>{reportCategory}</Text>
              </View>

              <Text style={styles.fieldLabel}>Координаттар</Text>
              <Text style={styles.coordinateText}>
                {reportCoordinates
                  ? `${reportCoordinates.latitude.toFixed(6)}, ${reportCoordinates.longitude.toFixed(6)}`
                  : 'Координаттар таңдалмаған'}
              </Text>

              <Text style={styles.fieldLabel}>Мекенжай *</Text>
              <TextInput
                style={styles.input}
                placeholder={reportAddressLoading ? 'Мекенжай анықталуда...' : 'Мекенжай'}
                placeholderTextColor="#9AA59E"
                value={reportAddress}
                onChangeText={setReportAddress}
              />
              {reportAddressLoading ? <Text style={styles.hint}>Мекенжай автоматты анықталуда...</Text> : null}

              <Text style={styles.fieldLabel}>Мәселенің сипаттамасы *</Text>
              <TextInput
                style={[styles.input, styles.descriptionInput]}
                placeholder="Мысалы: кіреберістегі пандус жабық немесе сынған..."
                placeholderTextColor="#9AA59E"
                value={reportDescription}
                onChangeText={setReportDescription}
                multiline
                textAlignVertical="top"
              />

              <Pressable
                style={[styles.submitButton, reportSaving && styles.disabledButton]}
                onPress={submitReport}
                disabled={reportSaving || reportAddressLoading}
              >
                {reportSaving ? <ActivityIndicator color={GREEN} /> : (
                <>
                  <Ionicons name="send-outline" size={15} color={GREEN} style={{ marginRight: 6 }} />
                  <Text style={styles.submitButtonText}>Хабарламаны жіберу</Text>
                </>
                )}
              </Pressable>
              <Pressable style={styles.closeButton} onPress={closeReport} disabled={reportSaving}>
                <Text style={styles.closeButtonText}>Болдырмау</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },

  /* Header */
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  logo: { fontSize: 16, fontWeight: '800', color: TEXT },
  subtitle: { fontSize: 11, color: MUTED, marginTop: 1 },
  legend: { flexDirection: 'row', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: MUTED },

  /* Filters card */
  filtersCard: {
    marginHorizontal: 12, marginBottom: 8,
    backgroundColor: SURFACE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER,
    overflow: 'hidden',
  },
  filterRow: { paddingVertical: 10, paddingHorizontal: 14 },
  filterLabel: { fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.5, marginBottom: 8, textTransform: 'uppercase' },
  filterDivider: { height: 1, backgroundColor: BORDER, marginHorizontal: 14 },
  chipRow: { gap: 6, paddingRight: 14 },
  chip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 11, paddingVertical: 6,
    borderRadius: 20, backgroundColor: BG,
    borderWidth: 1, borderColor: BORDER,
  },
  chipActive: { backgroundColor: ACCENT, borderColor: GREEN },
  chipDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  chipText: { color: MUTED, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: GREEN },

  /* Map */
  map: { flex: 1, marginHorizontal: 12, borderRadius: 18, overflow: 'hidden' },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 5, gap: 6 },
  loadingText: { color: MUTED, fontSize: 11 },
  locationError: { color: RED, textAlign: 'center', fontSize: 11, marginBottom: 4 },

  /* Bottom action buttons */
  actionButtons: { flexDirection: 'row', gap: 8, marginHorizontal: 12, marginTop: 8, marginBottom: 4 },
  addButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: ACCENT, paddingVertical: 13, borderRadius: 100,
  },
  reportButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: RED, paddingVertical: 13, paddingHorizontal: 20, borderRadius: 100,
  },
  addButtonText: { color: GREEN, fontSize: 14, fontWeight: '700' },
  reportBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },

  /* Hint bar (after selection, before map tap) */
  hintBar: {
    marginHorizontal: 12, marginTop: 8, marginBottom: 4,
    backgroundColor: SURFACE, borderRadius: 14, padding: 12,
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: BORDER,
  },
  selectedText: { fontWeight: '700', color: TEXT, fontSize: 13 },
  hint: { color: MUTED, fontSize: 11, marginTop: 2 },
  cancelBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },

  /* Inline panel (add / report) */
  panel: {
    marginHorizontal: 12, marginTop: 8, marginBottom: 4,
    backgroundColor: SURFACE, borderRadius: 20,
    borderWidth: 1, borderColor: BORDER,
    padding: 16,
  },
  panelHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: BORDER, alignSelf: 'center', marginBottom: 12 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  panelTitle: { fontSize: 16, fontWeight: '800', color: TEXT },
  panelClose: { width: 28, height: 28, borderRadius: 14, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },
  panelLabel: { fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 8 },
  panelChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  panelChip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 9,
    borderRadius: 100, backgroundColor: BG,
    borderWidth: 1.5, borderColor: BORDER,
  },
  panelChipActive: { backgroundColor: ACCENT, borderColor: GREEN },
  panelChipText: { fontSize: 13, fontWeight: '600', color: MUTED },
  panelChipTextActive: { color: GREEN },
  panelBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: ACCENT, borderRadius: 100, paddingVertical: 13, marginTop: 4,
  },
  panelBtnText: { color: GREEN, fontSize: 14, fontWeight: '700' },
  panelHint: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  panelHintText: { color: MUTED, fontSize: 12 },

  /* Report panel chips */
  reportChipList: { gap: 6 },
  reportChip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, backgroundColor: BG,
    borderWidth: 1, borderColor: BORDER,
  },
  reportChipText: { fontSize: 13, fontWeight: '600', color: TEXT },

  /* Bottom info bar */
  bottomInfo: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: BORDER,
  },
  bottomText: { fontSize: 11, color: MUTED, flex: 1 },
  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: SURFACE,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 30,
    maxHeight: '90%',
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  modalTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: TEXT,
  },
  modalSubtitle: {
    fontSize: 13,
    color: MUTED,
    marginTop: 5,
    marginBottom: 18,
  },
  statusBadge: {
    padding: 12,
    borderRadius: 11,
    marginBottom: 8,
  },
  accessibleBadge: {
    backgroundColor: '#E8F5E9',
  },
  inaccessibleBadge: {
    backgroundColor: '#FFEBEE',
  },
  statusBadgeText: {
    fontWeight: '700',
    color: TEXT,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: TEXT,
    marginBottom: 7,
    marginTop: 12,
  },
  categoryBadge: {
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 11,
  },
  categoryBadgeText: {
    color: ACCENT,
    fontWeight: '700',
  },
  input: {
    backgroundColor: BG,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 14,
    color: TEXT,
  },
  coordinateText: {
    color: ACCENT,
    fontSize: 13,
    fontWeight: '700',
    backgroundColor: '#E8F5E9',
    padding: 11,
    borderRadius: 10,
  },
  descriptionInput: {
    minHeight: 90,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: TEXT,
    marginTop: 23,
    marginBottom: 7,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  switchLabel: {
    fontSize: 13,
    color: TEXT,
    flex: 1,
  },
  requiredNote: {
    color: MUTED,
    fontSize: 11,
    marginTop: 14,
    marginBottom: 12,
  },
  submitButton: {
    backgroundColor: ACCENT,
    borderRadius: 100,
    padding: 15,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '700',
  },
  closeButton: {
    alignItems: 'center',
    padding: 14,
  },
  closeButtonText: {
    color: MUTED,
    fontWeight: '600',
  },
});