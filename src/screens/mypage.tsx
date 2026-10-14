import { MaterialIcons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { JobPreferencePresets } from '@web/domain/constants';
import type { ProfileTechItem, Resume, User } from '@web/domain/types';
import { TECH_SKILL_LEVELS, canonicalSkill, sameSkill, searchSkills, techSkillLevelOf } from '@web/features/resume/skills/skillCatalog';

import { useSession } from '../auth/session';
import { WEB_URL } from '../data/http';
import { updateProfile } from '../data/people';
import { useDb } from '../data/query';
import { useTheme } from '../theme/Theme';
import { Btn, Card, Chip, Field, Screen, T, fmt, todayKey, type IconName } from '../ui/kit';

/**
 * 마이페이지 — 웹 `features/mypage/MyPageScreen.tsx` 와 같은 구성.
 * 카드 다섯이 쌓인다: 프로필 요약, 개인 정보, 기술 스택, 취업 희망 조건, 비밀번호.
 * 항목은 「아이콘 · 라벨 · 값 · 연필」 한 줄이고, 연필을 누르면 그 자리에서 고친다.
 */
export function MyPage() {
  const { user } = useSession();
  if (!user) return <Screen title="마이페이지">{null}</Screen>;
  return (
    <Screen title="마이페이지">
      <T variant="caption" tone="secondary" style={{ marginTop: -4 }}>
        프로필 · 연락처 · 기술 스택 · 취업 희망 조건 · 비밀번호를 관리합니다.
      </T>
      <ProfileOverviewCard user={user} />
      <PersonalInfoCard user={user} />
      <TechStackCard user={user} />
      <JobPreferencesCard user={user} />
      <PasswordCard />

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4, paddingTop: 4 }}>
        <TextLink icon="tour" label="이용 안내 다시보기" onPress={() => go('/tour?replay=1')} />
        <TextLink icon="picture-as-pdf" label="PDF 매뉴얼 보기" onPress={() => void Linking.openURL(`${WEB_URL}/manuals/${manualFile(user.role)}`)} />
      </View>
    </Screen>
  );
}

function go(path: string) {
  router.push(path as never);
}

function manualFile(role: string): string {
  return role === 'admin' ? 'admin_manual.pdf' : role === 'instructor' ? 'instructor_manual.pdf' : 'student_manual.pdf';
}

/** 「SK네트웍스 Family AI 캠프 34기」를 과정 이름과 기수로 나눈다 */
function splitCohort(name: string): { course: string; term: string } {
  const match = /^(.*)\s+(\d+기)$/.exec((name ?? '').trim());
  return match === null ? { course: name || '-', term: '-' } : { course: match[1].trim(), term: match[2] };
}

/** 저장 → 서버가 bootstrap 을 다시 보내 화면이 따라간다. 실패하면 카드 아래에 이유를 적는다 */
function useSave() {
  const [error, setError] = useState<string | null>(null);
  const save = (uid: string, patch: Partial<User>) => {
    setError(null);
    void updateProfile(uid, patch).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : '저장하지 못했습니다.'));
  };
  return { error, save };
}

function CardTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
      <T variant="subtitle" style={{ flex: 1 }}>{title}</T>
      {right}
    </View>
  );
}

function Rule() {
  const { palette } = useTheme();
  return <View style={{ height: 1, backgroundColor: palette.border, marginVertical: 4 }} />;
}

function IconBtn({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.5 : 1 })}>
      <MaterialIcons name={icon} size={20} color={palette.textSecondary} />
    </Pressable>
  );
}

