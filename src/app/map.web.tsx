
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';
import { supabase } from '../Lib/supabase';

declare global {
  interface Window {
    L: any;
  }
}

type Place = {
  id: string;
  name: string;
  address: string;
  category: string;
  description: string | null;
  latitude: number;
  longitude: number;
  accessibility_status: 'accessible' | 'inaccessible';
};

type Coordinates = {
  latitude: number;
  longitude: number;
};

const GREEN = '#26745E';
const RED = '#C74747';
const DARK = '#183D32';

const CATEGORIES = [
  'Пандус',
  'Лифт',
  'Доступный туалет',
  'Безбарьерный вход',
];

const REPORT_CATEGORIES = [
  'Пандус жоқ немесе жарамсыз',
  'Лифт істемейді',
  'Өту жолы жабық немесе кедергі бар',
  'Доступный туалет мәселесі',
  'Басқа мәселе',
];

function loadLeaflet(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.L) {
      resolve();
      return;
    }

    if (!document.querySelector('#leaflet-css')) {
      const css = document.createElement('link');
      css.id = 'leaflet-css';
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
    }

    const existing = document.querySelector(
      '#leaflet-script'
    ) as HTMLScriptElement | null;

    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(), { once: true });

      if (window.L) resolve();
      return;
    }

    const script = document.createElement('script');
    script.id = 'leaflet-script';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

    script.onload = () => resolve();
    script.onerror = () => reject(
      new Error('Карта жүктелмеді. Интернет байланысын тексер.')
    );

    document.body.appendChild(script);
  });
}

async function getAddress(latitude: number, longitude: number) {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=ru`
    );

    if (!response.ok) return '';

    const data = await response.json();
    return data.display_name || '';
  } catch {
    return '';
  }
}

function getMarkerIcon(status: string) {
  const color = status === 'inaccessible' ? RED : GREEN;

  return window.L.divIcon({
    className: '',
    html: `<div style="
      width:18px;
      height:18px;
      border-radius:50%;
      background:${color};
      border:3px solid white;
      box-shadow:0 1px 5px #555;
    "></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };

    return entities[character];
  });
}

