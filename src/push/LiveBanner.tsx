import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AlertPopup } from '@web/domain/types';

import { useSession } from '../auth/session';
import { markAlertRead, useAlerts, useNotices } from '../data/notices';
import { useDb } from '../data/query';
import { useTheme } from '../theme/Theme';
import { typography } from '../theme/tokens';
import { todayKey } from '../ui/kit';

/**
 * 앱이 켜져 있는 동안 새 공지 · 알림 팝업이 오면 위에서 배너로 알린다.
 * 데이터는 bootstrap 이 15초마다 다시 받아 오므로(data/query.ts) 새로고침하지 않아도 뜬다.
 */
interface BannerItem {
  key: string;
  label: string;
  title: string;
  body: string;
  open: () => void;
}

const SHOW_MS = 6000;
const shownKey = (uid: string) => `lxp_alert_shown:${uid}`;

function hhmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** 웹 AlertPopupHost 와 같은 노출 조건 — 켜져 있고, 끝난 날짜 · 시간대 안 */
function visibleNow(popup: AlertPopup, now: Date): boolean {
  if (!popup.isActive) return false;
  if (popup.endDate && popup.endDate < todayKey(now)) return false;
  const time = hhmm(now);
  if (popup.startTime && time < popup.startTime) return false;
  if (popup.endTime && time > popup.endTime) return false;
  return true;
}

function oneLine(text: string): string {
  return text.replace(/<[^>]+>/g, ' ').replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim();
}

export function LiveBanner() {
  const { user } = useSession();
  const db = useDb();
  const notices = useNotices();
  const alerts = useAlerts();
  const [queue, setQueue] = useState<BannerItem[]>([]);
  const noticeBaseline = useRef<Set<string> | null>(null);
  const shownAlerts = useRef<Set<string> | null>(null);
  const uid = user?.uid ?? '';
  const role = user?.role;

  // 계정이 바뀌면 처음부터 다시 센다
  useEffect(() => {
    noticeBaseline.current = null;
    shownAlerts.current = null;
    setQueue([]);
    if (!uid) return;
    void AsyncStorage.getItem(shownKey(uid))
      .then((raw) => {
        shownAlerts.current = new Set(raw ? (JSON.parse(raw) as string[]) : []);
      })
      .catch(() => {
        shownAlerts.current = new Set();
      });
  }, [uid]);

  // 새 공지 — 처음 받은 목록은 기준으로만 삼고, 그 뒤에 생긴 글만 알린다(내가 쓴 글은 빼고)
  useEffect(() => {
    if (!db || !uid) return;
    const ids = new Set(notices.map((row) => row.id));
    if (noticeBaseline.current === null) {
      noticeBaseline.current = ids;
      return;
    }
    const baseline = noticeBaseline.current;
    const fresh = notices.filter((row) => !baseline.has(row.id) && row.authorId !== uid);
    notices.forEach((row) => baseline.add(row.id));
    if (fresh.length === 0) return;
    const items = fresh.map<BannerItem>((row) => ({
      key: `notice:${row.id}`,
      label: '새 공지',
      title: row.title,
      body: oneLine(row.content ?? ''),
      open: () => {
        if (role === 'student') router.push(`/(student)/notice/${encodeURIComponent(row.id)}` as never);
        else if (role === 'admin') router.push('/(admin)/board' as never);
        else router.push('/(instructor)/board' as never);
      },
    }));
    setQueue((prev) => [...prev, ...items]);
  }, [db, notices, uid, role]);

  // 알림 팝업 — 학생만, 이 기기에서 아직 띄우지 않은 것
  useEffect(() => {
    if (!db || !uid || role !== 'student' || shownAlerts.current === null) return;
    const shown = shownAlerts.current;
    const now = new Date();
    const fresh = alerts.filter((popup) => visibleNow(popup, now) && !shown.has(popup.id));
    if (fresh.length === 0) return;
    fresh.forEach((popup) => shown.add(popup.id));
    void AsyncStorage.setItem(shownKey(uid), JSON.stringify([...shown].slice(-200))).catch(() => undefined);
    const items = fresh.map<BannerItem>((popup) => ({
      key: `alert:${popup.id}`,
      label: '알림',
      title: popup.title,
      body: oneLine(popup.content ?? ''),
      open: () => {
        markAlertRead(popup.id);
        Alert.alert(popup.title, oneLine(popup.content ?? '') || ' ', [{ text: '확인' }]);
      },
    }));
    setQueue((prev) => [...prev, ...items]);
  }, [db, alerts, uid, role]);

  const current = queue[0];
  const dismiss = () => setQueue((prev) => prev.slice(1));

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(timer);
  }, [current?.key]);

  if (!current) return null;
  return <BannerView key={current.key} item={current} more={queue.length - 1} onClose={dismiss} />;
}

function BannerView({ item, more, onClose }: { item: BannerItem; more: number; onClose: () => void }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const slide = useRef(new Animated.Value(-160)).current;

  useEffect(() => {
    Animated.spring(slide, { toValue: 0, useNativeDriver: true, friction: 9, tension: 70 }).start();
  }, [slide]);

  // 넓은 화면(아이패드)에서는 가운데에 알맞은 폭으로 띄운다
  const bannerWidth = Math.min(width - 24, 520);

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', zIndex: 1000 }}>
      <Animated.View style={{ marginTop: insets.top + 8, width: bannerWidth, transform: [{ translateY: slide }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.label}: ${item.title}`}
          onPress={() => {
            onClose();
            item.open();
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingVertical: 12,
            paddingHorizontal: 14,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: palette.border,
            backgroundColor: palette.surface,
            opacity: pressed ? 0.92 : 1,
            shadowColor: '#0f172a',
            shadowOpacity: 0.18,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
          })}
        >
          <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.primary }}>
            <MaterialIcons name="notifications-active" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.label, { color: palette.primaryDark }]}>
              {item.label}
              {more > 0 ? `  · 외 ${more}건` : ''}
            </Text>
            <Text style={[typography.subtitle, { color: palette.text, fontSize: 15 }]} numberOfLines={1}>
              {item.title}
            </Text>
            {item.body ? (
              <Text style={[typography.caption, { color: palette.textSecondary }]} numberOfLines={1}>
                {item.body}
              </Text>
            ) : null}
          </View>
          <Pressable accessibilityLabel="알림 닫기" hitSlop={10} onPress={onClose} style={{ padding: 4 }}>
            <MaterialIcons name="close" size={20} color={palette.textHint} />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}
