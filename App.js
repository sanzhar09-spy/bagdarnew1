import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  Platform,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { STRINGS } from './src/i18n';
import { DEMO_CITY, DEMO_LANDMARKS, INTERESTS, OPPORTUNITIES, haversineDistanceKm, rankOpportunities } from './src/data/opportunities';
import { CAREER_OPTIONS, CAREER_TIPS, CAREER_PROS_CONS } from './src/data/careers';
import { MapCanvas } from './src/MapCanvas';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const C = {
  canvas: '#F5F6FB', white: '#FFFFFF', ink: '#1D1C29', muted: '#77788A',
  line: '#EAEBF3', purple: '#5839E7', purpleDark: '#4222CC', lavender: '#EEEAFE',
  lilac: '#9787FA', soft: '#F0EFF9', green: '#289B70', amber: '#D78621', red: '#CB5B64',
};
const STORAGE = {
  language: 'bagdar.language', interests: 'bagdar.interests', saved: 'bagdar.saved',
  bookings: 'bagdar.bookings', employer: 'bagdar.employer', added: 'bagdar.added', careerPlan: 'bagdar.careerPlan',
};
const REMINDER_CHANNEL = 'career-reminders';
function readStoredJson(value, fallback) {
  if (value == null) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}
const KIND_ICON = { tour: 'walk-outline', workday: 'briefcase-outline', task: 'construct-outline', volunteer: 'heart-outline' };
const KIND_T = { tour: 'tour', workday: 'workday', task: 'task', volunteer: 'volunteer' };
const THEME = 'Бағдар';

function formatDate(iso, language) {
  try {
    return new Intl.DateTimeFormat(language === 'kk' ? 'kk-KZ' : 'ru-RU', { day: 'numeric', month: 'short' }).format(new Date(iso));
  } catch {
    return iso.slice(8, 10) + '.' + iso.slice(5, 7);
  }
}

function Badge({ children, color = C.purple, bg = C.lavender, style }) {
  return <View style={[styles.badge, { backgroundColor: bg }, style]}><Text style={[styles.badgeText, { color }]}>{children}</Text></View>;
}

function RoundIcon({ name, color = C.purple, background = C.lavender, size = 42, iconSize = 20 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: background }}>
      <Ionicons name={name} size={iconSize} color={color} />
    </View>
  );
}

function Action({ title, onPress, icon, secondary = false, disabled = false, compact = false, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.action,
        compact && styles.actionCompact,
        secondary && styles.actionSecondary,
        disabled && styles.actionDisabled,
        pressed && !disabled && { opacity: 0.78, transform: [{ scale: 0.99 }] },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={18} color={secondary ? C.ink : C.white} style={{ marginRight: 8 }} /> : null}
      <Text style={[styles.actionText, secondary && styles.actionTextSecondary, disabled && { color: '#9A9BA8' }]}>{title}</Text>
    </Pressable>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType, multiline = false, autoCapitalize, secureTextEntry }) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        accessibilityLabel={label || placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9A9AAA"
        keyboardType={keyboardType || 'default'}
        autoCapitalize={autoCapitalize || 'sentences'}
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[styles.field, multiline && { height: 102, paddingTop: 14 }]}
      />
    </View>
  );
}

