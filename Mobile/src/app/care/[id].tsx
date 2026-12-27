import { useLiveRefresh } from "@/lib/useLiveRefresh";
import * as ImagePicker from "expo-image-picker";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Image, Linking, Pressable, RefreshControl, ScrollView, Switch, View } from "react-native";
import { Text, TextInput } from "@/components/AppText";
import { ElderStrip } from "@/components/ElderStrip";
import { EntryCard } from "@/components/EntryCard";
import { IncidentsTab } from "@/components/IncidentsTab";
import { ServicesTab } from "@/components/ServicesTab";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Card, Chips, colors, Empty, Field, IconTile, KeyValue, Loading, Notice, s, Section } from "@/components/ui";
import { GreenHeader } from "@/components/GreenHeader";
import { dmLabel, timeLabel } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { careTypeLabels, conditionLabels, EDITABLE_TYPES, MANUAL_TYPES, roleLabels, statusLabels } from "@/lib/labels";
import { staffApi } from "@/lib/services";
import { staffMoreApi } from "@/lib/services2";
import { staffExtraApi } from "@/lib/services3";
import type { StaffOverview } from "@/lib/types2";
import type { ScheduleWeek } from "@/lib/types3";
import { bpLevel, entryLevel, levelBadge, levelOf } from "@/lib/vitals";
import type { CareLogDay, Dose, Incident, ScheduleDay, ScheduleItem } from "@/lib/types";

type Tab = "schedule" | "journal" | "incidents";
type Section3 = "note" | "health" | "services" | null;
type Picked = ImagePicker.ImagePickerAsset;
const MAX_PHOTOS = 5;
const statusTone = { Done: "green", Skipped: "gray", Overdue: "red", Pending: "orange" } as const;
const VITAL_FIELDS = [
  ["bp", "Huyết áp (mmHg)", "120/80"], ["heartRate", "Nhịp tim (lần/phút)", "75"], ["bloodGlucose", "Đường huyết (mmol/L)", "6.0"],
  ["temperature", "Nhiệt độ (°C)", "36.5"], ["spO2", "SpO₂ (%)", "97"],
] as const;
/** Khoảng bình thường (cùng ngưỡng BE CareLogService.Check; ngoài khoảng sẽ tạo cảnh báo) */
const NORMAL_HINT: Record<string, string> = {
  bp: "90–139 / 60–89", heartRate: "50–109", bloodGlucose: "3,9–11,0", temperature: "35,5–37,4", spO2: "từ 95",
};

/** 3 tab; Chỉ số và Dịch vụ nằm trong Ghi nhận, Chốt ngày là nút ở đầu trang */
const TABS = [
  { value: "schedule", label: "Việc hôm nay", icon: "calendar-clock-outline", fg: "#2563eb", bg: "#dbeafe" },
  { value: "journal", label: "Ghi nhận", icon: "notebook-edit-outline", fg: "#d97706", bg: "#fef3c7" },
  { value: "incidents", label: "Sự cố", icon: "alert-outline", fg: "#dc2626", bg: "#fee2e2" },
] as const;

/** Staff: care log 1 cụ hôm nay. key = id để đổi cụ thì form được làm mới, tránh ghi nhầm cụ */
export default function StaffElderlyScreen() {
  const { id, name, vitals } = useLocalSearchParams<{ id: string; name?: string; vitals?: string }>();
  return <StaffElderly key={`${id}-${vitals ?? ""}`} id={id} name={name} vitalsActivity={vitals} />;
}