export default function MapWebScreen() {
  const { scan_score, scan_status } = useLocalSearchParams<{ scan_score?: string; scan_status?: string }>();
  const scanHandled = useRef(false);

  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerLayer = useRef<any>(null);
  const mapClickRef = useRef<(coords: Coordinates) => void>(() => {});

  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [mapLoading, setMapLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('Все');
  const [statusFilter, setStatusFilter] = useState('Все');

  const [mode, setMode] = useState<'add' | 'report' | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [accessibilityStatus, setAccessibilityStatus] =
    useState<'accessible' | 'inaccessible'>('accessible');

  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [address, setAddress] = useState('');
  const [addressLoading, setAddressLoading] = useState(false);

  const [placeName, setPlaceName] = useState('');
  const [description, setDescription] = useState('');
  const [hasRamp, setHasRamp] = useState(false);
  const [hasStepFreeEntrance, setHasStepFreeEntrance] = useState(false);
  const [hasAccessibleToilet, setHasAccessibleToilet] = useState(false);

  const [saving, setSaving] = useState(false);

  const [reportCategory, setReportCategory] = useState('');
  const [reportDescription, setReportDescription] = useState('');

  const loadPlaces = useCallback(async () => {
    setLoading(true);
    setError('');

    const { data, error } = await supabase
      .from('places')
      .select(
        'id, name, address, category, description, latitude, longitude, accessibility_status'
      )
      .eq('status', 'approved')
      .order('created_at', { ascending: false });

    if (error) {
      setError('Орындарды жүктеу мүмкін болмады: ' + error.message);
      setPlaces([]);
    } else {
      setPlaces((data || []) as Place[]);
    }

    setLoading(false);
  }, []);

  // If arriving from Scanner, pre-fill accessibility status.
  useEffect(() => {
    if (scan_status && !scanHandled.current) {
      scanHandled.current = true;
      const status: 'accessible' | 'inaccessible' =
        scan_status === 'inaccessible' ? 'inaccessible' : 'accessible';
      setAccessibilityStatus(status);
      setMode('add');
      setMessage(`AI балы: ${scan_score ?? '—'}. Картадан нысанның орнын таңдаңыз.`);
    }
  }, [scan_status]);

  // Картаны іске қосу
  useEffect(() => {
    let cancelled = false;

    async function initializeMap() {
      try {
        await loadLeaflet();

        if (cancelled || !mapContainer.current || mapRef.current) return;

        const map = window.L.map(mapContainer.current).setView(
          [43.2389, 76.8897],
          13
        );

        window.L.tileLayer(
          'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19,
          }
        ).addTo(map);

        mapRef.current = map;
        markerLayer.current = window.L.layerGroup().addTo(map);

        map.on('click', (event: any) => {
          mapClickRef.current({
            latitude: event.latlng.lat,
            longitude: event.latlng.lng,
          });
        });

        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              if (cancelled || !mapRef.current) return;

              const lat = position.coords.latitude;
              const lng = position.coords.longitude;

              mapRef.current.setView([lat, lng], 15);

              window.L.circleMarker([lat, lng], {
                radius: 8,
                color: '#2476D2',
                fillColor: '#2476D2',
                fillOpacity: 0.9,
              })
                .addTo(mapRef.current)
                .bindPopup('Сіздің орналасқан жеріңіз');
            },
            () => {
              // Геолокация берілмесе, Алматы картасы көрсетіледі.
            }
          );
        }

        setMapLoading(false);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Картаны ашу мүмкін болмады.'
        );
        setMapLoading(false);
      }
    }

    initializeMap();
    loadPlaces();

    return () => {
      cancelled = true;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerLayer.current = null;
      }
    };
  }, [loadPlaces]);

  // Картадағы маркерлерді жаңарту
  useEffect(() => {
    if (!markerLayer.current || !window.L) return;

    markerLayer.current.clearLayers();

    const filtered = places.filter((place) => {
      const categoryMatches =
        categoryFilter === 'Все' || place.category === categoryFilter;

      const statusMatches =
        statusFilter === 'Все' ||
        place.accessibility_status === statusFilter;

      return (
        categoryMatches &&
        statusMatches &&
        Number.isFinite(Number(place.latitude)) &&
        Number.isFinite(Number(place.longitude))
      );
    });

    filtered.forEach((place) => {
      const marker = window.L.marker(
        [Number(place.latitude), Number(place.longitude)],
        { icon: getMarkerIcon(place.accessibility_status) }
      );

      const status =
        place.accessibility_status === 'accessible'
          ? '🟢 Қолжетімді'
          : '🔴 Қолжетімсіз';

      marker.bindPopup(`
        <div style="min-width:180px">
          <strong>${escapeHtml(place.name)}</strong>
          <p>${escapeHtml(place.category || '')}</p>
          <p>${escapeHtml(place.address || '')}</p>
          <b>${status}</b>
          <p>${escapeHtml(place.description || '')}</p>
        </div>
      `);

      marker.addTo(markerLayer.current);
    });
  }, [places, categoryFilter, statusFilter]);

  // Картадан нүкте таңдау
  const handleMapClick = useCallback(
    async (coords: Coordinates) => {
      if (!mode) {
        setMessage('Алдымен орын қосу немесе мәселе хабарлау батырмасын таңда.');
        return;
      }

      if (!selectedCategory) {
        setMessage('Алдымен категорияны таңда.');
        return;
      }

      setCoordinates(coords);
      setAddress('');
      setAddressLoading(true);
      setMessage('');

      if (mapRef.current) {
        window.L.circleMarker(
          [coords.latitude, coords.longitude],
          {
            radius: 8,
            color: '#183D32',
            fillColor: '#26745E',
            fillOpacity: 0.8,
          }
        )
          .addTo(mapRef.current)
          .bindPopup('Таңдалған нүкте')
          .openPopup();
      }

      const foundAddress = await getAddress(
        coords.latitude,
        coords.longitude
      );

      setAddress(foundAddress);
      setAddressLoading(false);

      if (!foundAddress) {
        setMessage('Мекенжай автоматты анықталмады. Қолмен енгіз.');
      }
    },
    [mode, selectedCategory]
  );

  useEffect(() => {
    mapClickRef.current = handleMapClick;
  }, [handleMapClick]);

  function startAddPlace() {
    setMode('add');
    setSelectedCategory('');
    setCoordinates(null);
    setMessage('Қолжетімділік түрін және категорияны таңда, кейін картадан нүктені бас.');
  }

  function startReport() {
    setMode('report');
    setSelectedCategory('');
    setCoordinates(null);
    setMessage('Мәселе түрін таңда, кейін картадан мәселе тұрған нүктені бас.');
  }

  function cancelAction() {
    setMode(null);
    setSelectedCategory('');
    setCoordinates(null);
    setAddress('');
    setPlaceName('');
    setDescription('');
    setReportDescription('');
    setReportCategory('');
    setMessage('');
  }

  async function getUserId() {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    let userId = sessionData.session?.user.id;

    if (!userId) {
      const { data, error } = await supabase.auth.signInAnonymously();

      if (error) throw error;

      userId = data.user?.id;
    }

    if (!userId) {
      throw new Error('Пайдаланушы анықталмады.');
    }

    return userId;
  }

  async function submitPlace() {
    if (!coordinates) {
      setMessage('Алдымен картадан нүкте таңда.');
      return;
    }

    if (!placeName.trim() || !address.trim()) {
      setMessage('Орын атауы мен мекенжайын толтыр.');
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      const userId = await getUserId();

      const { error } = await supabase.from('places').insert({
        name: placeName.trim(),
        description: description.trim(),
        city: 'Алматы',
        address: address.trim(),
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

      if (error) throw error;

      cancelAction();
      setMessage('Орын модерацияға жіберілді. Тексерілгеннен кейін картада пайда болады.');
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : 'Орынды жіберу мүмкін болмады.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function submitReport() {
    if (!coordinates) {
      setMessage('Алдымен картадан мәселе тұрған нүктені таңда.');
      return;
    }

    if (!address.trim() || !reportDescription.trim()) {
      setMessage('Мекенжай мен мәселенің сипаттамасын толтыр.');
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      const userId = await getUserId();

      const { error } = await supabase.from('place_reports').insert({
        place_id: null,
        reporter_id: userId,
        category: selectedCategory,
        description: reportDescription.trim(),
        status: 'pending',
        created_by: userId,
        address: address.trim(),
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      });

      if (error) throw error;

      cancelAction();
      setMessage('Хабарлама модерацияға жіберілді. Рақмет!');
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : 'Хабарламаны жіберу мүмкін болмады.'
      );
    } finally {
      setSaving(false);
    }
  }

  const filteredCount = places.filter((place) => {
    const categoryMatches =
      categoryFilter === 'Все' || place.category === categoryFilter;
    const statusMatches =
      statusFilter === 'Все' ||
      place.accessibility_status === statusFilter;

    return categoryMatches && statusMatches;
  }).length;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>Qala Dosty</Text>
        <Text style={styles.headerSubtitle}>
          Алматы қаласындағы қолжетімді орындар картасы
        </Text>
      </View>

      {/* Map first – visible immediately without scrolling */}
      <View style={styles.mapHeader}>
        <Text style={styles.sectionTitle}>Қала картасы</Text>
        <View style={styles.legend}>
          <Text style={styles.legendText}>🟢 Қолжетімді</Text>
          <Text style={styles.legendText}>🔴 Қолжетімсіз</Text>
        </View>
        <Text style={styles.mapHint}>
          {mode && selectedCategory
            ? 'Нүктені таңдау үшін картаны бас'
            : 'Маркерлерді басып, орын туралы ақпаратты көр'}
        </Text>
      </View>

      <View style={styles.mapBox}>
        <div
          ref={mapContainer}
          style={{
            height: '100%',
            width: '100%',
            minHeight: '420px',
            borderRadius: '15px',
            zIndex: 1,
          }}
        />
        {mapLoading ? (
          <View style={styles.mapLoading}>
            <ActivityIndicator size="large" color={GREEN} />
            <Text style={styles.mapLoadingText}>Карта жүктелуде...</Text>
          </View>
        ) : null}
      </View>

      {/* Filters – below map */}
      <View style={styles.filterSection}>
        <Text style={styles.filterTitle}>Қолжетімділік</Text>
        <View style={styles.chipRow}>
          {[
            { label: 'Барлығы', value: 'Все' },
            { label: '🟢 Қолжетімді', value: 'accessible' },
            { label: '🔴 Қолжетімсіз', value: 'inaccessible' },
          ].map((item) => (
            <Pressable
              key={item.value}
              onPress={() => setStatusFilter(item.value)}
              style={[
                styles.chip,
                statusFilter === item.value && styles.activeChip,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  statusFilter === item.value && styles.activeChipText,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.filterSection}>
        <Text style={styles.filterTitle}>Категория</Text>
        <View style={styles.chipRow}>
          {['Все', ...CATEGORIES].map((item) => (
            <Pressable
              key={item}
              onPress={() => setCategoryFilter(item)}
              style={[
                styles.chip,
                categoryFilter === item && styles.activeChip,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  categoryFilter === item && styles.activeChipText,
                ]}
              >
                {item}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {!mode ? (
        <View style={styles.actionRow}>
          <Pressable style={styles.addButton} onPress={startAddPlace}>
            <Text style={styles.actionText}>＋ Орын қосу</Text>
          </Pressable>
          <Pressable style={styles.reportButton} onPress={startReport}>
            <Text style={styles.actionText}>⚑ Мәселе хабарлау</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actionPanel}>
          <Text style={styles.panelTitle}>
            {mode === 'add' ? 'Жаңа орын қосу' : 'Мәселе туралы хабарлау'}
          </Text>

          {mode === 'add' ? (
            <>
              <Text style={styles.label}>Қолжетімділік жағдайы</Text>
              <View style={styles.chipRow}>
                <Pressable
                  style={[
                    styles.chip,
                    accessibilityStatus === 'accessible' && styles.activeChip,
                  ]}
                  onPress={() => setAccessibilityStatus('accessible')}
                >
                  <Text style={styles.chipText}>🟢 Қолжетімді</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.chip,
                    accessibilityStatus === 'inaccessible' && styles.activeChip,
                  ]}
                  onPress={() => setAccessibilityStatus('inaccessible')}
                >
                  <Text style={styles.chipText}>🔴 Қолжетімсіз</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>Категория</Text>
              <View style={styles.chipRow}>
                {CATEGORIES.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setSelectedCategory(item)}
                    style={[
                      styles.chip,
                      selectedCategory === item && styles.activeChip,
                    ]}
                  >
                    <Text style={styles.chipText}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.label}>Мәселе түрі</Text>
              <View style={styles.chipRow}>
                {REPORT_CATEGORIES.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setSelectedCategory(item)}
                    style={[
                      styles.chip,
                      selectedCategory === item && styles.activeChip,
                    ]}
                  >
                    <Text style={styles.chipText}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <Text style={styles.hint}>
            {selectedCategory
              ? 'Енді картадан қажетті нүктені бас.'
              : 'Алдымен категорияны таңда.'}
          </Text>

          <Pressable style={styles.cancelButton} onPress={cancelAction}>
            <Text style={styles.cancelText}>Болдырмау</Text>
          </Pressable>
        </View>
      )}

      {message ? (
        <View style={styles.messageBox}>
          <Text style={styles.messageText}>{message}</Text>
        </View>
      ) : null}

      {coordinates ? (
        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Таңдалған нүкте</Text>
          <Text style={styles.coordinates}>
            {coordinates.latitude.toFixed(6)}, {coordinates.longitude.toFixed(6)}
          </Text>

          <Text style={styles.label}>Мекенжай</Text>
          <TextInput
            style={styles.input}
            value={address}
            onChangeText={setAddress}
            placeholder={
              addressLoading ? 'Мекенжай анықталуда...' : 'Мекенжайды енгіз'
            }
          />

          {addressLoading ? (
            <Text style={styles.hint}>Мекенжай автоматты анықталуда...</Text>
          ) : null}

          {mode === 'add' ? (
            <>
              <Text style={styles.label}>Орын атауы *</Text>
              <TextInput
                style={styles.input}
                value={placeName}
                onChangeText={setPlaceName}
                placeholder="Мысалы: Dostyk Plaza"
              />

              <Text style={styles.label}>Сипаттама</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Орын туралы ақпарат..."
                multiline
              />

              <Text style={styles.label}>Қолжетімділік шарттары</Text>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Пандус бар</Text>
                <Switch value={hasRamp} onValueChange={setHasRamp} />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Кедергісіз кіреберіс</Text>
                <Switch
                  value={hasStepFreeEntrance}
                  onValueChange={setHasStepFreeEntrance}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Қолжетімді дәретхана</Text>
                <Switch
                  value={hasAccessibleToilet}
                  onValueChange={setHasAccessibleToilet}
                />
              </View>

              <Pressable
                style={[styles.submitButton, saving && styles.disabled]}
                onPress={submitPlace}
                disabled={saving || addressLoading}
              >
                <Text style={styles.submitText}>
                  {saving ? 'Жіберілуде...' : 'Модерацияға жіберу'}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.label}>Мәселенің сипаттамасы *</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={reportDescription}
                onChangeText={setReportDescription}
                placeholder="Мәселені қысқаша сипатта..."
                multiline
              />

              <Pressable
                style={[styles.submitButton, saving && styles.disabled]}
                onPress={submitReport}
                disabled={saving || addressLoading}
              >
                <Text style={styles.submitText}>
                  {saving ? 'Жіберілуде...' : 'Хабарламаны жіберу'}
                </Text>
              </Pressable>
            </>
          )}

          <Pressable style={styles.cancelButton} onPress={cancelAction}>
            <Text style={styles.cancelText}>Болдырмау</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.placesSection}>
        <View style={styles.placesHeader}>
          <View>
            <Text style={styles.sectionTitle}>Тексерілген орындар</Text>
            <Text style={styles.mapHint}>
              Картада көрсетілген орындар: {filteredCount}
            </Text>
          </View>

          <Pressable style={styles.refresh} onPress={loadPlaces}>
            <Text style={styles.refreshText}>Жаңарту</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={GREEN} />
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : filteredCount === 0 ? (
          <Text style={styles.empty}>Әзірге тексерілген орындар жоқ.</Text>
        ) : (
          places
            .filter((place) => {
              const categoryMatches =
                categoryFilter === 'Все' || place.category === categoryFilter;
              const statusMatches =
                statusFilter === 'Все' ||
                place.accessibility_status === statusFilter;

              return categoryMatches && statusMatches;
            })
            .map((place) => (
              <Pressable
                key={place.id}
                style={styles.card}
                onPress={() => {
                  if (mapRef.current) {
                    mapRef.current.setView(
                      [Number(place.latitude), Number(place.longitude)],
                      17
                    );
                  }
                }}
              >
                <Text style={styles.placeName}>{place.name}</Text>
                <Text style={styles.category}>{place.category}</Text>
                <Text style={styles.address}>{place.address}</Text>

                {place.description ? (
                  <Text style={styles.description}>{place.description}</Text>
                ) : null}

                <Text
                  style={[
                    styles.status,
                    {
                      color:
                        place.accessibility_status === 'accessible'
                          ? GREEN
                          : RED,
                    },
                  ]}
                >
                  {place.accessibility_status === 'accessible'
                    ? '🟢 Қолжетімді'
                    : '🔴 Қолжетімсіз'}
                </Text>

                <Text style={styles.cardHint}>Картадан көру →</Text>
              </Pressable>
            ))
        )}
      </View>

      <Text style={styles.footer}>Qala Dosty © 2026</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F8F5',
  },
  header: {
    padding: 24,
    backgroundColor: DARK,
  },
  logo: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#D7E5DD',
    fontSize: 14,
    marginTop: 8,
  },
  intro: {
    margin: 16,
    padding: 18,
    borderRadius: 15,
    backgroundColor: '#E5F1EB',
  },
  introTitle: {
    color: DARK,
    fontSize: 19,
    fontWeight: 'bold',
  },
  introText: {
    color: '#53675E',
    marginTop: 7,
    lineHeight: 21,
  },
  legend: {
    flexDirection: 'row',
    gap: 20,
    paddingHorizontal: 18,
    marginBottom: 15,
  },
  legendText: {
    color: DARK,
    fontSize: 13,
  },
  filterSection: {
    marginBottom: 14,
  },
  filterTitle: {
    fontWeight: 'bold',
    color: DARK,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    backgroundColor: '#E9EEEA',
    borderRadius: 20,
  },
  activeChip: {
    backgroundColor: GREEN,
  },
  chipText: {
    color: DARK,
    fontSize: 12,
    fontWeight: '600',
  },
  activeChipText: {
    color: '#FFFFFF',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 9,
    marginHorizontal: 16,
    marginBottom: 14,
  },
  addButton: {
    flex: 1,
    backgroundColor: GREEN,
    padding: 14,
    borderRadius: 11,
    alignItems: 'center',
  },
  reportButton: {
    flex: 1,
    backgroundColor: RED,
    padding: 14,
    borderRadius: 11,
    alignItems: 'center',
  },
  actionText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  actionPanel: {
    margin: 16,
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  panelTitle: {
    fontSize: 19,
    color: DARK,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  label: {
    color: DARK,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 7,
  },
  hint: {
    color: '#718078',
    fontSize: 12,
    marginTop: 8,
  },
  cancelButton: {
    padding: 13,
    alignItems: 'center',
  },
  cancelText: {
    color: RED,
    fontWeight: 'bold',
  },
  messageBox: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 13,
    backgroundColor: '#E5F1EB',
    borderRadius: 10,
  },
  messageText: {
    color: DARK,
    lineHeight: 20,
  },
  mapHeader: {
    paddingHorizontal: 17,
    marginBottom: 10,
  },
  sectionTitle: {
    color: DARK,
    fontSize: 21,
    fontWeight: 'bold',
  },
  mapHint: {
    color: '#718078',
    fontSize: 12,
    marginTop: 5,
  },
  mapBox: {
    height: 430,
    marginHorizontal: 16,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: '#E5EAE5',
    position: 'relative',
  },
  mapLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F6F8F5',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  mapLoadingText: {
    color: DARK,
    marginTop: 10,
  },
  form: {
    margin: 16,
    padding: 18,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
  },
  coordinates: {
    color: GREEN,
    backgroundColor: '#E5F1EB',
    padding: 11,
    borderRadius: 8,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#DDE5DE',
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    padding: 12,
    color: DARK,
  },
  textArea: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5EAE6',
  },
  switchLabel: {
    color: DARK,
    flex: 1,
  },
  submitButton: {
    backgroundColor: GREEN,
    padding: 15,
    borderRadius: 11,
    alignItems: 'center',
    marginTop: 18,
  },
  submitText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  disabled: {
    opacity: 0.5,
  },
  placesSection: {
    padding: 16,
  },
  placesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  refresh: {
    backgroundColor: GREEN,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 9,
  },
  refreshText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  placeName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: DARK,
  },
  category: {
    color: GREEN,
    marginTop: 6,
  },
  address: {
    color: '#555555',
    marginTop: 8,
  },
  description: {
    color: '#555555',
    marginTop: 8,
  },
  status: {
    fontWeight: 'bold',
    marginTop: 12,
  },
  cardHint: {
    color: GREEN,
    fontSize: 12,
    marginTop: 8,
  },
  empty: {
    color: '#718078',
    marginTop: 12,
  },
  error: {
    color: RED,
    marginTop: 12,
  },
  footer: {
    textAlign: 'center',
    padding: 24,
    color: '#718078',
  },
});