function TopBar({ title, onBack, right, tint = C.white }) {
  return (
    <View style={styles.topBar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Назад" onPress={onBack} style={styles.topIcon}>
        <Ionicons name="arrow-back" size={22} color={C.ink} />
      </Pressable>
      <Text numberOfLines={1} style={styles.topTitle}>{title}</Text>
      {right || <View style={[styles.topIcon, { backgroundColor: tint, borderWidth: 0 }]} />}
    </View>
  );
}

function SectionTitle({ title, action, onAction }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? <Pressable accessibilityRole="button" onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

function BottomNav({ screen, onChange, language }) {
  const activeLanguage = language === 'kk' ? 'kk' : 'ru';
  const t = STRINGS[activeLanguage] || STRINGS.ru;
  const items = [
    ['home', 'home-outline', t.home], ['list', 'albums-outline', t.opportunities],
    ['map', 'map-outline', t.map], ['saved', 'bookmark-outline', t.saved], ['profile', 'person-outline', t.profile],
  ];
  return (
    <View style={styles.bottomNav}>
      {items.map(([id, icon, title]) => {
        const selected = screen === id || (id === 'map' && screen === 'route');
        return (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={title} onPress={() => onChange(id)} style={styles.navItem}>
            <Ionicons name={selected ? icon.replace('-outline', '') : icon} size={21} color={selected ? C.purple : '#A0A1B0'} />
            <Text numberOfLines={1} style={[styles.navLabel, selected && { color: C.purple, fontWeight: '700' }]}>{title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function DemoCard({ item, language, onPress, width, prominent = false, match = false }) {
  const title = item.title[language] || item.title.ru;
  const employer = item.employer[language] || item.employer.ru;
  const hoursLabel = language === 'kk' ? 'сағ' : 'ч';
  if (prominent) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.featureCard, { width }, pressed && { opacity: 0.91 }]}>
        <View style={styles.featureDecorOne} /><View style={styles.featureDecorTwo} />
        <View style={styles.featureTop}>
          <View style={styles.featureTag}><Ionicons name={KIND_ICON[item.format]} size={14} color={C.white} /><Text style={styles.featureTagText}>{STRINGS[language][KIND_T[item.format]]}</Text></View>
          <Text style={styles.featureHours}>{item.hours} {hoursLabel}</Text>
        </View>
        <Text style={styles.featureEmployer}>{employer.toUpperCase()}</Text>
        <Text style={styles.featureTitle}>{title}</Text>
        <View style={styles.featureFooter}>
          <View>
            <Text style={styles.featureDemo}>DEMO · {language === 'kk' ? 'ҰЙЫМ ТЕКСЕРІЛМЕГЕН' : 'ОРГАНИЗАЦИЯ НЕ ПРОВЕРЕНА'}</Text>
            <Text style={styles.featureMeta}>{formatDate(item.date, language)}  ·  {item.area[language] || item.area.ru}</Text>
          </View>
          <View style={styles.featureArrow}><Ionicons name="arrow-forward" color={C.purple} size={18} /></View>
        </View>
        {match ? <View style={styles.matchMark}><Ionicons name="sparkles" size={12} color="#74520B" /><Text style={styles.matchText}>{language === 'kk' ? 'Саған сай' : 'Для тебя'}</Text></View> : null}
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.opportunityRow, pressed && { opacity: 0.8 }]}>
      <RoundIcon name={KIND_ICON[item.format]} />
      <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
        <Text style={styles.rowEmployer}>{employer}</Text>
        <Text numberOfLines={1} style={styles.rowTitle}>{title}</Text>
        <Text numberOfLines={1} style={styles.rowMeta}>{formatDate(item.date, language)} · {item.hours} {hoursLabel} · {item.area[language] || item.area.ru}</Text>
      </View>
      <Ionicons name="chevron-forward" size={19} color="#A7A8B3" />
    </Pressable>
  );
}

function Chip({ title, selected, onPress, style }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected, style]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{title}</Text>
    </Pressable>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const [language, setLanguage] = useState('ru');
  const [screen, setScreen] = useState('home');
  const [backScreen, setBackScreen] = useState('home');
  const [mapFilter, setMapFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [interests, setInterests] = useState(['it', 'design']);
  const [saved, setSaved] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [opportunities, setOpportunities] = useState(OPPORTUNITIES);
  const [employerAccount, setEmployerAccount] = useState(null);
  const [verifiedDraft, setVerifiedDraft] = useState(null);
  const [savedNote, setSavedNote] = useState(false);
  const [careerPlan, setCareerPlan] = useState({ career: 'medicine', destination: '' });
  const activeLanguage = language === 'kk' ? 'kk' : 'ru';
  const t = STRINGS[activeLanguage] || STRINGS.ru;

  useEffect(() => {
    let alive = true;
    Promise.all(Object.entries(STORAGE).map(async ([key, storageKey]) => [key, await AsyncStorage.getItem(storageKey)]))
      .then((pairs) => {
        if (!alive) return;
        const values = Object.fromEntries(pairs);
        const storedLanguage = readStoredJson(values.language, 'ru');
        if (storedLanguage === 'ru' || storedLanguage === 'kk') setLanguage(storedLanguage);
        const storedInterests = readStoredJson(values.interests, null);
        const storedSaved = readStoredJson(values.saved, null);
        const storedBookings = readStoredJson(values.bookings, null);
        const storedEmployer = readStoredJson(values.employer, null);
        const storedAdded = readStoredJson(values.added, null);
        const storedCareerPlan = readStoredJson(values.careerPlan, null);
        if (Array.isArray(storedInterests)) setInterests(storedInterests);
        if (Array.isArray(storedSaved)) setSaved(storedSaved);
        if (Array.isArray(storedBookings)) setBookings(storedBookings);
        if (storedEmployer && typeof storedEmployer === 'object') setEmployerAccount(storedEmployer);
        if (Array.isArray(storedAdded)) setOpportunities([...OPPORTUNITIES, ...storedAdded]);
        if (storedCareerPlan && typeof storedCareerPlan === 'object') setCareerPlan((previous) => ({ ...previous, ...storedCareerPlan }));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
        name: activeLanguage === 'kk' ? 'Экскурсия еске салғыштары' : 'Напоминания об экскурсиях',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: C.purple,
      }).catch(() => {});
    }
  }, [activeLanguage]);

  const recommended = useMemo(() => rankOpportunities(opportunities, interests), [opportunities, interests]);
  const filtered = useMemo(() => opportunities.filter((item) => {
    const q = query.toLocaleLowerCase();
    const text = [item.title.ru, item.title.kk, item.employer.ru, item.area.ru].join(' ').toLocaleLowerCase();
    return (!q || text.includes(q)) && (filter === 'all' || item.format === filter);
  }).sort((a, b) => a.date.localeCompare(b.date)), [opportunities, query, filter]);
  const findItem = (id) => opportunities.find((item) => item.id === id) || OPPORTUNITIES[0];

  async function persist(storageKey, value) {
    try { await AsyncStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* App remains usable when local storage is unavailable. */ }
  }

  function updateCareerPlan(patch) {
    const next = { ...careerPlan, ...patch };
    setCareerPlan(next);
    persist(STORAGE.careerPlan, next);
  }

  async function scheduleReminder(itemId) {
    const item = findItem(itemId);
    if (!item) return;
    try {
      let permission = await Notifications.getPermissionsAsync();
      if (permission.status !== 'granted') permission = await Notifications.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert(t.remindMe, t.reminderPermissionDenied);
        return;
      }
      const eventTime = new Date(item.date).getTime();
      if (!Number.isFinite(eventTime) || eventTime <= Date.now()) {
        Alert.alert(t.remindMe, t.reminderDatePast);
        return;
      }
      const dayBefore = eventTime - 24 * 60 * 60 * 1000;
      const triggerDate = new Date(dayBefore > Date.now() ? dayBefore : eventTime);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: t.remindMe,
          body: `${item.title[activeLanguage] || item.title.ru} · ${formatDate(item.date, activeLanguage)}`,
          data: { itemId: item.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          channelId: REMINDER_CHANNEL,
        },
      });
      Alert.alert(t.reminderScheduled, t.reminderScheduledText);
    } catch {
      Alert.alert(t.remindMe, t.reminderPermissionDenied);
    }
  }

  function switchScreen(next) {
    if (next === 'calculator') setBackScreen(screen);
    setScreen(next);
    setQuery('');
  }

  function openItem(item, from = screen) {
    setBackScreen(from);
    setSelected(item.id);
    setScreen('detail');
  }

  function toggleSaved(id) {
    setSaved((previous) => {
      const next = previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id];
      persist(STORAGE.saved, next);
      return next;
    });
  }

  function toggleInterest(id) {
    setInterests((previous) => {
      const next = previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id];
      persist(STORAGE.interests, next);
      return next;
    });
  }

  const sharedProps = {
      language: activeLanguage, t, width, interests, toggleInterest, opportunities, filtered, recommended,
    saved, bookings, findItem, openItem, switchScreen, mapFilter, setMapFilter,
    careerPlan, updateCareerPlan,
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.canvas} />
      {screen === 'home' && <Home {...sharedProps} query={query} setQuery={setQuery} onLanguage={(value) => { setLanguage(value); persist(STORAGE.language, value); }} />}
      {screen === 'list' && <ListScreen {...sharedProps} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} />}
      {screen === 'map' && <MapScreen {...sharedProps} onDetail={(item) => openItem(item, 'map')} />}
      {screen === 'route' && <MapScreen {...sharedProps} onDetail={(item) => openItem(item, 'route')} onBack={() => setScreen('detail')} compact />}
      {screen === 'saved' && <SavedScreen {...sharedProps} onDetail={(item) => openItem(item, 'saved')} />}
      {screen === 'profile' && <ProfileScreen {...sharedProps} language={activeLanguage} onLanguage={(value) => { if (value !== 'ru' && value !== 'kk') return; setLanguage(value); persist(STORAGE.language, value); }} savedNote={savedNote} onSave={() => { setSavedNote(true); Alert.alert(t.optionalProfile, t.noAccount); }} />}
      {screen === 'assistant' && <AssistantScreen {...sharedProps} />}
      {screen === 'calculator' && <CalculatorScreen {...sharedProps} onBack={() => switchScreen(backScreen)} />}
      {screen === 'detail' && <DetailScreen {...sharedProps} item={findItem(selected)} onBack={() => setScreen(backScreen)} onRoute={() => setScreen('route')} onBook={() => setScreen('safety')} onRemind={() => scheduleReminder(selected)} saved={saved.includes(selected)} onSave={() => toggleSaved(selected)} />}
      {screen === 'safety' && <SafetyScreen {...sharedProps} item={findItem(selected)} onBack={() => setScreen('detail')} onConfirm={() => {
        const itemId = selected;
        const next = bookings.includes(itemId) ? bookings : [...bookings, itemId];
        setBookings(next); persist(STORAGE.bookings, next); setScreen('saved');
        Alert.alert(t.savedTitle, t.localBooking);
      }} />}
      {screen === 'employer' && <EmployerScreen {...sharedProps} account={employerAccount} setAccount={(value) => { setEmployerAccount(value); persist(STORAGE.employer, value); }} draft={verifiedDraft} setDraft={setVerifiedDraft} setOpportunities={(next) => {
        setOpportunities(next); persist(STORAGE.added, next.filter((item) => !OPPORTUNITIES.some((original) => original.id === item.id)));
      }} />}
      {['home', 'list', 'map', 'saved', 'profile'].includes(screen) ? <BottomNav screen={screen} onChange={switchScreen} language={activeLanguage} /> : null}
    </SafeAreaView>
  );
}

function Home({ t, language, width, recommended, findItem, openItem, switchScreen, query, setQuery, onLanguage }) {
  const featured = recommended.slice(0, 3);
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.homeHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{THEME.toUpperCase()} <Text style={{ color: C.purple }}>·</Text> {(language === 'kk' ? DEMO_CITY.nameKk : DEMO_CITY.name).toUpperCase()}</Text>
          <Text style={styles.greeting}>{t.greeting}</Text>
          <Text style={styles.subheading}>{t.subtitle}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t.profile} onPress={() => switchScreen('profile')} style={styles.avatar}>
          <Ionicons name="person" size={21} color={C.white} />
        </Pressable>
      </View>
      <View style={styles.languageRow}>
        <Badge color={C.amber} bg="#FFF4DF">{t.demo}</Badge>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => onLanguage(language === 'ru' ? 'kk' : 'ru')} accessibilityRole="button" style={styles.languageSwitch}>
          <Text style={[styles.languageOption, language === 'ru' && styles.languageActive]}>RU</Text>
          <Text style={[styles.languageOption, language === 'kk' && styles.languageActive]}>ҚАЗ</Text>
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" onPress={() => switchScreen('list')} style={styles.searchBox}>
        <Ionicons name="search" size={19} color="#8A8B9A" />
        <Text numberOfLines={1} style={[styles.searchPlaceholder, query ? { color: C.ink } : null]}>{query || t.search}</Text>
        <Ionicons name="options-outline" size={19} color={C.purple} />
      </Pressable>

      <SectionTitle title={t.selected} action={t.seeAll} onAction={() => switchScreen('list')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 16, paddingBottom: 3 }}>
        {featured.map((item, index) => (
          <DemoCard key={item.id} item={item} language={language} width={Math.min(width - 66, 326)} prominent match={index === 0} onPress={() => openItem(item, 'home')} />
        ))}
      </ScrollView>

      <View style={{ marginTop: 24 }}>
        <SectionTitle title={t.opportunities} action={t.seeAll} onAction={() => switchScreen('list')} />
        <View style={styles.listSurface}>
          {recommended.slice(0, 4).map((item, index) => (
            <View key={item.id}>
              <DemoCard item={item} language={language} onPress={() => openItem(item, 'home')} />
              {index < Math.min(recommended.length, 4) - 1 ? <View style={styles.rowDivider} /> : null}
            </View>
          ))}
        </View>
      </View>

      <Pressable accessibilityRole="button" onPress={() => switchScreen('assistant')} style={styles.assistantBanner}>
        <RoundIcon name="sparkles-outline" color={C.white} background={C.purple} size={44} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.bannerTitle}>{t.assistant}</Text>
          <Text style={styles.bannerCopy}>{language === 'kk' ? 'Қызығушылық бойынша ұсыныстар' : 'Подбор по интересам, прямо на телефоне'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={19} color={C.purple} />
      </Pressable>
      <View style={{ height: 18 }} />
    </ScrollView>
  );
}

