import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import type { AlertPopup } from '@web/domain/types';

/**
 * 학생이 확인한 알림 팝업 — 종 아이콘의 안 읽음 숫자와 알림 목록의 점에 쓴다.
 * 서버의 읽음 기록(markAlertRead)은 관리자 화면용이라 학생 스냅샷에 오지 않으므로, 기기에 따로 기억한다.
 */
const key = (uid: string) => `lms_alert_seen:${uid}`;
const listeners = new Set<() => void>();
let current: { uid: string; ids: Set<string> } = { uid: '', ids: new Set() };
let version = 0;

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

async function load(uid: string): Promise<void> {
  if (current.uid === uid) return;
  current = { uid, ids: new Set() };
  try {
    const raw = await AsyncStorage.getItem(key(uid));
    if (current.uid === uid && raw) current = { uid, ids: new Set(JSON.parse(raw) as string[]) };
  } catch {
    /* 기억이 없으면 모두 안 읽음으로 본다 */
  }
  emit();
}

export function markAlertSeen(uid: string, id: string): void {
  if (!uid || current.uid !== uid || current.ids.has(id)) return;
  current.ids.add(id);
  emit();
  void AsyncStorage.setItem(key(uid), JSON.stringify([...current.ids].slice(-300))).catch(() => undefined);
}

export function useSeenAlerts(uid: string): Set<string> {
  useEffect(() => {
    if (uid) void load(uid);
  }, [uid]);
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
  );
  return current.uid === uid ? current.ids : new Set();
}

function hhmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 지금 학생에게 보여야 하는 알림 — 켜져 있고, 끝난 날짜 · 노출 시간대 안 (웹 AlertPopupHost 와 같은 조건) */
export function visibleAlerts(alerts: AlertPopup[], now = new Date()): AlertPopup[] {
  const today = dayKey(now);
  const time = hhmm(now);
  return alerts.filter((popup) => {
    if (!popup.isActive) return false;
    if (popup.endDate && popup.endDate < today) return false;
    if (popup.startTime && time < popup.startTime) return false;
    if (popup.endTime && time > popup.endTime) return false;
    return true;
  });
}