function TextLink({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
    >
      <MaterialIcons name={icon} size={18} color={palette.primary} />
      <Text style={{ color: palette.primary, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function ProfileOverviewCard({ user }: { user: User }) {
  const { palette } = useTheme();
  const { course, term } = splitCohort(user.cohortName);
  const rows: [string, string][] = [
    ['교육과정', course],
    ['기수', term],
    ['계정 생성일', user.createdAt ? fmt(user.createdAt) : '-'],
    ['마지막 로그인', user.lastLoginAt ? fmt(user.lastLoginAt) : '-'],
  ];
  return (
    <Card style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View>
          <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.primaryLight }}>
            <MaterialIcons name="person" size={34} color={palette.primary} />
          </View>
          <View
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 22,
              height: 22,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
            }}
          >
            <MaterialIcons name="photo-camera" size={12} color={palette.textSecondary} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="title">{user.displayName}님</T>
          <T variant="caption" tone="secondary" numberOfLines={1}>{user.cohortName}</T>
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {rows.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', gap: 12 }}>
            <T variant="caption" tone="secondary" style={{ width: 84 }}>{label}</T>
            <T variant="caption" style={{ flex: 1 }}>{value}</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function PersonalInfoCard({ user }: { user: User }) {
  const { palette } = useTheme();
  const { error, save } = useSave();
  const links = user.socialLinks ?? {};
  const hasPersonalEmail = Boolean(user.personalEmail);
  return (
    <Card style={{ gap: 8 }}>
      <CardTitle title="개인 정보" />
      {!hasPersonalEmail ? (
        <View style={{ padding: 10, borderRadius: 10, backgroundColor: `${palette.warning}1f` }}>
          <T variant="caption" style={{ color: palette.warning }}>개인 이메일이 등록되지 않았습니다. 구글폼 제출 연동을 위해 등록해 주세요.</T>
        </View>
      ) : null}
      <EditableRow
        icon="mail"
        label="개인 이메일 (구글폼)"
        value={user.personalEmail}
        empty="등록된 이메일 없음"
        keyboard="email-address"
        onSave={(v) => save(user.uid, { personalEmail: v })}
      />
      <Rule />
      <EditableRow
        icon="calendar-today"
        label="생년월일"
        value={user.birthDate}
        empty="미입력"
        placeholder="1998-03-15"
        validate={(v) => (v === '' || isBirthDate(v) ? null : 'YYYY-MM-DD 형식으로 입력해 주세요.')}
        onSave={(v) => save(user.uid, { birthDate: v })}
      />
      <Rule />
      <EditableRow
        icon="code"
        label="GitHub"
        value={links.github}
        keyboard="url"
        onSave={(v) => save(user.uid, { socialLinks: { ...links, github: v } })}
      />
      <Rule />
      <EditableRow
        icon="article"
        label="블로그"
        value={links.blog}
        keyboard="url"
        onSave={(v) => save(user.uid, { socialLinks: { ...links, blog: v } })}
      />
      {error ? <T variant="caption" tone="error">{error}</T> : null}
    </Card>
  );
}

function isBirthDate(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && text >= '1900-01-01' && text <= todayKey();
}

/** 아이콘 · 라벨 · 값 · 연필 한 줄. 연필을 누르면 그 자리가 입력칸이 된다 */
function EditableRow({
  icon,
  label,
  value,
  empty = '등록된 링크 없음',
  placeholder,
  keyboard,
  validate,
  onSave,
}: {
  icon: IconName;
  label: string;
  value?: string;
  empty?: string;
  placeholder?: string;
  keyboard?: 'default' | 'email-address' | 'url';
  validate?: (value: string) => string | null;
  onSave: (next: string) => void;
}) {
  const { palette } = useTheme();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const filled = Boolean(value);
  return (
    <View style={{ flexDirection: 'row', alignItems: editing ? 'flex-start' : 'center', gap: 12, paddingVertical: 4 }}>
      <MaterialIcons name={icon} size={18} color={palette.textSecondary} style={{ marginTop: editing ? 2 : 0 }} />
      <View style={{ flex: 1, gap: 4 }}>
        <T variant="label">{label}</T>
        {editing ? (
          <View style={{ gap: 8 }}>
            <TextInput
              value={draft}
              onChangeText={(text) => {
                setDraft(text);
                setProblem(null);
              }}
              autoFocus
              autoCapitalize="none"
              keyboardType={keyboard}
              placeholder={placeholder}
              placeholderTextColor={palette.textHint}
              style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, color: palette.text, backgroundColor: palette.surface }}
            />
            {problem ? <T variant="caption" tone="error">{problem}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Btn
                  label="저장"
                  onPress={() => {
                    const next = draft.trim();
                    const reason = validate?.(next) ?? null;
                    if (reason) {
                      setProblem(reason);
                      return;
                    }
                    onSave(next);
                    setEditing(false);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Btn
                  label="취소"
                  tone="ghost"
                  onPress={() => {
                    setDraft(value ?? '');
                    setProblem(null);
                    setEditing(false);
                  }}
                />
              </View>
            </View>
          </View>
        ) : filled ? (
          <T tone="secondary" numberOfLines={1}>{value}</T>
        ) : (
          <T tone="hint">{empty}</T>
        )}
      </View>
      {!editing ? (
        <IconBtn
          icon="edit"
          label={`${label} 수정`}
          onPress={() => {
            setDraft(value ?? '');
            setEditing(true);
          }}
        />
      ) : null}
    </View>
  );
}

type TechItem = { id: string; name: string; level: string };
const techId = () => `pt${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

/** 가져올 이력서 — 기본 이력서 중 가장 최근에 고친 것, 없으면 아무 이력서 중 가장 최근. 기술스택이 있는 것만 */
function resumeWithTech(resumes: Resume[]): Resume | undefined {
  const withTech = resumes.filter((r) => r.content.techStack.some((t) => t.name.trim() !== ''));
  const time = (r: Resume) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0);
  const latest = (list: Resume[]) => [...list].sort((a, b) => time(b) - time(a))[0];
  return latest(withTech.filter((r) => r.isBaseResume)) ?? latest(withTech);
}

/**
 * 기술 스택 — 이력서 기술스택이 「마이페이지에서 불러오기」로 가져가는 원본.
 * 칩을 누르면 숙련도 5단계(웹과 같은 설명)를 고르고, ✕ 로 지운다.
 */
function TechStackCard({ user }: { user: User }) {
  const { palette } = useTheme();
  const { error, save: saveUser } = useSave();
  const resumes = (useDb()?.resumes ?? []).filter((r) => r.userId === user.uid);
  const [items, setItems] = useState<TechItem[]>(() =>
    (user.techStack ?? (user.skills ?? []).map((name) => ({ name, level: '' }))).map((t) => ({ id: techId(), name: t.name, level: t.level ?? '' })),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const save = (next: TechItem[]) => {
    setItems(next);
    const techStack: ProfileTechItem[] = next.filter((t) => t.name.trim() !== '').map(({ name, level }) => ({ name, level }));
    saveUser(user.uid, { techStack, skills: techStack.map((t) => t.name) });
  };
  const add = (raw: string) => {
    const name = canonicalSkill(raw.trim());
    setQuery('');
    if (!name || items.some((t) => sameSkill(t.name, name))) return;
    save([...items, { id: techId(), name, level: '' }]);
  };

  const source = resumeWithTech(resumes);
  const fresh = (source?.content.techStack ?? []).filter((t) => t.name.trim() !== '' && !items.some((mine) => sameSkill(mine.name, t.name)));
  const active = items.find((t) => t.id === activeId);
  const suggestions = query.trim() ? searchSkills(query).filter((name) => !items.some((t) => sameSkill(t.name, name))).slice(0, 6) : [];

  return (
    <Card style={{ gap: 10 }}>
      <CardTitle
        title="기술 스택"
        right={
          fresh.length > 0 ? (
            <TextLink
              icon="download"
              label={`이력서에서 가져오기 (${fresh.length})`}
              onPress={() => save([...items, ...fresh.map((t) => ({ id: techId(), name: t.name, level: t.level ?? '' }))])}
            />
          ) : null
        }
      />
      <T variant="caption" tone="secondary">여기 적어 두면 이력서 기술스택에서 「마이페이지에서 불러오기」로 한 번에 넣을 수 있어요.</T>

      {items.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {items.map((item) => {
            const selected = item.id === activeId;
            const level = item.level.trim();
            return (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: selected ? palette.primary : palette.border,
                  backgroundColor: selected ? palette.primaryLight : palette.surface,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name} 숙련도 고르기`}
                  onPress={() => setActiveId(selected ? null : item.id)}
                  style={{ paddingLeft: 12, paddingRight: 4, paddingVertical: 7 }}
                >
                  <Text style={{ color: palette.text, fontSize: 14 }}>
                    {item.name}
                    {level ? <Text style={{ color: palette.primary, fontWeight: '600' }}>{` · ${level}`}</Text> : null}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name} 지우기`}
                  hitSlop={6}
                  onPress={() => {
                    if (selected) setActiveId(null);
                    save(items.filter((t) => t.id !== item.id));
                  }}
                  style={{ paddingLeft: 2, paddingRight: 10, paddingVertical: 7 }}
                >
                  <MaterialIcons name="close" size={14} color={palette.textSecondary} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {active ? (
        <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: palette.background, borderWidth: 1, borderColor: palette.border }}>
          <View style={{ gap: 2 }}>
            <T variant="label">{active.name} 숙련도</T>
            <T variant="caption" tone="hint">(선택) 같은 단계를 다시 누르면 지워집니다</T>
          </View>
          {active.level.trim() && !techSkillLevelOf(active.level) ? (
            <T variant="caption" tone="secondary">기존 값 &apos;{active.level}&apos;은(는) 단계 목록에 없습니다. 아래에서 다시 고르면 바뀝니다.</T>
          ) : null}
          {TECH_SKILL_LEVELS.map((level) => {
            const selected = techSkillLevelOf(active.level)?.label === level.label;
            return (
              <Pressable
                key={level.label}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => save(items.map((t) => (t.id === active.id ? { ...t, level: selected ? '' : level.label } : t)))}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: selected ? palette.primary : palette.border,
                  backgroundColor: selected ? palette.primaryLight : palette.surface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ width: 48, fontWeight: '700', color: selected ? palette.primary : palette.text }}>{level.label}</Text>
                <T variant="caption" tone="secondary" style={{ flex: 1 }}>{level.description}</T>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => add(query)}
          placeholder="기술 이름 입력 (예: Python)"
          placeholderTextColor={palette.textHint}
          autoCapitalize="none"
          returnKeyType="done"
          style={{ flex: 1, borderWidth: 1, borderColor: palette.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, color: palette.text, backgroundColor: palette.surface }}
        />
        <View style={{ width: 72 }}>
          <Btn label="추가" tone="ghost" onPress={() => add(query)} />
        </View>
      </View>
      {suggestions.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {suggestions.map((name) => (
            <Chip key={name} label={`+ ${name}`} onPress={() => add(name)} />
          ))}
        </View>
      ) : null}
      {error ? <T variant="caption" tone="error">{error}</T> : null}
    </Card>
  );
}

type PrefKey = 'targetRoles' | 'regions' | 'employmentTypes';

function JobPreferencesCard({ user }: { user: User }) {
  const { palette } = useTheme();
  const { error, save } = useSave();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState<Record<PrefKey, string>>({ targetRoles: '', regions: '', employmentTypes: '' });
  const p = user.jobPreferences;
  const rows: [string, PrefKey][] = [
    ['희망 직무', 'targetRoles'],
    ['희망 근무지역', 'regions'],
    ['희망 고용형태', 'employmentTypes'],
  ];
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const setValues = (key: PrefKey, next: string[]) => save(user.uid, { jobPreferences: { ...p, [key]: next } });

  return (
    <Card style={{ gap: 10 }}>
      <CardTitle title="취업 희망 조건" right={<IconBtn icon={editing ? 'close' : 'edit'} label={editing ? '수정 닫기' : '수정'} onPress={() => setEditing((v) => !v)} />} />
      <T variant="caption" tone="secondary">이력서에는 표시되지 않고 커리어 코치의 맞춤 공고 추천에만 쓰입니다.</T>

      {rows.map(([label, key]) => {
        const values = p[key] ?? [];
        const presets: readonly string[] = JobPreferencePresets[key];
        const custom = values.filter((v) => !presets.some((x) => same(x, v)));
        const options = [...presets, ...custom];
        return (
          <View key={key} style={{ gap: 6, paddingTop: 4 }}>
            <T variant="label">{label}</T>
            {editing ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {options.map((option) => {
                    const on = values.some((v) => same(v, option));
                    return (
                      <Chip
                        key={option}
                        label={option}
                        selected={on}
                        onPress={() => setValues(key, on ? values.filter((v) => !same(v, option)) : [...values, option])}
                      />
                    );
                  })}
                </View>
                <TextInput
                  value={typed[key]}
                  onChangeText={(text) => setTyped((prev) => ({ ...prev, [key]: text }))}
                  onSubmitEditing={() => {
                    const text = typed[key].trim();
                    setTyped((prev) => ({ ...prev, [key]: '' }));
                    if (!text || values.some((v) => same(v, text))) return;
                    setValues(key, [...values, presets.find((x) => same(x, text)) ?? text]);
                  }}
                  placeholder={`${label.replace('희망 ', '')} 직접 입력 후 완료`}
                  placeholderTextColor={palette.textHint}
                  returnKeyType="done"
                  style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: palette.text, backgroundColor: palette.surface }}
                />
              </>
            ) : values.length === 0 ? (
              <T tone="hint">미입력</T>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {values.map((v) => (
                  <View key={v} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: palette.primaryLight }}>
                    <Text style={{ color: palette.primary, fontSize: 13, fontWeight: '600' }}>{v}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
      {error ? <T variant="caption" tone="error">{error}</T> : null}
    </Card>
  );
}

function PasswordCard() {
  const { palette } = useTheme();
  const { changePassword } = useSession();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const touch = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setError(null);
    setDone(false);
  };

  const submit = () => {
    setDone(false);
    if (next.length < 8) return setError('비밀번호는 8자 이상이어야 합니다.');
    if (next !== confirm) return setError('두 번 입력한 비밀번호가 다릅니다.');
    setSaving(true);
    void changePassword(next, current).then((result) => {
      setSaving(false);
      if (!result.ok) return setError(result.message);
      setError(null);
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
    });
  };

  return (
    <Card style={{ gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
        <T variant="subtitle" style={{ flex: 1 }}>비밀번호 변경</T>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={palette.textSecondary} />
      </Pressable>
      {open ? (
        <>
          <T variant="caption" tone="secondary">현재 비밀번호를 확인한 뒤 새 비밀번호로 바꿉니다.</T>
          <Field label="현재 비밀번호" value={current} onChangeText={touch(setCurrent)} secure />
          <Field label="새 비밀번호" value={next} onChangeText={touch(setNext)} secure />
          <Field label="새 비밀번호 확인" value={confirm} onChangeText={touch(setConfirm)} secure />
          {error ? <T variant="caption" tone="error">{error}</T> : null}
          {done ? <T variant="caption" tone="success">비밀번호를 바꿨습니다. 다음 로그인부터 새 비밀번호를 쓰세요.</T> : null}
          <Btn label={saving ? '변경 중' : '변경'} tone="ghost" onPress={submit} disabled={saving} />
        </>
      ) : null}
    </Card>
  );
}