function ListScreen({ t, language, filtered, query, setQuery, filter, setFilter, openItem, width }) {
  const filters = [['all', t.allFormats], ['tour', t.filterTours], ['workday', t.workday], ['task', t.task], ['volunteer', t.volunteer]];
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.screenHeading}>
        <View><Text style={styles.kicker}>{(language === 'kk' ? DEMO_CITY.nameKk : DEMO_CITY.name).toUpperCase()} · DEMO</Text><Text style={styles.screenTitle}>{t.opportunities}</Text></View>
        <Badge color={C.amber} bg="#FFF4DF">{t.demo}</Badge>
      </View>
      <View style={styles.inputSearch}>
        <Ionicons name="search" size={19} color="#8A8B9A" />
        <TextInput value={query} onChangeText={setQuery} placeholder={t.search} placeholderTextColor="#9A9AAA" style={{ flex: 1, paddingVertical: 10, marginLeft: 8, color: C.ink, fontSize: 15 }} />
        {query ? <Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={20} color="#9697A5" /></Pressable> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
        {filters.map(([value, label]) => <Chip key={value} title={label} selected={filter === value} onPress={() => setFilter(value)} />)}
      </ScrollView>
      <Text style={styles.resultCount}>{filtered.length} {language === 'kk' ? 'ұсыныс · бәрі демо' : 'предложений · все демо'}</Text>
      {filtered.length ? (
        <View style={styles.listSurface}>
          {filtered.map((item, index) => (
            <View key={item.id}>
              <DemoCard item={item} language={language} onPress={() => openItem(item, 'list')} />
              {index < filtered.length - 1 ? <View style={styles.rowDivider} /> : null}
            </View>
          ))}
        </View>
      ) : <EmptyState text={t.noResults} />}
      <View style={styles.noteStrip}><Ionicons name="information-circle-outline" size={18} color={C.amber} /><Text style={styles.noteText}>{language === 'kk' ? 'Демо ұйымдарды шынайы жұмыс беруші ретінде қабылдама.' : 'Демо-организации не являются проверенными работодателями.'}</Text></View>
    </ScrollView>
  );
}

