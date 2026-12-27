import Ionicons from "@expo/vector-icons/Ionicons";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text, TextInput } from "@/components/AppText";
import { Button, Card, colors, Empty, Loading, Notice, s } from "@/components/ui";
import { timeLabel } from "@/lib/api";
import { careTypeLabels, MANUAL_TYPES, QUICK_NOTES } from "@/lib/labels";
import { staffApi } from "@/lib/services";
import type { TodayActivity, TodayActivityElderly as Person } from "@/lib/types";
import { useLiveRefresh } from "@/lib/useLiveRefresh";

type Picked = ImagePicker.ImagePickerAsset;
type Draft = { text?: string; photos?: Picked[] };
/** Ô đang mở: 1 cụ, hoặc ghi chung cho nhiều cụ của 1 hoạt động */
type Open = { key: string; elderlyId?: number; group?: boolean; excluded: number[] };
type Msg = { key: string; text: string; tone: "ok" | "error" };

const MAX_PHOTOS = 5;
const keyOf = (a: TodayActivity) => `${a.startTime}|${a.endTime}|${a.activityName}|${a.careType}`;
const isOpen = (p: Person) => p.status === "Pending" || p.status === "Overdue";
const canRecord = (p: Person) => isOpen(p) && p.checkedIn && !p.isClosed;
const words = (name: string) => name.trim().split(/\s+/);
const initials = (name: string) => { const w = words(name); return `${w[0][0]}${w.length > 1 ? w[w.length - 1][0] : ""}`.toUpperCase(); };
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function statusText(p: Person) {
  if (p.status === "Done") return "Đã ghi";
  if (p.status === "Skipped") return "Đã bỏ qua";
  if (!p.checkedIn) return "Chưa check-in";
  if (p.isClosed) return "Đã chốt ngày";
  return p.status === "Overdue" ? "Quá giờ" : "Chờ ghi";
}

function avatarStyle(p: Person) {
  if (p.status === "Done") return { bg: "#ecfdf5", border: "#34d399", fg: "#047857", dashed: false };
  if (p.status === "Skipped") return { bg: "#f1f5f9", border: "#cbd5e1", fg: "#64748b", dashed: false };
  if (!canRecord(p)) return { bg: "#fff", border: "#cbd5e1", fg: "#94a3b8", dashed: true };
  return { bg: "#fef3c7", border: "#fef3c7", fg: "#92400e", dashed: false };
}