function StaffElderly({ id, name, vitalsActivity }: { id: string; name?: string; vitalsActivity?: string }) {
  const elderlyId = Number(id);
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("schedule");
  const [section, setSection] = useState<Section3>(null);
  const [showClose, setShowClose] = useState(false);
  const [day, setDay] = useState<CareLogDay | null>(null);
  const [schedule, setSchedule] = useState<ScheduleDay | null>(null);
  const [doses, setDoses] = useState<Dose[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [overview, setOverview] = useState<StaffOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sheet, setSheet] = useState<null | { kind: "skip"; item: ScheduleItem } | { kind: "medical" } | { kind: "close" } | { kind: "resolve"; incident: Incident } | { kind: "dose"; dose: Dose; status: "Refused" | "Missed" }>(null);
  const [week, setWeek] = useState<ScheduleWeek | null>(null);
  const [video, setVideo] = useState<Picked | null>(null);

  // Form nhật ký
  const [link, setLink] = useState<ScheduleItem | null>(null);
  const [careType, setCareType] = useState("NOTE");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [internal, setInternal] = useState(false);
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<{ id: number; description: string; notes: string; internal: boolean; reason: string; removeIds: number[] } | null>(null);
  // Form chỉ số
  const [vitals, setVitals] = useState<Record<string, string>>({});
  const [vitalNotes, setVitalNotes] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      const [d, sc, ds, inc] = await Promise.all([staffApi.day(elderlyId), staffApi.schedule(elderlyId), staffApi.doses(), staffApi.incidents()]);
      setDay(d); setSchedule(sc);
      setDoses(ds.filter((x) => x.elderlyId === elderlyId));
      setIncidents(inc.filter((x) => x.elderlyId === elderlyId));
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được care log."); }
    finally { setLoading(false); }
  }, [elderlyId]);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["health", "incidents", "attendance"], load);
  useEffect(() => { staffMoreApi.overview().then(setOverview).catch(() => undefined); }, []);
  useEffect(() => { staffExtraApi.week(elderlyId).then(setWeek).catch(() => setWeek(null)); }, [elderlyId, day?.entries.length]);

  const run = async (fn: () => Promise<string>) => {
    setSaving(true); setError(""); setNotice("");
    try { setNotice(await fn()); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Có lỗi xảy ra."); }
    finally { setSaving(false); }
  };

  const closed = !!day?.isClosed;
  const readOnly = day?.canWrite === false;
  const locked = closed || readOnly; // không ghi được care log; liều thuốc vẫn theo quyền riêng
  const vitalsToday = (day?.entries ?? []).filter((e) => e.careType === "VITALS").reverse();
  const journal = (day?.entries ?? []).filter((e) => e.careType !== "ADDON").reverse();

  // ── Ghi từ lịch ──
  const startRecording = (item: ScheduleItem) => {
    setLink(item); setNotice(""); setError("");
    if (item.careType === "VITALS") { setSection("health"); setTab("journal"); return; }
    setCareType(MANUAL_TYPES.includes(item.careType) ? item.careType : "NOTE");
    setDescription(`${item.activityName}: `);
    setSection("note"); setTab("journal");
  };

  // Đến từ "Ghi nhanh" (hoạt động đo chỉ số): mở thẳng form đo, gắn sẵn hoạt động
  const openedVitals = useRef(false);
  useEffect(() => {
    const item = vitalsActivity ? schedule?.items.find((i) => i.packageActivityId === Number(vitalsActivity)) : undefined;
    if (item && !openedVitals.current) { openedVitals.current = true; startRecording(item); }
  }, [schedule, vitalsActivity]);

  // ── Ảnh ──
  const addPhotos = async (camera: boolean) => {
    setError("");
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setError("Chưa cho phép dùng camera. Bật quyền camera cho Expo Go trong Cài đặt."); return; }
    }
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - photos.length });
    if (!result.canceled) setPhotos((cur) => [...cur, ...result.assets].slice(0, MAX_PHOTOS));
  };

  // ── Video (1 video/mục, ≤ 60 giây, ≤ 50MB, giống web) ──
  const addVideo = async (camera: boolean) => {
    setError("");
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setError("Chưa cho phép dùng camera. Bật quyền camera cho Expo Go trong Cài đặt."); return; }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["videos"], videoMaxDuration: 60, quality: 0.7 };
    const result = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (result.canceled) return;
    const v = result.assets[0];
    if (v.duration && v.duration > 61_000) { setError("Video tối đa 60 giây."); return; }
    if (v.fileSize && v.fileSize > 50 * 1024 * 1024) { setError("Video tối đa 50MB."); return; }
    setVideo({ ...v, mimeType: v.mimeType || "video/mp4" });
  };

  const submitEntry = () => run(async () => {
    if (!description.trim()) throw new Error("Nhập nội dung ghi nhận.");
    if (link && description.trim() === `${link.activityName}:`) throw new Error("Ghi thêm nội dung sau tên hoạt động.");
    const entry = await staffApi.addEntry(elderlyId, {
      careType, description: description.trim(), notes: notes.trim() || undefined, isInternal: internal,
      packageActivityId: link && link.careType !== "VITALS" ? link.packageActivityId : undefined,
    });
    let msg = link ? `Đã ghi "${link.activityName}"` : "Đã lưu ghi nhận";
    if (photos.length) {
      try { const up = await staffApi.uploadPhotos(entry.careLogId, photos); msg += ` kèm ${up.length} ảnh`; }
      catch (err) { msg += ` nhưng tải ảnh lỗi (${err instanceof Error ? err.message : "lỗi"})`; }
    }
    if (video) {
      try { await staffExtraApi.uploadVideo(entry.careLogId, video); msg += " kèm video"; }
      catch (err) { msg += ` nhưng tải video lỗi (${err instanceof Error ? err.message : "lỗi"})`; }
    }
    const wasLinked = !!link;
    setDescription(""); setNotes(""); setInternal(false); setPhotos([]); setVideo(null); setLink(null);
    if (wasLinked) setTab("schedule");
    return msg + ".";
  });

  const saveEdit = () => run(async () => {
    if (!editing?.description.trim()) throw new Error("Nội dung không được để trống.");
    if (!editing.reason.trim()) throw new Error("Vui lòng nhập lý do chỉnh sửa.");
    const reason = editing.reason.trim();
    await staffApi.updateEntry(editing.id, { description: editing.description.trim(), notes: editing.notes.trim() || undefined, isInternal: editing.internal, reason });
    for (const photoId of editing.removeIds) await staffExtraApi.deleteMedia(photoId, reason);
    setEditing(null);
    return "Đã cập nhật mục nhật ký.";
  });

  const submitVitals = () => run(async () => {
    const body: Record<string, number | string | undefined> = {};
    const bp = vitals.bp?.trim();
    if (bp) {
      const m = bp.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
      if (!m) throw new Error("Huyết áp nhập dạng tâm thu/tâm trương, VD 120/80.");
      body.systolicBp = Number(m[1]); body.diastolicBp = Number(m[2]);
    }
    VITAL_FIELDS.forEach(([k]) => { if (k === "bp") return; const v = vitals[k]?.replace(",", ".").trim(); if (v) body[k] = Number(v); });
    if (Object.keys(body).length === 0) throw new Error("Nhập ít nhất một chỉ số.");
    if (vitalNotes.trim()) body.notes = vitalNotes.trim();
    if (link?.careType === "VITALS") body.packageActivityId = link.packageActivityId;
    const result = await staffApi.recordVitals(elderlyId, body);
    setVitals({}); setVitalNotes(""); setLink(null);
    return result.warnings.length ? `Đã lưu chỉ số. Cảnh báo: ${result.warnings.join("; ")}` : "Đã lưu chỉ số.";
  });

  const openPhoto = (url: string) => { void Linking.openURL(url); };

  // ── Số liệu cho header + tab Chốt ngày ──
  const member = overview?.members.find((m) => m.elderlyId === elderlyId);
  const elderName = name ?? day?.elderlyName ?? "";
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
  const nextItem = schedule?.items.find((i) => (i.status === "Pending" || i.status === "Overdue") && toMin(i.startTime) <= nowMin);
  const outOfRange = vitalsToday.filter((e) => { const l = entryLevel(e.data); return l === "high" || l === "low"; }).length;
  const given = doses.filter((d) => d.status === "Given").length;
  const openInc = incidents.filter((i) => i.status !== "Resolved").length;
  const vitalLine = (d: Record<string, unknown> | null) => [
    d?.systolicBp != null && d?.diastolicBp != null ? `${d.systolicBp}/${d.diastolicBp}` : null,
    d?.heartRate != null ? `${d.heartRate} bpm` : null,
    d?.temperature != null ? `${d.temperature}°C` : null,
    d?.spO2 != null ? `SpO₂ ${d.spO2}%` : null,
    d?.bloodGlucose != null ? `ĐH ${d.bloodGlucose}` : null,
  ].filter(Boolean).join(" · ") || "Đã đo";
  // Ô nhập vượt ngưỡng thì tô đỏ (giống Figma)
  const fieldLevel = (k: string) => {
    const v = vitals[k]?.replace(",", ".").trim();
    if (!v) return null;
    return k === "bp" ? bpLevel(v) : levelOf(k, v);
  };
  const badInputs = VITAL_FIELDS.filter(([k]) => { const l = fieldLevel(k); return l === "high" || l === "low"; }).map(([, l]) => l.replace(/ \(.*\)$/, ""));

  return (
    <>
      <View style={{ flex: 1 }}>
        <GreenHeader safe={false} title={`Cụ ${elderName} ›`} onPressTitle={() => router.push({ pathname: "/elder/[id]", params: { id } })}
          sub={[member?.allergies ? `Dị ứng: ${member.allergies}` : null, schedule?.chronicConditions.map((c) => conditionLabels[c] ?? c).join(", "), schedule?.packageId ? `Đã làm ${schedule.doneCount}/${schedule.requiredCount}` : null, closed ? "Đã chốt" : null].filter(Boolean).join(" · ") || "Xem hồ sơ"}
          right={readOnly ? undefined : (
            <Pressable accessibilityRole="button" accessibilityLabel="Chốt ngày" onPress={() => { setError(""); setNotice(""); setShowClose(true); }}
              style={[s.row, { gap: 5, borderWidth: 1, borderColor: "#fff", borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 }]}>
              <Ionicons name={closed ? "lock-closed" : "lock-open-outline"} size={14} color="#fff" />
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>{closed ? "Đã chốt" : "Chốt ngày"}</Text>
            </Pressable>
          )} />
      <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 }}>
        <ElderStrip currentId={elderlyId} />
        <View style={{ flexDirection: "row", gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 4 }}>
          {TABS.map((t) => {
            const on = tab === t.value;
            const count = t.value === "incidents" && openInc ? ` (${openInc})` : "";
            return (
              <Pressable key={t.value} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => setTab(t.value)}
                style={{ flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: 10, backgroundColor: on ? colors.primaryDark : "transparent" }}>
                <View style={{ width: 30, height: 30, borderRadius: 9, marginBottom: 2, alignItems: "center", justifyContent: "center", backgroundColor: t.bg }}>
                  <MaterialCommunityIcons name={t.icon} size={19} color={t.fg} />
                </View>
                <Text style={{ fontSize: 11.5, fontWeight: "600", color: on ? "#fff" : colors.muted }} numberOfLines={1}>{t.label}{count}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        {!!notice && <Notice text={notice} tone={notice.includes("Cảnh báo") || notice.includes("lỗi") ? "warn" : "ok"} />}
        {closed && tab !== "incidents" && <Notice tone="info" icon="lock-closed-outline" text="Care log hôm nay đã chốt, không ghi thêm được." />}
        {readOnly && tab !== "incidents" && <Notice tone="info" icon="eye-outline" text="Cụ không thuộc nhóm bạn phụ trách hôm nay — chỉ xem." />}
        {loading ? <Loading /> : (
          <>
            {tab === "schedule" && (!schedule?.packageId ? <Empty text="Cụ chưa có gói dịch vụ còn hiệu lực nên chưa có lịch." /> : schedule.items.length === 0 ? <Empty text="Hôm nay không có hoạt động theo lịch." /> : (
              <>
                <Text style={[s.muted, { marginBottom: 10 }]}>Gói {schedule.packageName} · đã làm {schedule.doneCount}/{schedule.requiredCount}{schedule.skippedCount ? ` · bỏ qua ${schedule.skippedCount}` : ""}</Text>
                {schedule.items.map((item) => {
                  const due = !locked && (item.status === "Pending" || item.status === "Overdue");
                  const now = due && item === nextItem;
                  const late = item.status === "Overdue";
                  const sub = item.status === "Done" ? `Đã ghi${item.staffName ? ` · ${item.staffName}` : ""}`
                    : item.status === "Skipped" ? `Bỏ qua${item.note ? `: ${item.note}` : ""}`
                    : late ? "Quá giờ" : toMin(item.startTime) <= nowMin ? "Đến giờ" : "Chưa đến giờ";
                  return (
                    <Card key={item.packageActivityId} style={{ padding: 12, ...(now ? { borderColor: "#5eead4", shadowColor: colors.primary, shadowOpacity: 0.25, shadowRadius: 4 } : late && due ? { borderColor: "#fecdd3" } : {}),
                      ...(due ? {} : { opacity: 0.65 }) }}>
                      <View style={[s.row, { gap: 12 }]}>
                        <Text style={{ width: 44, fontWeight: "700", color: colors.primaryDark }}>{item.startTime}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{item.activityName}{!item.isRequired ? " (tùy chọn)" : ""}</Text>
                          <Text style={[s.muted, late && due ? { color: colors.danger } : null]} numberOfLines={2}>{sub}</Text>
                        </View>
                        {due ? (
                          <View style={[s.row, { gap: 6 }]}>
                            <Button small title="Bỏ qua" variant="outline" onPress={() => setSheet({ kind: "skip", item })} style={{ paddingHorizontal: 10 }} />
                            <Button small title="Ghi" onPress={() => startRecording(item)} style={{ paddingHorizontal: 14 }} />
                          </View>
                        ) : <Badge text={item.status === "Done" ? "Xong" : item.status === "Skipped" ? "Bỏ qua" : "Chờ"} tone={statusTone[item.status]} />}
                      </View>
                    </Card>
                  );
                })}
                {!!week && week.items.length > 0 && (
                  <>
                    <Section title="Tuần này" right={<Text style={s.muted}>{dmLabel(`${week.weekStart.slice(0, 10)}T00:00:00`)} – {dmLabel(`${week.weekEnd.slice(0, 10)}T00:00:00`)}</Text>} />
                    <Card style={{ paddingVertical: 4 }}>
                      <KeyValue label="Phút hoạt động" value={`${week.activityMinutesDone}/${week.activityMinutesPlanned} phút`} />
                      {week.items.map((w, i) => (
                        <KeyValue key={w.activityName} last={i === week.items.length - 1} label={w.activityName}
                          value={`${w.doneSessions}/${w.plannedSessions} buổi${w.skippedSessions ? ` · bỏ ${w.skippedSessions}` : ""}`} />
                      ))}
                    </Card>
                  </>
                )}
              </>
            ))}

            {tab === "journal" && (
              <>
                {!locked && <Accordion icon="create-outline" title="Ghi chú & ảnh" sub={`${journal.length} ghi nhận hôm nay`} open={section === "note"} onPress={() => setSection(section === "note" ? null : "note")} />}
                {section === "note" && (
                  <>
                {!locked && (
                  <Card style={{ padding: 12, marginBottom: 8 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>Thêm ghi nhận</Text>
                    {link && link.careType !== "VITALS" && (
                      <View style={[s.notice, { backgroundColor: colors.primarySoft, marginTop: 10, marginBottom: 0 }]}>
                        <Text style={{ color: colors.primaryDark, flex: 1 }}>Đang ghi cho: {link.startTime} {link.activityName}</Text>
                        <Pressable onPress={() => setLink(null)}><Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Bỏ gắn</Text></Pressable>
                      </View>
                    )}
                    <Text style={[s.label, { marginTop: 12 }]}>Loại</Text>
                    <Chips value={careType} onChange={setCareType} options={MANUAL_TYPES.map((t) => ({ value: t, label: careTypeLabels[t] }))} />
                    <Field label="Nội dung" value={description} onChangeText={setDescription} multiline placeholder="VD: ăn hết 80% khẩu phần, tinh thần vui vẻ" />
                    <Field label="Ghi chú thêm (không bắt buộc)" value={notes} onChangeText={setNotes} multiline />
                    <View style={[s.row, { marginBottom: 8, gap: 8 }]}>
                      <Button title="Chụp ảnh" icon="camera-outline" variant="soft" onPress={() => void addPhotos(true)} disabled={photos.length >= MAX_PHOTOS} style={{ flex: 1 }} />
                      <Button title="Chọn ảnh" icon="image-outline" variant="outline" onPress={() => void addPhotos(false)} disabled={photos.length >= MAX_PHOTOS} style={{ flex: 1 }} />
                    </View>
                    {photos.length > 0 && (
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                        {photos.map((p, i) => (
                          <View key={p.uri + i}>
                            <Image source={{ uri: p.uri }} style={{ width: 72, height: 72, borderRadius: 10 }} />
                            <Pressable onPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))} style={{ position: "absolute", top: -6, right: -6, backgroundColor: colors.danger, borderRadius: 999, width: 22, height: 22, alignItems: "center", justifyContent: "center" }}>
                              <Text style={{ color: "#fff", fontWeight: "700" }}>×</Text>
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    )}
                    {video ? (
                      <View style={[s.row, { gap: 10, marginBottom: 12, backgroundColor: "#f1f5f9", borderRadius: 12, padding: 10 }]}>
                        <Ionicons name="videocam" size={22} color={colors.primaryDark} />
                        <Text style={{ flex: 1, color: colors.text, fontSize: 13 }} numberOfLines={1}>Video{video.duration ? ` ${Math.round(video.duration / 1000)} giây` : ""}{video.fileSize ? ` · ${(video.fileSize / 1048576).toFixed(1)}MB` : ""}</Text>
                        <Pressable onPress={() => setVideo(null)} hitSlop={8}><Ionicons name="close-circle" size={22} color={colors.danger} /></Pressable>
                      </View>
                    ) : (
                      <View style={[s.row, { marginBottom: 8, gap: 8 }]}>
                        <Button small title="Quay video" icon="videocam-outline" variant="soft" onPress={() => void addVideo(true)} style={{ flex: 1 }} />
                        <Button small title="Chọn video" icon="film-outline" variant="outline" onPress={() => void addVideo(false)} style={{ flex: 1 }} />
                      </View>
                    )}
                    <View style={[s.row, { justifyContent: "space-between", backgroundColor: "#f8fafc", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }]}>
                      <Text style={{ color: colors.text, fontWeight: "600", fontSize: 13, flex: 1 }}>Ghi chú nội bộ (gia đình không xem)</Text>
                      <Switch value={internal} onValueChange={setInternal} trackColor={{ true: colors.primary, false: "#cbd5e1" }} thumbColor="#fff" />
                    </View>
                    <Button title="Lưu ghi nhận" onPress={() => void submitEntry()} loading={saving} disabled={!description.trim()} style={{ marginTop: 8 }} />
                  </Card>
                )}
                  </>
                )}
                <Accordion icon="heart-outline" title="Chỉ số sức khỏe" sub={vitalsToday.length ? `Đã đo ${vitalsToday.length} lần${outOfRange ? ` · ${outOfRange} vượt ngưỡng` : ""}` : "Chưa đo hôm nay"} open={section === "health"} onPress={() => setSection(section === "health" ? null : "health")} />
                {section === "health" && (
                  <>
                {!locked && (
                  <Card style={{ padding: 12, marginBottom: 8 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>Đo chỉ số</Text>
                    <Text style={[s.muted, { marginTop: 2, marginBottom: 8 }]}>Vượt ngưỡng sẽ tự tạo cảnh báo và báo cho gia đình.</Text>
                    {link?.careType === "VITALS" && <Notice text={`Đang ghi cho hoạt động: ${link.startTime} ${link.activityName}`} />}
                    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
                      {VITAL_FIELDS.map(([k, label, ph]) => {
                        const l = fieldLevel(k);
                        const bad = l === "high" || l === "low";
                        return (
                          <View key={k} style={{ width: "48%", marginBottom: 6 }}>
                            <Text style={[s.label, { fontSize: 12, marginBottom: 1 }]}>{label}</Text>
                            <Text style={{ fontSize: 11.5, color: colors.ok, marginBottom: 5 }}>Bình thường: {NORMAL_HINT[k]}</Text>
                            <TextInput value={vitals[k] ?? ""} onChangeText={(v) => setVitals((cur) => ({ ...cur, [k]: v }))} keyboardType={k === "bp" ? "numbers-and-punctuation" : "decimal-pad"} placeholder={ph} placeholderTextColor={colors.faint}
                              style={[s.input, { marginBottom: 0 }, bad ? { borderColor: "#fb7185", backgroundColor: "#fff1f2", color: colors.danger, fontWeight: "700" } : null]} />
                          </View>
                        );
                      })}
                    </View>
                    <Field label="Ghi chú" value={vitalNotes} onChangeText={setVitalNotes} />
                    {badInputs.length > 0 && <Notice tone="error" text={`${badInputs.join(", ")} vượt ngưỡng – sẽ gửi cảnh báo cho gia đình và quản lý.`} />}
                    <Button title="Lưu chỉ số" onPress={() => void submitVitals()} loading={saving} />
                  </Card>
                )}
                <Section title="Đã đo hôm nay" />
                {vitalsToday.length === 0 ? <Empty text="Chưa đo lần nào." /> : vitalsToday.map((e) => {
                  const l = entryLevel(e.data);
                  const [txt, tone] = l ? levelBadge(l) : ["Đã đo", "gray" as const];
                  return (
                    <Card key={e.careLogId} style={{ padding: 12, marginBottom: 8 }}>
                      <View style={[s.row, { gap: 12 }]}>
                        <IconTile icon="heart-outline" tone={l === "high" ? "red" : l === "low" ? "orange" : "teal"} size={36} iconSize={18} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{vitalLine(e.data)}</Text>
                          <Text style={s.muted}>{timeLabel(e.recordedAt)} · {e.staffName}</Text>
                        </View>
                        <Badge text={txt} tone={tone} />
                      </View>
                    </Card>
                  );
                })}
                  </>
                )}
                <Accordion icon="receipt-outline" title="Dịch vụ thêm" sub="Đánh dấu đã dùng, thu tiền" open={section === "services"} onPress={() => setSection(section === "services" ? null : "services")} />
                {section === "services" && <ServicesTab elderlyId={elderlyId} closed={locked} onChanged={() => void load()} />}
                <Section title="Lịch sử trong ngày" />
                {journal.length === 0 ? <Empty text="Chưa có ghi nhận." /> : journal.map((entry) =>
                  editing?.id === entry.careLogId ? (
                    <Card key={entry.careLogId} style={{ padding: 12, marginBottom: 8 }}>
                      <Field label="Nội dung" value={editing.description} onChangeText={(v) => setEditing({ ...editing, description: v })} multiline />
                      <Field label="Ghi chú thêm" value={editing.notes} onChangeText={(v) => setEditing({ ...editing, notes: v })} multiline />
                      <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
                        <Text style={{ color: colors.text }}>Ghi chú nội bộ</Text>
                        <Switch value={editing.internal} onValueChange={(v) => setEditing({ ...editing, internal: v })} trackColor={{ true: colors.primary, false: "#cbd5e1" }} thumbColor="#fff" />
                      </View>
                      {(entry.photos?.length ?? 0) > 0 && (
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                          {entry.photos.filter((p) => !editing.removeIds.includes(p.photoId)).map((p) => (
                            <View key={p.photoId}>
                              {p.mediaType === "Video"
                                ? <View style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: "#0f172a", alignItems: "center", justifyContent: "center" }}><Ionicons name="play-circle" size={30} color="#fff" /></View>
                                : <Image source={{ uri: p.url }} style={{ width: 72, height: 72, borderRadius: 10 }} />}
                              <Pressable accessibilityLabel="Xoá" onPress={() => setEditing({ ...editing, removeIds: [...editing.removeIds, p.photoId] })} style={{ position: "absolute", top: -6, right: -6, backgroundColor: colors.danger, borderRadius: 999, width: 22, height: 22, alignItems: "center", justifyContent: "center" }}>
                                <Ionicons name="close" size={14} color="#fff" />
                              </Pressable>
                            </View>
                          ))}
                          {editing.removeIds.length > 0 && <Text style={{ color: colors.danger, fontSize: 12, alignSelf: "center" }}>Sẽ xoá {editing.removeIds.length} tệp khi lưu</Text>}
                        </View>
                      )}
                      <Field label="Lý do chỉnh sửa (bắt buộc)" value={editing.reason} onChangeText={(v) => setEditing({ ...editing, reason: v })} placeholder="VD: ghi nhầm khẩu phần" />
                      <View style={[s.row, { gap: 8 }]}>
                        <Button title="Hủy" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
                        <Button title="Lưu sửa" onPress={() => void saveEdit()} loading={saving} style={{ flex: 2 }} />
                      </View>
                    </Card>
                  ) : (
                    <EntryCard key={entry.careLogId} entry={entry} onOpenPhoto={openPhoto}
                      action={!locked && entry.staffId === user?.userId && EDITABLE_TYPES.includes(entry.careType)
                        ? <Pressable onPress={() => setEditing({ id: entry.careLogId, description: entry.description, notes: entry.notes ?? "", internal: entry.isInternal, reason: "", removeIds: [] })} hitSlop={6}><Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>Sửa</Text></Pressable>
                        : undefined} />
                  ))}
              </>
            )}

            {tab === "incidents" && (
              <IncidentsTab incidents={incidents} name={elderName} closed={closed}
                onReport={async (type, text) => { await staffApi.createIncident(elderlyId, type, text); setError(""); setNotice("Đã gửi báo cáo sự cố."); await load(); }}
                onAccept={(inc) => void run(async () => { await staffApi.updateIncident(inc.incidentId, "InProgress"); return "Đã nhận xử lý sự cố."; })}
                onResolve={(incident) => setSheet({ kind: "resolve", incident })}
                onSaved={async (message) => { setError(""); setNotice(message); await load(); }} />
            )}

          </>
        )}
      </ScrollView>
      {showClose && (
        <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
          <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: "94%", paddingTop: 14 }}>
            <View style={[s.row, { justifyContent: "space-between", paddingHorizontal: 14, marginBottom: 8 }]}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: colors.text }}>Chốt ngày</Text>
              <Pressable accessibilityRole="button" onPress={() => setShowClose(false)} hitSlop={8}><Text style={{ color: colors.muted, fontWeight: "700" }}>Đóng</Text></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }}>
              {!!error && <Notice text={error} tone="error" />}
              {!!notice && <Notice text={notice} />}
                <Card style={{ padding: 12, marginBottom: 8 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 4 }}>Tóm tắt ngày {String(new Date().getDate()).padStart(2, "0")}/{String(new Date().getMonth() + 1).padStart(2, "0")}</Text>
                  <KeyValue label="Hoạt động theo lịch" value={schedule?.packageId ? `${schedule.doneCount}/${schedule.requiredCount}` : "—"} />
                  <KeyValue label="Ghi nhận" value={String(day?.entries.length ?? 0)} />
                  <KeyValue label="Lần đo chỉ số" value={`${vitalsToday.length}${outOfRange ? ` (${outOfRange} vượt ngưỡng)` : ""}`} />
                  <KeyValue label="Liều thuốc" value={doses.length ? `${given}/${doses.length} đã uống` : "Không có"} />
                  <KeyValue label="Sự cố" value={incidents.length ? `${incidents.length}${openInc ? ` (${openInc} đang mở)` : ""}` : "Không"} last />
                </Card>
                <Card style={{ padding: 12, marginBottom: 8 }}>
                  <View style={[s.row, { gap: 12 }]}>
                    <Ionicons name={day?.isMedicalDone ? "shield-checkmark" : "shield-outline"} size={26} color={day?.isMedicalDone ? colors.ok : colors.faint} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>Y tế: {day?.isMedicalDone ? "đã xác nhận" : "chưa xác nhận"}</Text>
                      <Text style={s.muted}>{day?.isMedicalDone ? "Đã đo chỉ số và xử lý liều thuốc" : "Đo chỉ số và xử lý hết liều thuốc tới giờ"}</Text>
                    </View>
                    <Badge text={day?.isMedicalDone ? "Xong" : "Chưa"} tone={day?.isMedicalDone ? "green" : "gray"} />
                  </View>
                </Card>

                {doses.length > 0 && (
                  <>
                    <Section title="Thuốc hôm nay" />
                    {doses.map((d) => (
                      <Card key={d.medicationRecordId} style={{ padding: 12, marginBottom: 8 }}>
                        <View style={[s.row, { gap: 10 }]}>
                          <IconTile icon="medkit-outline" size={34} iconSize={17} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{timeLabel(d.scheduledAt)} · {d.medicationName}</Text>
                            <Text style={s.muted}>{d.dosage}{d.instructions ? ` · ${d.instructions}` : ""}</Text>
                          </View>
                          {d.status === "Pending" && !closed
                            ? <Button small title="Cho uống" variant={new Date(d.scheduledAt).getTime() < Date.now() ? "danger" : "primary"} onPress={() => void run(async () => { await staffApi.updateDose(d.medicationRecordId, "Given"); return `Đã ghi: ${d.medicationName} đã uống.`; })} />
                            : <Badge text={d.statusLabel || d.status} tone={d.status === "Given" ? "green" : d.status === "Pending" ? "orange" : "red"} />}
                        </View>
                        {d.status === "Pending" && !closed && (
                          <View style={[s.row, { marginTop: 8, gap: 16, paddingLeft: 44 }]}>
                            <Pressable onPress={() => setSheet({ kind: "dose", dose: d, status: "Refused" })} hitSlop={6}><Text style={{ color: colors.muted, fontWeight: "600", fontSize: 12.5 }}>Cụ từ chối</Text></Pressable>
                            <Pressable onPress={() => setSheet({ kind: "dose", dose: d, status: "Missed" })} hitSlop={6}><Text style={{ color: colors.muted, fontWeight: "600", fontSize: 12.5 }}>Thiếu thuốc</Text></Pressable>
                          </View>
                        )}
                      </Card>
                    ))}
                  </>
                )}

                {readOnly ? null : closed ? <Notice tone="info" icon="lock-closed-outline" text={`Care log hôm nay đã chốt${day?.closedBy ? ` bởi ${day.closedBy}` : ""}. Gia đình đã nhận nhật ký ngày.`} /> : (
                  <>
                    <View style={{ height: 8 }} />
                    <Notice tone="warn" text="Sau khi chốt, care log hôm nay không ghi thêm được. Gia đình sẽ nhận nhật ký ngày." />
                    {!day?.isMedicalDone && <Button title="Xác nhận y tế xong" icon="checkmark" variant="outline" onPress={() => setSheet({ kind: "medical" })} style={{ marginBottom: 10 }} />}
                    <Button title="Chốt care log" icon="lock-closed-outline" disabled={!day?.isMedicalDone} onPress={() => setSheet({ kind: "close" })} style={{ paddingVertical: 14 }} />
                  </>
                )}
            </ScrollView>
          </View>
        </View>
      )}
      </View>

      <Sheet
        visible={!!sheet}
        title={sheet?.kind === "skip" ? "Bỏ qua hoạt động" : sheet?.kind === "medical" ? "Xác nhận y tế xong?" : sheet?.kind === "close" ? "Chốt care log hôm nay?" : sheet?.kind === "resolve" ? "Đóng sự cố" : sheet?.kind === "dose" ? (sheet.status === "Refused" ? "Cụ từ chối uống" : "Thiếu thuốc") : ""}
        message={sheet?.kind === "skip" ? `${sheet.item.startTime} · ${sheet.item.activityName}` : sheet?.kind === "medical" ? "Xác nhận đã đo chỉ số và xử lý hết liều thuốc tới giờ." : sheet?.kind === "close" ? "Sau khi chốt sẽ không ghi thêm được trong ngày." : sheet?.kind === "dose" ? `${sheet.dose.medicationName} · ${sheet.dose.dosage}` : undefined}
        inputLabel={sheet?.kind === "skip" ? "Lý do (gia đình xem được)" : sheet?.kind === "resolve" ? "Kết quả xử lý" : sheet?.kind === "dose" ? "Lý do" : undefined}
        confirmText={sheet?.kind === "close" ? "Chốt care log" : sheet?.kind === "skip" ? "Bỏ qua" : "Xác nhận"}
        danger={sheet?.kind === "close"}
        onCancel={() => setSheet(null)}
        onConfirm={async (text) => {
          const current = sheet;
          if (!current) return;
          if (current.kind === "skip") await staffApi.addEntry(elderlyId, { careType: "SKIP", description: text, isInternal: false, packageActivityId: current.item.packageActivityId });
          if (current.kind === "medical") await staffApi.markMedicalDone(elderlyId);
          if (current.kind === "close") await staffApi.closeDay(elderlyId);
          if (current.kind === "resolve") await staffApi.updateIncident(current.incident.incidentId, "Resolved", text);
          if (current.kind === "dose") await staffApi.updateDose(current.dose.medicationRecordId, current.status, text);
          setSheet(null);
          setNotice(current.kind === "skip" ? `Đã bỏ qua "${current.item.activityName}".` : current.kind === "medical" ? "Đã xác nhận phần y tế." : current.kind === "close" ? "Đã chốt care log hôm nay." : current.kind === "resolve" ? "Đã đóng sự cố." : "Đã cập nhật liều thuốc.");
          await load();
        }}
      />
    </>
  );
}

/** Mục bấm mở trong tab Ghi nhận */
function Accordion({ icon, title, sub, open, onPress }: { icon: React.ComponentProps<typeof IconTile>["icon"]; title: string; sub: string; open: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={onPress}>
      <Card style={{ padding: 12, marginBottom: 8 }}>
        <View style={[s.row, { gap: 12 }]}>
          <IconTile icon={icon} size={36} iconSize={18} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14 }}>{title}</Text>
            <Text style={s.muted}>{sub}</Text>
          </View>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.faint} />
        </View>
      </Card>
    </Pressable>
  );
}