function MapScreen({ t, language, opportunities, filtered = opportunities, openItem, onDetail, compact = false, onBack, mapFilter, setMapFilter }) {
  const [originId, setOriginId] = useState(DEMO_LANDMARKS[0].id);
  const [userLocation, setUserLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [mode, setMode] = useState('foot');
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [selectedId, setSelectedId] = useState(filtered[0]?.id || opportunities[0]?.id);
  const item = opportunities.find((value) => value.id === selectedId) || filtered[0] || opportunities[0];
  const landmarkOrigin = DEMO_LANDMARKS.find((value) => value.id === originId) || DEMO_LANDMARKS[0];
  const origin = originId === 'my-location' && userLocation ? { id: 'my-location', coordinates: userLocation } : landmarkOrigin;
  const formats = Object.keys(KIND_T);
  const mapItems = mapFilter === 'all' ? opportunities : opportunities.filter((candidate) => candidate.format === mapFilter);

  useEffect(() => {
    if (item && !selectedId) setSelectedId(item.id);
  }, [item, selectedId]);

  async function selectMyLocation() {
    setLocationLoading(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert(t.locationPermissionTitle, t.locationPermissionDenied);
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setUserLocation([position.coords.latitude, position.coords.longitude]);
      setOriginId('my-location');
      setRoute(null);
    } catch {
      Alert.alert(t.locationPermissionTitle, t.locationUnavailable);
    } finally {
      setLocationLoading(false);
    }
  }

  async function buildRoute() {
    if (!item) return;
    setLoading(true);
    const profiles = { foot: 'routed-foot', bicycle: 'routed-bike', car: 'routed-car' };
    const [fromLat, fromLng] = origin.coordinates;
    const [toLat, toLng] = item.coordinates;
    const directKm = haversineDistanceKm(origin.coordinates, item.coordinates);
    const fallbackSpeed = mode === 'foot' ? 4.5 : mode === 'bicycle' ? 12 : 30;
    const fallback = {
      points: [origin.coordinates, item.coordinates],
      distanceKm: directKm,
      durationMinutes: Math.max(1, Math.round((directKm / fallbackSpeed) * 60)),
      approximate: true,
      steps: [language === 'kk' ? 'Тек жуық түзу сызық. Жолдағы бағытты навигатордан тексер.' : 'Только прямая оценка. Проверь путь по дорогам в навигаторе.'],
    };
    try {
      const url = `https://routing.openstreetmap.de/${profiles[mode]}/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=true`;
      const response = await Promise.race([
        fetch(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000)),
      ]);
      if (!response.ok) throw new Error(`route ${response.status}`);
      const json = await response.json();
      if (json.code !== 'Ok' || !json.routes?.[0]) throw new Error('no route');
      const result = json.routes[0];
      const points = result.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      const sourceSteps = result.legs?.flatMap((leg) => leg.steps || []).slice(0, 5) || [];
      const steps = sourceSteps.map((step, index) => {
        const street = step.name ? ` · ${step.name}` : '';
        const distance = step.distance > 5 ? ` · ${Math.round(step.distance)} м` : '';
        return `${index + 1}. ${step.maneuver?.type === 'arrive' ? (language === 'kk' ? 'Межелі жер' : 'Вы на месте') : (language === 'kk' ? 'Жолмен жүріңіз' : 'Двигайтесь по маршруту')}${street}${distance}`;
      });
      setRoute({
        points,
        distanceKm: result.distance / 1000,
        durationMinutes: Math.max(1, Math.round(result.duration / 60)),
        approximate: false,
        steps: steps.length ? steps : [language === 'kk' ? 'OSRM маршруты картада көрсетілді.' : 'Маршрут OSRM отображён на карте.'],
      });
    } catch {
      setRoute(fallback);
    } finally {
      setLoading(false);
    }
  }

  async function openNavigator() {
    if (!item) return;
    const [fromLat, fromLng] = origin.coordinates;
    const [toLat, toLng] = item.coordinates;
    const travelmode = mode === 'foot' ? 'walking' : mode === 'bicycle' ? 'bicycling' : 'driving';
    const url = `https://www.google.com/maps/dir/?api=1&origin=${fromLat},${fromLng}&destination=${toLat},${toLng}&travelmode=${travelmode}`;
    try { await Linking.openURL(url); } catch { Alert.alert(t.openNavigator, language === 'kk' ? 'Навигатор ашылмады.' : 'Не удалось открыть навигатор.'); }
  }

  async function shareRoute() {
    if (!item) return;
    const message = `${t.route}: ${item.title[language] || item.title.ru}\n${item.address[language] || item.address.ru}\n${formatDate(item.date, language)} · ${item.hours} ${t.hours}\n© OpenStreetMap`;
    try { await Share.share({ message }); } catch { /* Native share sheet is optional. */ }
  }

  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      {compact ? <TopBar title={t.route} onBack={onBack} /> : null}
      <View style={styles.screenHeading}>
        <View><Text style={styles.kicker}>{(language === 'kk' ? DEMO_CITY.nameKk : DEMO_CITY.name).toUpperCase()} · DEMO</Text><Text style={styles.screenTitle}>{t.map}</Text></View>
        <Badge color={C.amber} bg="#FFF4DF">OSM</Badge>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
        {[['all', t.allFormats], ...formats.map((key) => [key, t[KIND_T[key]]])].map(([value, label]) => (
          <Chip key={value} title={label} selected={mapFilter === value} onPress={() => {
            setMapFilter(value);
            const next = value === 'all' ? opportunities : opportunities.filter((candidate) => candidate.format === value);
            if (!next.some((candidate) => candidate.id === selectedId)) setSelectedId(next[0]?.id || null);
            setRoute(null);
          }} />
        ))}
      </ScrollView>
      <MapCanvas opportunities={mapItems} selectedId={selectedId} route={route} originCoordinates={originId === 'my-location' ? userLocation : null} originLabel={t.myLocation} onSelect={setSelectedId} onReady={() => setMapReady(true)} language={language} />
      <View style={styles.mapAttribution}><Ionicons name="navigate-circle-outline" size={16} color={C.purple} /><Text style={styles.mapAttributionText}>© OpenStreetMap contributors · {mapReady ? (language === 'kk' ? 'карта дайын' : 'карта загружена') : (language === 'kk' ? 'интернет керек' : 'нужен интернет')}</Text></View>

      <View style={styles.mapPanel}>
        <Text style={styles.panelEyebrow}>{t.chooseOrigin}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 9 }}>
          <Chip title={locationLoading ? t.locationLoading : t.myLocation} selected={originId === 'my-location'} onPress={selectMyLocation} />
          {DEMO_LANDMARKS.map((landmark) => <Chip key={landmark.id} title={landmark[language]} selected={originId === landmark.id} onPress={() => { setOriginId(landmark.id); setRoute(null); }} />)}
        </ScrollView>
        <Text style={styles.helperText}>{t.locationPrivacy}</Text>
        <Text style={[styles.panelEyebrow, { marginTop: 17 }]}>{t.transport}</Text>
        <View style={styles.transportRow}>
          {[
            ['foot', 'walk-outline', t.walk], ['bicycle', 'bicycle-outline', t.bicycle], ['car', 'car-outline', t.car],
          ].map(([id, icon, label]) => (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: mode === id }} onPress={() => { setMode(id); setRoute(null); }} style={[styles.transportChip, mode === id && styles.transportSelected]}>
              <Ionicons name={icon} size={18} color={mode === id ? C.white : '#77788A'} /><Text style={[styles.transportLabel, mode === id && { color: C.white }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {item ? (
          <Pressable style={styles.mapSelectedRow} onPress={() => onDetail ? onDetail(item) : openItem(item, 'map')}>
            <View style={{ flex: 1, marginRight: 9 }}><Text style={styles.rowEmployer}>{item.employer[language] || item.employer.ru} · DEMO</Text><Text numberOfLines={1} style={styles.rowTitle}>{item.title[language] || item.title.ru}</Text><Text style={styles.rowMeta}>{item.area[language] || item.area.ru}</Text></View>
            <Ionicons name="chevron-forward" size={19} color="#A7A8B3" />
          </Pressable>
        ) : null}
        <Action title={loading ? (language === 'kk' ? 'Бағыт есептелуде…' : 'Строим маршрут…') : t.calculateRoute} icon="navigate" onPress={buildRoute} disabled={loading || !item} style={{ marginTop: 14 }} />

        {route ? (
          <View style={styles.routeResult}>
            <View style={styles.routeMetrics}>
              <View style={styles.routeMetric}><Text style={styles.metricValue}>{route.distanceKm < 10 ? route.distanceKm.toFixed(1) : Math.round(route.distanceKm)} km</Text><Text style={styles.metricLabel}>{route.approximate ? t.approximate : (language === 'kk' ? 'жолмен' : 'по дороге')}</Text></View>
              <View style={styles.routeMetric}><Text style={styles.metricValue}>≈ {route.durationMinutes} {language === 'kk' ? 'мин' : 'мин'}</Text><Text style={styles.metricLabel}>{language === 'kk' ? 'шамамен' : 'примерно'}</Text></View>
            </View>
            {route.approximate ? <Text style={styles.routeWarning}><Ionicons name="alert-circle-outline" size={15} color={C.amber} /> {t.routeUnavailable}</Text> : null}
            <Text style={styles.stepTitle}>{language === 'kk' ? 'Бағыт қадамдары' : 'Первые шаги маршрута'}</Text>
            {route.steps.slice(0, 3).map((step, index) => <Text key={index} style={styles.routeStep}>{step}</Text>)}
            <View style={styles.routeActions}><Action title={t.openNavigator} icon="open-outline" secondary compact onPress={openNavigator} style={{ flex: 1 }} /><Action title={t.shareParent} icon="share-outline" secondary compact onPress={shareRoute} style={{ flex: 1 }} /></View>
          </View>
        ) : <Text style={styles.helperText}>{language === 'kk' ? 'Маршрутты картада құрып, ата-анаңмен бөлісе аласың.' : 'Построй маршрут прямо здесь, а затем поделись им с родителем.'}</Text>}
      </View>
      <SectionTitle title={t.locations} style={{ marginTop: 12 }} />
      {mapItems.slice(0, 3).map((candidate) => <View key={candidate.id} style={styles.mapListRow}><DemoCard item={candidate} language={language} onPress={() => onDetail ? onDetail(candidate) : openItem(candidate, 'map')} /></View>)}
    </ScrollView>
  );
}

function SavedScreen({ t, language, saved, bookings, findItem, onDetail }) {
  const ids = [...new Set([...bookings, ...saved])];
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.screenHeading}><View><Text style={styles.kicker}>{THEME.toUpperCase()}</Text><Text style={styles.screenTitle}>{t.savedTitle}</Text></View><RoundIcon name="bookmark" size={45} /></View>
      <View style={styles.localOnly}><Ionicons name="phone-portrait-outline" size={17} color={C.purple} /><Text style={styles.helperText}>{t.localBooking}</Text></View>
      {ids.length ? <View style={styles.listSurface}>{ids.map((id, index) => {
        const item = findItem(id);
        return <View key={id}><DemoCard item={item} language={language} onPress={() => onDetail(item)} />{index < ids.length - 1 ? <View style={styles.rowDivider} /> : null}</View>;
      })}</View> : <EmptyState text={t.savedEmpty} />}
      {bookings.length ? <Badge color={C.amber} bg="#FFF4DF">{language === 'kk' ? 'Жазбалар тек құрылғыда' : 'Записи только на устройстве'}</Badge> : null}
    </ScrollView>
  );
}

function ProfileScreen({ t, language, interests, toggleInterest, onLanguage, switchScreen, savedNote, onSave }) {
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.screenHeading}><View><Text style={styles.kicker}>{THEME.toUpperCase()}</Text><Text style={styles.screenTitle}>{t.profile}</Text></View><View style={styles.avatar}><Ionicons name="person" size={21} color={C.white} /></View></View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.optionalProfile}</Text>
        <Text style={styles.bodyCopy}>{t.noAccount}</Text>
        <View style={styles.profileStatus}><Ionicons name="shield-checkmark-outline" size={19} color={C.green} /><Text style={styles.profileStatusText}>{language === 'kk' ? 'Аты-жөнсіз · дерек телефонда' : 'Без имени и телефона · данные только на устройстве'}</Text></View>
        <Action title={savedNote ? (language === 'kk' ? 'Қызығушылықтар сақталды' : 'Интересы сохраняются на телефоне') : t.saveInterests} icon="save-outline" secondary onPress={onSave} />
      </View>
      <SectionTitle title={t.language} />
      <View style={styles.settingRow}><Text style={styles.bodyCopy}>{language === 'kk' ? 'Қазақша' : 'Русский'}</Text><Pressable onPress={() => onLanguage(language === 'ru' ? 'kk' : 'ru')} style={styles.languageSwitch}><Text style={[styles.languageOption, language === 'ru' && styles.languageActive]}>RU</Text><Text style={[styles.languageOption, language === 'kk' && styles.languageActive]}>ҚАЗ</Text></Pressable></View>
      <SectionTitle title={t.myInterests} />
      <View style={styles.chipWrap}>{INTERESTS.map((item) => <Chip key={item.id} title={item[language]} selected={interests.includes(item.id)} onPress={() => toggleInterest(item.id)} />)}</View>
      <Action title={t.employer} icon="business-outline" secondary onPress={() => switchScreen('employer')} style={{ marginTop: 28 }} />
      <Action title={t.calculator} icon="swap-horizontal-outline" secondary onPress={() => switchScreen('calculator')} style={{ marginTop: 10 }} />
      <View style={{ height: 22 }} />
    </ScrollView>
  );
}