/** Ghi nhanh hôm nay (giống web): mỗi hoạt động có hàng avatar các cụ, bấm cụ nào ghi cụ đó */
export default function QuickLog() {
  const [activities, setActivities] = useState<TodayActivity[]>([]);
  const [opened, setOpened] = useState<Open | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState<Msg | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [skipReason, setSkipReason] = useState<string | null>(null);
  const [typing, setTyping] = useState(false); // vừa lưu bằng bàn phím → giữ bàn phím cho cụ kế tiếp

  const load = useCallback(async () => {
    try { setActivities(await staffApi.todayActivities()); setError(""); }
    catch (err) { setError(errorText(err, "Không tải được hoạt động hôm nay.")); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(["health", "attendance"], load);

  const patch = (k: string, value: Draft) => setDrafts((current) => ({ ...current, [k]: { ...current[k], ...value } }));

  const pick = (activity: TodayActivity, person: Person) => {
    setMsg(null); setSkipReason(null); setTyping(false);
    if (activity.careType === "VITALS" && canRecord(person)) {
      router.push({ pathname: "/care/[id]", params: { id: String(person.elderlyId), name: person.fullName, vitals: String(person.packageActivityId) } });
      return;
    }
    const key = keyOf(activity);
    setOpened((current) => current?.key === key && current.elderlyId === person.elderlyId ? null : { key, elderlyId: person.elderlyId, excluded: [] });
  };

  /** Ghi xong 1 cụ: nhảy sang cụ chưa ghi kế tiếp của cùng hoạt động */
  const moveNext = (activity: TodayActivity, doneId: number) => {
    const at = activity.elderly.findIndex((p) => p.elderlyId === doneId);
    const next = [...activity.elderly.slice(at + 1), ...activity.elderly.slice(0, at)].find(canRecord);
    setSkipReason(null);
    setOpened(next ? { key: keyOf(activity), elderlyId: next.elderlyId, excluded: [] } : null);
  };

  const record = async (activity: TodayActivity, people: Person[], text: string, photos: Picked[] = []) => {
    const careType = MANUAL_TYPES.includes(activity.careType) ? activity.careType : "NOTE";
    const failed: string[] = [];
    const saved: number[] = [];
    for (const person of people) {
      try {
        const entry = await staffApi.addEntry(person.elderlyId, { careType, description: text, isInternal: false, packageActivityId: person.packageActivityId });
        saved.push(person.elderlyId);
        if (photos.length) {
          try { await staffApi.uploadPhotos(entry.careLogId, photos); }
          catch (err) { failed.push(`${person.fullName}: đã lưu nhưng tải ảnh lỗi (${errorText(err, "thêm lại bằng nút Sửa")})`); }
        }
      } catch (err) { failed.push(`${person.fullName}: ${errorText(err, "không lưu được")}`); }
    }
    await load();
    return { saved, failed };
  };

  const saveOne = async (activity: TodayActivity, person: Person, text: string, fromKeyboard = false) => {
    if (saving || !text.trim()) return;
    const key = keyOf(activity);
    const k = `${key}#${person.elderlyId}`;
    setSaving(true); setMsg(null);
    const { saved, failed } = await record(activity, [person], text.trim(), drafts[k]?.photos);
    if (saved.length) { patch(k, { text: "", photos: [] }); setTyping(fromKeyboard); moveNext(activity, person.elderlyId); }
    setMsg(failed.length ? { key, text: failed.join(" · "), tone: "error" } : { key, text: `Đã ghi cho ${person.fullName}.`, tone: "ok" });
    setSaving(false);
  };

  const saveGroup = async (activity: TodayActivity, people: Person[]) => {
    const key = keyOf(activity);
    const k = `${key}#group`;
    const text = drafts[k]?.text?.trim();
    if (saving || !text || people.length === 0) return;
    setSaving(true); setMsg(null);
    const { saved, failed } = await record(activity, people, text);
    if (saved.length) { patch(k, { text: "" }); setOpened(null); }
    setMsg(failed.length ? { key, text: failed.join(" · "), tone: "error" } : { key, text: `Đã ghi cho ${saved.length} cụ.`, tone: "ok" });
    setSaving(false);
  };

  const skip = async (activity: TodayActivity, person: Person) => {
    if (saving || !skipReason?.trim()) return;
    const key = keyOf(activity);
    setSaving(true); setMsg(null);
    try {
      await staffApi.addEntry(person.elderlyId, { careType: "SKIP", description: skipReason.trim(), isInternal: false, packageActivityId: person.packageActivityId });
      await load();
      setMsg({ key, text: `Đã bỏ qua hoạt động cho ${person.fullName}.`, tone: "ok" });
      moveNext(activity, person.elderlyId);
    } catch (err) { setMsg({ key, text: errorText(err, "Không bỏ qua được hoạt động."), tone: "error" }); }
    finally { setSaving(false); }
  };

  const addPhotos = async (activity: TodayActivity, k: string, camera: boolean) => {
    const have = drafts[k]?.photos ?? [];
    if (have.length >= MAX_PHOTOS) return;
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      setMsg({ key: keyOf(activity), text: "Chưa cho phép dùng camera.", tone: "error" });
      return;
    }
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - have.length });
    if (!result.canceled) patch(k, { photos: [...have, ...result.assets].slice(0, MAX_PHOTOS) });
  };

  const personPanel = (activity: TodayActivity, person: Person) => {
    const k = `${keyOf(activity)}#${person.elderlyId}`;
    const draft = drafts[k] ?? {};
    const allergies = person.allergies && !/^không/i.test(person.allergies.trim()) ? person.allergies : null;
    return (
      <View style={{ marginTop: 12, borderTopWidth: 1, borderColor: colors.line, paddingTop: 10, gap: 8 }}>
        <Text style={s.muted}>
          <Text style={{ fontWeight: "700", color: colors.text }}>{person.fullName}</Text> · {statusText(person)}{person.recordedAt ? ` ${timeLabel(person.recordedAt)}` : ""}
          {allergies ? <Text style={{ color: colors.danger }}> · Dị ứng: {allergies}</Text> : null}
        </Text>
        {!canRecord(person) ? <Text style={{ color: colors.text, fontSize: 14 }}>{isOpen(person) ? "Chưa ghi được cho cụ này." : `${person.status === "Skipped" ? "Lý do bỏ qua: " : ""}${person.note ?? ""}`}</Text> : (
          <>
            <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
              {(QUICK_NOTES[activity.careType] ?? QUICK_NOTES.NOTE).map((text) => (
                <Pressable key={text} accessibilityRole="button" disabled={saving} onPress={() => void saveOne(activity, person, text)}
                  style={{ borderWidth: 1, borderColor: "#99f6e4", backgroundColor: "#f0fdfa", borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, opacity: saving ? 0.5 : 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: colors.primaryDark }}>{text}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput key={k} autoFocus={typing} style={s.input} maxLength={1000} returnKeyType="done" accessibilityLabel={`Nội dung cho ${person.fullName}`}
              placeholder={`Nội dung cho cụ ${words(person.fullName).at(-1)}`} placeholderTextColor={colors.faint}
              value={draft.text ?? ""} onChangeText={(text) => patch(k, { text })} onSubmitEditing={() => void saveOne(activity, person, draft.text ?? "", true)} />
            <View style={[s.row, { gap: 6, flexWrap: "wrap" }]}>
              <Button small variant="outline" icon="camera-outline" title="Chụp" disabled={saving} onPress={() => void addPhotos(activity, k, true)} />
              <Button small variant="outline" icon="image-outline" title={draft.photos?.length ? `${draft.photos.length} ảnh` : "Ảnh"} disabled={saving} onPress={() => void addPhotos(activity, k, false)} />
              {!!draft.photos?.length && <Button small variant="soft" title="Bỏ ảnh" disabled={saving} onPress={() => patch(k, { photos: [] })} />}
              <Button small variant="outline" title="Bỏ qua" disabled={saving} onPress={() => setSkipReason(skipReason === null ? "" : null)} />
              <Button small title="Lưu" loading={saving} disabled={!draft.text?.trim()} onPress={() => void saveOne(activity, person, draft.text ?? "")} />
            </View>
            {skipReason !== null && (
              <View style={{ gap: 6, backgroundColor: "#f8fafc", borderRadius: 12, padding: 8 }}>
                <TextInput autoFocus style={s.input} maxLength={1000} accessibilityLabel="Lý do bỏ qua" placeholder="Lý do bỏ qua (gia đình xem được)" placeholderTextColor={colors.faint} value={skipReason} onChangeText={setSkipReason} />
                <Button small variant="outline" title="Xác nhận bỏ qua" disabled={saving || !skipReason.trim()} onPress={() => void skip(activity, person)} />
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  const groupPanel = (activity: TodayActivity, excluded: number[]) => {
    const key = keyOf(activity);
    const k = `${key}#group`;
    const waiting = activity.elderly.filter(canRecord);
    const chosen = waiting.filter((p) => !excluded.includes(p.elderlyId));
    return (
      <View style={{ marginTop: 12, borderTopWidth: 1, borderColor: colors.line, paddingTop: 10, gap: 8 }}>
        <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
          {waiting.map((p) => {
            const on = !excluded.includes(p.elderlyId);
            return (
              <Pressable key={p.elderlyId} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setOpened({ key, group: true, excluded: on ? [...excluded, p.elderlyId] : excluded.filter((id) => id !== p.elderlyId) })}
                style={{ borderWidth: 1, borderColor: on ? "#5eead4" : colors.border, backgroundColor: on ? "#f0fdfa" : "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: on ? colors.primaryDark : colors.faint, textDecorationLine: on ? "none" : "line-through" }}>{p.fullName}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput style={s.input} maxLength={1000} returnKeyType="done" accessibilityLabel="Nội dung chung" placeholder="Nội dung ghi chung cho các cụ đang chọn" placeholderTextColor={colors.faint}
          value={drafts[k]?.text ?? ""} onChangeText={(text) => patch(k, { text })} onSubmitEditing={() => void saveGroup(activity, chosen)} />
        <Button title={`Lưu cho ${chosen.length} cụ`} loading={saving} disabled={!drafts[k]?.text?.trim() || chosen.length === 0} onPress={() => void saveGroup(activity, chosen)} />
      </View>
    );
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      {loading ? <Loading /> : activities.length === 0 ? (error ? null : <Empty text="Không có việc cần ghi: bạn chưa được phân công cụ nào hôm nay, hoặc hôm nay không có lịch hoạt động." />) : (
        <>
          <Text style={[s.muted, { marginBottom: 8 }]}>Chạm vào cụ để ghi. Vàng: chờ ghi · Xanh: đã ghi · Viền đứt: chưa ghi được.</Text>
          {activities.map((activity) => {
            const key = keyOf(activity);
            const done = activity.elderly.filter((p) => p.status === "Done").length;
            const waiting = activity.elderly.filter(canRecord).length;
            const active = opened?.key === key ? opened : null;
            const current = activity.elderly.find((p) => p.elderlyId === active?.elderlyId);
            const shortNames = activity.elderly.map((p) => words(p.fullName).at(-1));
            return (
              <Card key={key} style={{ padding: 12, ...(active ? { borderColor: "#5eead4" } : {}) }}>
                <View style={[s.row, { gap: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>{activity.startTime} {activity.activityName}</Text>
                    <Text style={s.muted}>{careTypeLabels[activity.careType] ?? activity.careType} · {done}/{activity.elderly.length} đã ghi</Text>
                  </View>
                  {activity.careType !== "VITALS" && waiting > 1 && <Button small variant="soft" title={`Ghi chung ${waiting}`} disabled={saving}
                    onPress={() => { setMsg(null); setSkipReason(null); setOpened(active?.group ? null : { key, group: true, excluded: [] }); }} />}
                </View>
                <View style={[s.row, { flexWrap: "wrap", gap: 8, marginTop: 10 }]}>
                  {activity.elderly.map((person) => {
                    const short = words(person.fullName).at(-1)!;
                    const label = shortNames.filter((n) => n === short).length > 1 ? words(person.fullName).slice(-2).join(" ") : short;
                    const look = avatarStyle(person);
                    const chosen = current?.elderlyId === person.elderlyId;
                    return (
                      <Pressable key={person.elderlyId} disabled={saving} onPress={() => pick(activity, person)} accessibilityRole="button" accessibilityLabel={`${person.fullName}, ${statusText(person)}`} style={{ width: 56, alignItems: "center" }}>
                        <View style={{ borderWidth: 2, borderColor: chosen ? "#0ea5e9" : "transparent", borderRadius: 999, padding: 1 }}>
                          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: look.bg, borderWidth: 1.5, borderColor: look.border, borderStyle: look.dashed ? "dashed" : "solid" }}>
                            {person.status === "Done" ? <Ionicons name="checkmark" size={22} color={look.fg} /> : <Text style={{ fontSize: 13, fontWeight: "700", color: look.fg }}>{person.status === "Skipped" ? "–" : initials(person.fullName)}</Text>}
                          </View>
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: 12, marginTop: 2, color: chosen ? colors.text : colors.muted, fontWeight: chosen ? "700" : "500" }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {msg?.key === key && <View style={{ marginTop: 10 }}><Notice text={msg.text} tone={msg.tone} /></View>}
                {current && personPanel(activity, current)}
                {active?.group && groupPanel(activity, active.excluded)}
              </Card>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}