function AssistantScreen({ t, language, recommended, openItem, switchScreen, careerPlan, updateCareerPlan }) {
  const career = CAREER_OPTIONS.find((item) => item.id === careerPlan.career) || CAREER_OPTIONS[0];
  const careerMatches = recommended.filter((item) => career.tags.some((tag) => item.tags.includes(tag)));
  const matches = careerMatches.slice(0, 3);
  const prosCons = CAREER_PROS_CONS[language] || CAREER_PROS_CONS.ru;
  const destination = (careerPlan.destination || '').trim();
  const recommendation = destination
    ? t.careerRecommendationReady
      .replace('{career}', career[language] || career.ru)
      .replace('{destination}', destination)
      .replace('{count}', String(careerMatches.length))
    : t.careerRecommendationMissing;
  const currencyLocale = language === 'kk' ? 'kk-KZ' : 'ru-RU';
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <TopBar title={t.assistant} onBack={() => switchScreen('home')} />
      <View style={styles.assistantHero}><RoundIcon name="sparkles" color={C.white} background={C.purple} size={51} iconSize={23} /><Text style={[styles.bodyCopy, { flex: 1, marginLeft: 12, color: C.ink }]}>{t.assistantIntro}</Text></View>
      <SectionTitle title={t.fieldProfession} />
      <View style={styles.chipWrap}>{CAREER_OPTIONS.map((item) => <Chip key={item.id} title={item[language] || item.ru} selected={career.id === item.id} onPress={() => updateCareerPlan({ career: item.id })} />)}</View>
      <Field label={t.studyDestination} value={careerPlan.destination} onChangeText={(destination) => updateCareerPlan({ destination })} placeholder={t.studyDestinationPlaceholder} />
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.careerRecommendationTitle}</Text>
        <Text style={[styles.bodyCopy, { marginTop: 8 }]}>{recommendation}</Text>
        <Text style={[styles.fieldLabel, { marginTop: 14 }]}>{t.careerTip}</Text>
        <Text style={styles.bodyCopy}>{(CAREER_TIPS[career.id] || CAREER_TIPS.medicine)[language] || CAREER_TIPS[career.id].ru}</Text>
      </View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.stayOption}</Text>
        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>{t.stayPros}</Text>
        {prosCons.stayPros.map((item) => <Text key={item} style={styles.helperText}>• {item}</Text>)}
        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>{t.stayCons}</Text>
        {prosCons.stayCons.map((item) => <Text key={item} style={styles.helperText}>• {item}</Text>)}
      </View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.moveOption}</Text>
        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>{t.movePros}</Text>
        {prosCons.movePros.map((item) => <Text key={item} style={styles.helperText}>• {item}</Text>)}
        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>{t.moveCons}</Text>
        {prosCons.moveCons.map((item) => <Text key={item} style={styles.helperText}>• {item}</Text>)}
      </View>
      <SectionTitle title={`${t.careerMatches} · ${career[language] || career.ru}`} />
      {matches.length ? <View style={styles.listSurface}>{matches.map((item, index) => <View key={item.id}><DemoCard item={item} language={language} onPress={() => openItem(item, 'assistant')} />{index < matches.length - 1 ? <View style={styles.rowDivider} /> : null}</View>)}</View> : <Text style={styles.helperText}>{t.careerNoMatches}</Text>}
      <Action title={t.openCalculator} icon="calculator-outline" secondary onPress={() => switchScreen('calculator')} style={{ marginTop: 16 }} />
      <View style={[styles.noteStrip, { marginTop: 14 }]}><Ionicons name="information-circle-outline" size={19} color={C.purple} /><Text style={styles.noteText}>{t.neutralDecision}</Text></View>
    </ScrollView>
  );
}

function CalculatorScreen({ t, language, switchScreen, onBack, careerPlan, updateCareerPlan }) {
  const [values, setValues] = useState({ homeIncome: '', homeRent: '', homeOther: '', homeTuition: '', homeGrant: '', homeMove: '', awayIncome: '', awayRent: '', awayOther: '', awayTuition: '', awayGrant: '', awayMove: '' });
  const [currency, setCurrency] = useState('KZT');
  const [calculatorLoaded, setCalculatorLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('bagdar.calculator').then((stored) => {
      if (!active || !stored) return;
      const data = readStoredJson(stored, null);
      if (data && typeof data === 'object') {
        if (data.values && typeof data.values === 'object') setValues((previous) => ({ ...previous, ...data.values }));
        if (typeof data.currency === 'string') setCurrency(data.currency);
      }
    }).catch(() => {}).finally(() => { if (active) setCalculatorLoaded(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (calculatorLoaded) AsyncStorage.setItem('bagdar.calculator', JSON.stringify({ values, currency })).catch(() => {});
  }, [calculatorLoaded, values, currency]);
  function update(key, value) { setValues((previous) => ({ ...previous, [key]: value.replace(/[^0-9]/g, '') })); }
  function balance(prefix) {
    const required = ['Income', 'Rent', 'Other', 'Tuition', 'Grant', 'Move'];
    if (!required.every((suffix) => values[prefix + suffix] !== '')) return null;
    const monthly = Number(values[prefix + 'Income']) + Number(values[prefix + 'Grant']) - Number(values[prefix + 'Rent']) - Number(values[prefix + 'Other']) - Number(values[prefix + 'Tuition']) / 12;
    return { monthly, firstYear: monthly * 12 - Number(values[prefix + 'Move']) };
  }
  const selectedCareer = CAREER_OPTIONS.find((item) => item.id === careerPlan.career) || CAREER_OPTIONS[0];
  const homeBalance = balance('home');
  const awayBalance = balance('away');
  const currencies = [['KZT', t.currencyKzt], ['USD', t.currencyUsd], ['EUR', t.currencyEur], ['RUB', t.currencyRub], ['TRY', t.currencyTry], ['CNY', t.currencyCny]];
  const formatAmount = (amount) => `${Math.round(amount).toLocaleString(language === 'kk' ? 'kk-KZ' : 'ru-RU')} ${currency}`;
  const destination = typeof careerPlan.destination === 'string' ? careerPlan.destination.trim() : '';
  const awayTitle = destination ? `${t.scenarioStudy}: ${destination}` : t.scenarioStudy;
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <TopBar title={t.calculator} onBack={onBack} />
      <View style={styles.noteStrip}><Ionicons name="scale-outline" size={20} color={C.purple} /><Text style={styles.noteText}>{t.calculatorIntro}</Text></View>
      <SectionTitle title={t.fieldProfession} />
      <View style={styles.chipWrap}>{CAREER_OPTIONS.map((item) => <Chip key={item.id} title={item[language] || item.ru} selected={selectedCareer.id === item.id} onPress={() => updateCareerPlan({ career: item.id })} />)}</View>
      <Field label={t.studyDestination} value={careerPlan.destination} onChangeText={(destination) => updateCareerPlan({ destination })} placeholder={t.studyDestinationPlaceholder} />
      <Text style={styles.fieldLabel}>{t.selectCurrency}</Text>
      <View style={styles.chipWrap}>{currencies.map(([value, label]) => <Chip key={value} title={label} selected={currency === value} onPress={() => setCurrency(value)} />)}</View>
      <Text style={[styles.helperText, { marginBottom: 12 }]}>{t.calculatorRequiredNote}</Text>
      <Scenario title={t.scenarioStay} values={values} update={update} prefix="home" t={t} language={language} />
      <Scenario title={awayTitle} values={values} update={update} prefix="away" t={t} language={language} />
      {homeBalance && awayBalance ? (
        <View style={styles.balanceCard}>
          <Text style={styles.sectionTitle}>{t.balance}</Text>
          <View style={styles.balanceRow}><Text style={styles.bodyCopy}>{t.scenarioStay}</Text><Text style={styles.metricValue}>{formatAmount(homeBalance.monthly)}</Text></View>
          <Text style={styles.helperText}>{t.monthlyBalance}</Text>
          <View style={styles.balanceRow}><Text style={styles.bodyCopy}>{awayTitle}</Text><Text style={styles.metricValue}>{formatAmount(awayBalance.monthly)}</Text></View>
          <View style={styles.softDivider} />
          <Text style={styles.sectionTitle}>{t.firstYearBalance}</Text>
          <View style={styles.balanceRow}><Text style={styles.bodyCopy}>{t.scenarioStay}</Text><Text style={styles.metricValue}>{formatAmount(homeBalance.firstYear)}</Text></View>
          <View style={styles.balanceRow}><Text style={styles.bodyCopy}>{awayTitle}</Text><Text style={styles.metricValue}>{formatAmount(awayBalance.firstYear)}</Text></View>
          <Text style={[styles.bodyCopy, { marginTop: 10 }]}>{homeBalance.firstYear === awayBalance.firstYear ? t.financialTie : `${t.financiallyHigher} ${homeBalance.firstYear > awayBalance.firstYear ? t.scenarioStay : awayTitle}.`}</Text>
          <Text style={[styles.helperText, { marginTop: 8 }]}>{t.calculatorResultNote}</Text>
        </View>
      ) : <Text style={styles.helperText}>{t.showData}</Text>}
    </ScrollView>
  );
}

function Scenario({ title, values, update, prefix, t, language }) {
  return (
    <View style={styles.panel}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Field label={t.income} value={values[prefix + 'Income']} onChangeText={(value) => update(prefix + 'Income', value)} placeholder={language === 'kk' ? 'айына' : 'в месяц'} keyboardType="number-pad" />
      <Field label={t.rent} value={values[prefix + 'Rent']} onChangeText={(value) => update(prefix + 'Rent', value)} placeholder={language === 'kk' ? 'айына' : 'в месяц'} keyboardType="number-pad" />
      <Field label={t.other} value={values[prefix + 'Other']} onChangeText={(value) => update(prefix + 'Other', value)} placeholder={language === 'kk' ? 'айына' : 'в месяц'} keyboardType="number-pad" />
      <Field label={t.tuitionYear} value={values[prefix + 'Tuition']} onChangeText={(value) => update(prefix + 'Tuition', value)} placeholder={language === 'kk' ? 'жылына' : 'за год'} keyboardType="number-pad" />
      <Field label={t.grantMonthly} value={values[prefix + 'Grant']} onChangeText={(value) => update(prefix + 'Grant', value)} placeholder={language === 'kk' ? 'айына' : 'в месяц'} keyboardType="number-pad" />
      <Field label={t.movingCosts} value={values[prefix + 'Move']} onChangeText={(value) => update(prefix + 'Move', value)} placeholder={language === 'kk' ? 'бір рет' : 'один раз'} keyboardType="number-pad" />
    </View>
  );
}

function DetailScreen({ t, language, item, onBack, onRoute, onBook, onRemind, saved, onSave }) {
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <TopBar title={t.open} onBack={onBack} right={<Pressable onPress={onSave} accessibilityRole="button" accessibilityLabel={t.saved}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={22} color={C.purple} /></Pressable>} />
      <View style={styles.detailHero}>
        <View style={styles.detailIcon}><Ionicons name={KIND_ICON[item.format]} size={23} color={C.white} /></View>
        <Badge color={C.amber} bg="#FFF4DF">DEMO · {t.verifiedDemo}</Badge>
        <Text style={styles.detailTitle}>{item.title[language] || item.title.ru}</Text>
        <Text style={styles.bodyCopy}>{item.employer[language] || item.employer.ru} · {item.area[language] || item.area.ru}</Text>
        <View style={styles.detailMeta}><Meta name="calendar-outline" value={formatDate(item.date, language)} /><Meta name="time-outline" value={`${item.hours} ${t.hours}`} /><Meta name="people-outline" value={item.age} /></View>
      </View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.whatYouWillDo}</Text>
        <Text style={styles.bodyCopy}>{item.description[language] || item.description.ru}</Text>
        <View style={styles.softDivider} />
        <Text style={styles.sectionTitle}>{t.aboutOrg}</Text>
        <Text style={styles.bodyCopy}>{language === 'kk' ? 'Ұйым туралы нақты дерек берілмеген. Карточка тек өнімді көрсету үшін жасалған.' : 'Реальные данные организации не предоставлены. Эта карточка создана только для демонстрации.'}</Text>
        <Badge color={C.amber} bg="#FFF4DF" style={{ alignSelf: 'flex-start', marginTop: 12 }}>{t.verifiedDemo}</Badge>
      </View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.care}</Text>
        <View style={styles.safetyLine}><RoundIcon name="shield-checkmark-outline" color={C.green} background="#EAF7F1" size={36} iconSize={19} /><Text style={[styles.bodyCopy, { flex: 1, marginLeft: 11 }]}>{item.safety[language] || item.safety.ru}</Text></View>
        <Text style={styles.helperText}>{t.safetyText}</Text>
      </View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{t.locations}</Text>
        <View style={styles.locationLine}><Ionicons name="location-outline" color={C.purple} size={20} /><Text style={[styles.bodyCopy, { flex: 1, marginLeft: 8 }]}>{item.address[language] || item.address.ru}</Text></View>
        <Action title={t.route} icon="navigate-outline" secondary onPress={onRoute} style={{ marginTop: 13 }} />
        <Action title={t.remindMe} icon="notifications-outline" secondary onPress={onRemind} style={{ marginTop: 9 }} />
      </View>
      <Action title={t.book} icon="calendar-outline" onPress={onBook} />
      <Text style={[styles.helperText, { textAlign: 'center', marginTop: 10 }]}>{t.localBooking}</Text>
      <View style={{ height: 14 }} />
    </ScrollView>
  );
}

function Meta({ name, value }) {
  return <View style={styles.metaItem}><Ionicons name={name} size={16} color={C.purple} /><Text style={styles.metaText}>{value}</Text></View>;
}

function SafetyScreen({ t, language, item, onBack, onConfirm }) {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <TopBar title={t.safety} onBack={onBack} />
      <View style={styles.safetyHero}><RoundIcon name="shield-checkmark" color={C.white} background={C.green} size={58} iconSize={28} /><Text style={styles.screenTitle}>{t.safety}</Text><Text style={styles.bodyCopy}>{t.safetyText}</Text></View>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>{item.title[language] || item.title.ru}</Text>
        <Text style={styles.bodyCopy}>{item.safety[language] || item.safety.ru}</Text>
        <Text style={[styles.helperText, { marginTop: 12 }]}>{t.localBooking}</Text>
      </View>
      <Action title={t.safetyConfirm} icon="checkmark" onPress={onConfirm} />
      <Action title={t.back} secondary onPress={onBack} style={{ marginTop: 10 }} />
    </ScrollView>
  );
}

function EmployerScreen({ t, language, opportunities, setOpportunities, account, setAccount, draft, setDraft, switchScreen }) {
  const [form, setForm] = useState({ name: '', email: '', website: '' });
  const [post, setPost] = useState({ title: '', description: '', hours: '5', format: 'tour' });
  const [showPost, setShowPost] = useState(false);
  const [notice, setNotice] = useState('');
  const demo = account?.status === 'demo-verified';

  function submitVerification() {
    if (!form.name.trim() || !form.email.trim()) {
      Alert.alert(t.applyForCheck, language === 'kk' ? 'Ұйым атауы мен жұмыс поштасын толтыр.' : 'Укажи организацию и рабочую почту.');
      return;
    }
    const pending = { name: form.name.trim(), website: form.website.trim(), status: 'pending' };
    setAccount(pending);
    setDraft(null);
    setForm({ name: '', email: '', website: '' });
    setNotice(t.noEmailSent);
  }

  function openDemo() {
    setAccount({ name: language === 'kk' ? 'Оқу студиясы · демо' : 'Учебная студия · демо', status: 'demo-verified', demo: true });
    setNotice('');
  }

  function publishDemo() {
    const hours = Number(post.hours);
    if (!post.title.trim() || !post.description.trim() || hours < 5 || hours > 20) {
      Alert.alert(t.createExperience, language === 'kk' ? 'Атау, сипаттама және 5–20 сағат аралығын тексер.' : 'Проверь название, описание и длительность от 5 до 20 часов.');
      return;
    }
    if (!demo && account?.status !== 'verified') {
      Alert.alert(t.verifyBeforePost);
      return;
    }
    const record = {
      id: `local-demo-${Date.now()}`,
      employer: { ru: account.name, kk: account.name },
      title: { ru: post.title.trim(), kk: post.title.trim() },
      format: post.format,
      hours,
      date: '2027-02-03T11:00:00',
      address: { ru: `${DEMO_CITY.name} · демо-адрес`, kk: `${DEMO_CITY.nameKk} · демо мекенжай` },
      area: { ru: 'Центр · демо-точка', kk: 'Орталық · демо нүкте' },
      coordinates: DEMO_CITY.coordinates, age: '14–17', languages: [language], tags: ['it', 'design'],
      description: { ru: post.description.trim(), kk: post.description.trim() },
      safety: { ru: 'Демо-условия. Перед настоящей публикацией требуется подтверждение организации и проверка безопасности.', kk: 'Демо шарттары. Нақты жариялау үшін ұйым мен қауіпсіздік талаптарын тексеру керек.' },
      isDemo: true,
      verifiedAccount: false,
    };
    setOpportunities([...opportunities, record]);
    setShowPost(false);
    setPost({ title: '', description: '', hours: '5', format: 'tour' });
    setNotice(t.created);
    Alert.alert(t.created, t.demoPublisherText);
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <TopBar title={t.employer} onBack={() => switchScreen('profile')} />
      <View style={styles.employerIntro}><RoundIcon name="business-outline" size={52} color={C.white} background={C.purple} iconSize={24} /><Text style={styles.screenTitle}>{t.publisher}</Text><Text style={styles.bodyCopy}>{t.employerIntro}</Text></View>

      {!account ? (
        <>
          <View style={styles.panel}>
            <View style={styles.safetyLine}><Ionicons name="lock-closed-outline" size={21} color={C.purple} /><Text style={[styles.sectionTitle, { flex: 1, marginLeft: 9 }]}>{language === 'kk' ? 'Расталған ұйымдарға ғана' : 'Только для подтверждённых организаций'}</Text></View>
            <Text style={[styles.bodyCopy, { marginTop: 9 }]}>{t.verifyBeforePost}</Text>
            <Text style={styles.helperText}>{language === 'kk' ? 'Компанияның атауы мен ресми парақшасын ұсынып өтінім қалдыр. Модератор ұйым деректерін тексермейінше жариялау батырмасы ашылмайды.' : 'Укажи название компании и официальную страницу. Пока модератор не проверит данные организации, публикация останется закрытой.'}</Text>
          </View>
          <View style={styles.panel}>
            <Field label={t.companyName} value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder={language === 'kk' ? 'Мысалы, ұйым атауы' : 'Например, название организации'} />
            <Field label={t.businessEmail} value={form.email} onChangeText={(email) => setForm({ ...form, email })} placeholder="name@company.kz" keyboardType="email-address" autoCapitalize="none" />
            <Field label={t.website} value={form.website} onChangeText={(website) => setForm({ ...form, website })} placeholder="https://…" autoCapitalize="none" />
            <Text style={styles.helperText}>{t.noEmailSent}</Text>
            <Action title={t.applyForCheck} icon="shield-checkmark-outline" onPress={submitVerification} style={{ marginTop: 13 }} />
          </View>
          <Action title={t.demoAccount} icon="flask-outline" secondary onPress={openDemo} />
          {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
        </>
      ) : account.status === 'pending' ? (
        <View style={styles.panel}>
          <RoundIcon name="time-outline" color={C.amber} background="#FFF4DF" />
          <Text style={[styles.sectionTitle, { marginTop: 14 }]}>{t.pending}</Text>
          <Text style={[styles.bodyCopy, { marginTop: 7 }]}>{account.name}</Text>
          <Text style={[styles.helperText, { marginTop: 10 }]}>{t.pendingText}</Text>
          <Badge color={C.amber} bg="#FFF4DF" style={{ alignSelf: 'flex-start', marginTop: 12 }}>{language === 'kk' ? 'Жариялау бұғатталған' : 'Публикация закрыта'}</Badge>
          <Action title={language === 'kk' ? 'Демо тексерілген профильді ашу' : 'Открыть тестовый подтверждённый профиль'} icon="flask-outline" secondary onPress={openDemo} style={{ marginTop: 15 }} />
        </View>
      ) : (
        <View style={styles.panel}>
          <Badge color={C.purple} bg={C.lavender}>{t.verifiedSandbox}</Badge>
          <Text style={[styles.sectionTitle, { marginTop: 13 }]}>{account.name}</Text>
          <Text style={[styles.bodyCopy, { marginTop: 8 }]}>{t.demoPublisherText}</Text>
          {!showPost ? <Action title={t.createExperience} icon="add-circle-outline" onPress={() => setShowPost(true)} style={{ marginTop: 17 }} /> : null}
          {showPost ? (
            <View style={{ marginTop: 18 }}>
              <Field label={t.title} value={post.title} onChangeText={(title) => setPost({ ...post, title })} placeholder={language === 'kk' ? 'Экскурсия немесе оқу тапсырмасы' : 'Экскурсия или учебная задача'} />
              <Text style={styles.fieldLabel}>{t.type}</Text>
              <View style={styles.chipWrap}>{Object.keys(KIND_T).map((key) => <Chip key={key} title={t[KIND_T[key]]} selected={post.format === key} onPress={() => setPost({ ...post, format: key })} />)}</View>
              <Field label={t.hoursInput} value={post.hours} onChangeText={(hours) => setPost({ ...post, hours })} keyboardType="number-pad" />
              <Field label={t.description} value={post.description} onChangeText={(description) => setPost({ ...post, description })} multiline placeholder={language === 'kk' ? 'Оқу мазмұнын, орта мен қауіпсіздікті сипатта' : 'Опиши занятие, обстановку и безопасность'} />
              <Action title={t.createDemo} icon="checkmark" onPress={publishDemo} />
              <Action title={t.back} secondary onPress={() => setShowPost(false)} style={{ marginTop: 9 }} />
            </View>
          ) : null}
          {notice ? <Text style={[styles.noticeText, { marginTop: 12 }]}>{notice}</Text> : null}
        </View>
      )}
    </ScrollView>
  );
}

function EmptyState({ text }) {
  return <View style={styles.emptyState}><RoundIcon name="compass-outline" size={51} /><Text style={styles.emptyText}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.canvas },
  page: { paddingHorizontal: 21, paddingTop: 9, paddingBottom: 20 },
  homeHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 16 },
  kicker: { fontSize: 11, letterSpacing: 1.05, fontWeight: '800', color: '#77778A' },
  greeting: { marginTop: 11, color: C.ink, fontSize: 30, fontWeight: '700', letterSpacing: -0.6 },
  subheading: { color: '#9A9BA8', marginTop: 2, fontSize: 14 },
  avatar: { width: 43, height: 43, borderRadius: 22, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  languageRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.15 },
  languageSwitch: { flexDirection: 'row', gap: 2, padding: 3, backgroundColor: '#ECECF4', borderRadius: 20 },
  languageOption: { paddingHorizontal: 8, paddingVertical: 5, fontSize: 10, fontWeight: '700', color: '#858696', borderRadius: 16, overflow: 'hidden' },
  languageActive: { backgroundColor: C.white, color: C.purple },
  searchBox: { height: 49, borderRadius: 14, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10, marginBottom: 23 },
  searchPlaceholder: { flex: 1, color: '#9596A4', fontSize: 14 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: C.ink, letterSpacing: -0.15 },
  sectionAction: { color: C.purple, fontSize: 12, fontWeight: '700' },
  featureCard: { minHeight: 218, borderRadius: 25, backgroundColor: C.purple, paddingHorizontal: 19, paddingTop: 17, paddingBottom: 16, marginRight: 12, overflow: 'hidden', justifyContent: 'space-between' },
  featureDecorOne: { position: 'absolute', width: 196, height: 196, borderWidth: 30, borderColor: 'rgba(255,255,255,0.07)', borderRadius: 100, top: -72, right: -52 },
  featureDecorTwo: { position: 'absolute', width: 124, height: 124, borderWidth: 19, borderColor: 'rgba(255,255,255,0.06)', borderRadius: 65, bottom: 8, right: 34 },
  featureTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  featureTag: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.17)', paddingVertical: 7, paddingHorizontal: 9, borderRadius: 14 },
  featureTagText: { color: C.white, fontSize: 11, fontWeight: '700' },
  featureHours: { color: 'rgba(255,255,255,0.84)', fontSize: 12, fontWeight: '600' },
  featureEmployer: { color: '#D9D2FF', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 18 },
  featureTitle: { color: C.white, fontSize: 21, lineHeight: 27, fontWeight: '700', maxWidth: 265, marginTop: 2 },
  featureFooter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 17 },
  featureDemo: { color: '#EEEAFD', fontSize: 9, fontWeight: '800', letterSpacing: 0.34 },
  featureMeta: { color: 'rgba(255,255,255,0.72)', fontSize: 11, marginTop: 4 },
  featureArrow: { backgroundColor: C.white, width: 33, height: 33, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  matchMark: { position: 'absolute', top: 58, right: 15, flexDirection: 'row', gap: 4, alignItems: 'center', borderRadius: 13, backgroundColor: '#FFE6A2', paddingHorizontal: 8, paddingVertical: 5 },
  matchText: { color: '#74520B', fontSize: 10, fontWeight: '800' },
  listSurface: { paddingHorizontal: 15, backgroundColor: C.white, borderRadius: 20 },
  opportunityRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  rowEmployer: { color: '#838394', fontSize: 10, fontWeight: '700', letterSpacing: 0.35 },
  rowTitle: { color: C.ink, fontSize: 14, fontWeight: '700', marginTop: 3 },
  rowMeta: { color: '#9A9BA9', fontSize: 10, marginTop: 4 },
  rowDivider: { height: 1, backgroundColor: '#F0F0F5', marginLeft: 54 },
  assistantBanner: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 13, backgroundColor: '#EFEEFA', borderRadius: 18, marginTop: 16 },
  bannerTitle: { color: C.ink, fontSize: 14, fontWeight: '700' },
  bannerCopy: { color: C.muted, fontSize: 11, marginTop: 4 },
  bottomNav: { minHeight: 65, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: '#EEEFF4', flexDirection: 'row', justifyContent: 'space-around', paddingTop: 9, paddingBottom: 3 },
  navItem: { width: '20%', alignItems: 'center', justifyContent: 'center', gap: 4 },
  navLabel: { color: '#999AA7', fontSize: 9, fontWeight: '600', maxWidth: '95%' },
  screenHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 18 },
  screenTitle: { fontSize: 25, fontWeight: '700', letterSpacing: -0.45, color: C.ink, marginTop: 4 },
  inputSearch: { minHeight: 48, paddingHorizontal: 13, borderRadius: 14, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: '#EEEEF5' },
  chipSelected: { backgroundColor: C.purple },
  chipText: { color: '#777889', fontSize: 11, fontWeight: '600' },
  chipTextSelected: { color: C.white },
  chipWrap: { flexDirection: 'row', gap: 8, rowGap: 9, flexWrap: 'wrap' },
  resultCount: { fontSize: 11, color: '#9293A1', fontWeight: '600', marginBottom: 9 },
  noteStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, marginTop: 16, borderRadius: 14, backgroundColor: '#FFF7E8' },
  noteText: { flex: 1, color: '#776344', fontSize: 11, lineHeight: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginBottom: 14 },
  topIcon: { width: 38, height: 38, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  topTitle: { flex: 1, textAlign: 'center', color: C.ink, fontSize: 16, fontWeight: '700' },
  panel: { padding: 17, backgroundColor: C.white, borderRadius: 20, marginBottom: 13 },
  mapAttribution: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7, marginBottom: 8 },
  mapAttributionText: { fontSize: 10, color: '#848593' },
  mapPanel: { backgroundColor: C.white, borderRadius: 20, padding: 15, marginBottom: 15 },
  panelEyebrow: { fontSize: 11, color: '#77788A', fontWeight: '700' },
  transportRow: { flexDirection: 'row', gap: 7, marginTop: 9 },
  transportChip: { flex: 1, height: 42, borderRadius: 13, backgroundColor: '#F0F0F6', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  transportSelected: { backgroundColor: C.purple },
  transportLabel: { fontSize: 11, fontWeight: '700', color: '#77788A' },
  mapSelectedRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: '#F7F7FB', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14 },
  action: { minHeight: 49, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: C.purple, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  actionCompact: { minHeight: 42, paddingHorizontal: 10, borderRadius: 13 },
  actionSecondary: { backgroundColor: '#F1F0FA' },
  actionDisabled: { backgroundColor: '#E9E9EF' },
  actionText: { color: C.white, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  actionTextSecondary: { color: C.ink, fontSize: 12 },
  routeResult: { marginTop: 15, padding: 12, backgroundColor: '#F8F8FC', borderRadius: 15 },
  routeMetrics: { flexDirection: 'row', gap: 10 },
  routeMetric: { flex: 1, padding: 10, borderRadius: 12, backgroundColor: C.white },
  metricValue: { fontSize: 16, color: C.ink, fontWeight: '700' },
  metricLabel: { fontSize: 10, color: C.muted, marginTop: 3 },
  routeWarning: { color: '#876522', fontSize: 10, lineHeight: 15, marginTop: 10 },
  stepTitle: { color: C.ink, fontSize: 12, fontWeight: '700', marginTop: 13, marginBottom: 7 },
  routeStep: { color: '#666779', fontSize: 11, lineHeight: 16, marginBottom: 4 },
  routeActions: { flexDirection: 'row', gap: 7, marginTop: 12 },
  helperText: { color: '#888997', fontSize: 11, lineHeight: 16, marginTop: 8 },
  mapListRow: { backgroundColor: C.white, borderRadius: 18, paddingHorizontal: 13, marginBottom: 8 },
  localOnly: { backgroundColor: '#EEEDFA', borderRadius: 14, padding: 13, gap: 8, flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  emptyState: { backgroundColor: C.white, borderRadius: 18, padding: 25, alignItems: 'center', justifyContent: 'center', minHeight: 160 },
  emptyText: { color: C.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 270, marginTop: 12 },
  profileStatus: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 15 },
  profileStatusText: { color: '#658475', fontSize: 11, flex: 1 },
  settingRow: { backgroundColor: C.white, borderRadius: 15, minHeight: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 19 },
  assistantHero: { minHeight: 95, backgroundColor: C.white, borderRadius: 19, padding: 15, flexDirection: 'row', alignItems: 'center', marginBottom: 19 },
  bodyCopy: { color: '#666779', fontSize: 13, lineHeight: 20 },
  balanceCard: { backgroundColor: '#EEEAFE', borderRadius: 19, padding: 16, marginTop: 5 },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#DDD7FA' },
  fieldLabel: { color: '#6F7080', fontSize: 11, fontWeight: '700', marginBottom: 7 },
  field: { minHeight: 47, backgroundColor: '#F7F7FB', borderRadius: 13, paddingHorizontal: 13, color: C.ink, fontSize: 14 },
  detailHero: { minHeight: 219, padding: 20, borderRadius: 24, backgroundColor: C.purple, justifyContent: 'flex-end', overflow: 'hidden', marginBottom: 13 },
  detailIcon: { width: 49, height: 49, backgroundColor: 'rgba(255,255,255,0.17)', borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  detailTitle: { marginTop: 15, color: C.white, fontSize: 23, lineHeight: 29, fontWeight: '700' },
  detailMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 11, marginTop: 16 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: '#57586A', fontSize: 11, fontWeight: '600' },
  softDivider: { height: 1, backgroundColor: C.line, marginVertical: 15 },
  safetyLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 7 },
  locationLine: { flexDirection: 'row', alignItems: 'center', marginTop: 9 },
  safetyHero: { minHeight: 195, borderRadius: 22, padding: 20, backgroundColor: '#EFF8F3', alignItems: 'flex-start', justifyContent: 'center', gap: 12, marginBottom: 13 },
  employerIntro: { alignItems: 'flex-start', marginTop: 8, marginBottom: 16 },
  noticeText: { color: C.green, fontSize: 12, lineHeight: 17, marginTop: 12 },
});
