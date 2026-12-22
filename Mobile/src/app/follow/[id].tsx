import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Linking, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { InfoSheet } from "@/components/Sheet";
import { Avatar, Badge, Card, Chips, colors, Empty, IconTile, Loading, Notice, s, Section, Segments, TimelineItem, type Tone } from "@/components/ui";
import { dmLabel, timeLabel } from "@/lib/api";
import { careTypeLabels, incidentStatusLabels, incidentTypeLabels, severityLabels } from "@/lib/labels";
import { familyApi } from "@/lib/services";
import { familyMoreApi } from "@/lib/services2";
import type { CareLogDay, CareLogEntry, Dose, HealthHistory, Incident, IncidentSupply, ScheduleDay, ScheduleStatus } from "@/lib/types";
import type { MemberStatus } from "@/lib/types2";
import { levelBadge, levelOf, VITAL_RANGES } from "@/lib/vitals";

type Tab = "today" | "vitals" | "meds" | "incidents";
type Metric = "systolicBp" | "bloodGlucose" | "heartRate" | "temperature" | "spO2";
const METRICS: { key: Metric; chip: string; label: string; unit: string }[] = [
  { key: "systolicBp", chip: "Huyết áp", label: "Huyết áp tâm thu", unit: "mmHg" },
  { key: "bloodGlucose", chip: "Đường huyết", label: "Đường huyết", unit: "mmol/L" },
  { key: "heartRate", chip: "Nhịp tim", label: "Nhịp tim", unit: "lần/phút" },
  { key: "temperature", chip: "Nhiệt độ", label: "Nhiệt độ", unit: "°C" },
  { key: "spO2", chip: "SpO₂", label: "SpO₂", unit: "%" },
];
const statusBadge: Record<MemberStatus, [string, Tone]> = { Present: ["Có mặt", "green"], Left: ["Đã về", "teal"], NotArrived: ["Chưa đến", "gray"], Absent: ["Vắng", "orange"] };
const itemBadge: Record<ScheduleStatus, [string, Tone]> = { Done: ["Xong", "green"], Skipped: ["Bỏ qua", "gray"], Overdue: ["Chưa ghi nhận", "orange"], Pending: ["Sắp tới", "gray"] };
const dm = (iso: string) => dmLabel(iso);
const todayLabel = () => { const d = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }); return d.charAt(0).toUpperCase() + d.slice(1); };
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

const vitalsText = (d: Record<string, unknown> | null) => {
  if (!d) return "";
  const parts = [
    d.systolicBp != null ? `Huyết áp ${d.systolicBp}${d.diastolicBp != null ? `/${d.diastolicBp}` : ""} mmHg` : "",
    d.bloodGlucose != null ? `Đường huyết ${d.bloodGlucose} mmol/L` : "",
    d.heartRate != null ? `Nhịp tim ${d.heartRate}` : "",
    d.temperature != null ? `Nhiệt độ ${d.temperature}°C` : "",
    d.spO2 != null ? `SpO₂ ${d.spO2}%` : "",
  ];
  return parts.filter(Boolean).join(" · ");
};

/** 1 dòng chi tiết: tiêu đề nhỏ + nội dung */
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ backgroundColor: colors.bg, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, marginTop: 6 }}>
      <Text style={[s.muted, { fontSize: 12 }]}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

/** Ô số liệu trong tab Chỉ số (thay cho biểu đồ) */
function StatBox({ label, value, sub, badge }: { label: string; value: string; sub?: string; badge?: [string, Tone] }) {
  return (
    <View style={{ flexBasis: "47%", flexGrow: 1, backgroundColor: colors.bg, borderRadius: 12, padding: 10 }}>
      <Text style={s.muted}>{label}</Text>
      <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text, marginTop: 2 }}>{value}</Text>
      <View style={[s.row, { gap: 6, marginTop: 2, flexWrap: "wrap" }]}>
        {!!sub && <Text style={[s.muted, { fontSize: 12 }]}>{sub}</Text>}
        {badge && <Badge text={badge[0]} tone={badge[1]} />}
      </View>
    </View>
  );
}

/** 1 ghi nhận của nhân viên: người ghi, giờ, nội dung, ảnh */
function NoteCard({ e, onPhoto, flat }: { e: CareLogEntry; onPhoto: (url: string) => void; flat?: boolean }) {
  const when = new Date(e.recordedAt).toDateString() === new Date().toDateString() ? timeLabel(e.recordedAt) : `${dm(e.recordedAt)} ${timeLabel(e.recordedAt)}`;
  const body = [e.careType === "VITALS" ? vitalsText(e.data) : "", e.description].filter(Boolean).join("\n");
  const content = (
    <>
      <View style={[s.row, { gap: 10 }]}>
        <Avatar name={e.staffName || "Nhân viên"} size={flat ? 28 : 32} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: colors.text }}>{e.staffName || "Nhân viên"} · {when}</Text>
          <Text style={s.muted}>{careTypeLabels[e.careType] ?? e.careType}</Text>
        </View>
      </View>
      {!!body && <Text style={{ marginTop: 6, fontSize: 14, lineHeight: 21, color: colors.text }}>{body}</Text>}
      {e.photos?.length > 0 && (
        <View style={[s.row, { marginTop: 8, flexWrap: "wrap" }]}>
          {e.photos.map((p) => (
            <Pressable key={p.photoId} onPress={() => onPhoto(p.url)}>
              <Image source={{ uri: p.url }} style={{ width: 90, height: 70, borderRadius: 10, backgroundColor: "#dcebe3" }} />
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
  return flat ? <View style={{ paddingVertical: 6 }}>{content}</View> : <Card>{content}</Card>;
}

/** Gia đình › Theo dõi 1 cụ (bản Figma): đầu màn có avatar + 4 tab Hôm nay / Chỉ số / Thuốc / Sự cố */
export default function Follow() {
  const { id, name, tab: initialTab } = useLocalSearchParams<{ id: string; name?: string; tab?: string }>();
  const elderlyId = Number(id);
  const [tab, setTab] = useState<Tab>(initialTab === "vitals" || initialTab === "health" ? "vitals" : initialTab === "incidents" ? "incidents" : initialTab === "meds" ? "meds" : "today");
  const [metric, setMetric] = useState<Metric>("systolicBp");
  const [schedule, setSchedule] = useState<ScheduleDay | null>(null);
  const [timeline, setTimeline] = useState<CareLogDay[]>([]);
  const [health, setHealth] = useState<HealthHistory | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [status, setStatus] = useState<MemberStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [sc, tl, h, inc, o] = await Promise.all([
        familyApi.schedule(elderlyId).catch(() => null),
        familyApi.timeline(elderlyId, 7),
        familyApi.health(elderlyId, 30),
        familyApi.incidents(30),
        familyMoreApi.overview().catch(() => null),
      ]);
      setSchedule(sc); setTimeline(tl); setHealth(h);
      setIncidents(inc.filter((x) => x.elderlyId === elderlyId));
      setStatus(o?.members.find((m) => m.elderlyId === elderlyId)?.status ?? null);
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); }
    finally { setLoading(false); }
  }, [elderlyId]);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["health", "incidents", "attendance"], load);

  const allEntries: CareLogEntry[] = useMemo(() => timeline.flatMap((d) => d.entries)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), [timeline]);
  const [openAct, setOpenAct] = useState<number | null>(null);
  const [openMed, setOpenMed] = useState<string | null>(null);
  const [openInc, setOpenInc] = useState<number | null>(null);
  const [supplies, setSupplies] = useState<IncidentSupply[]>([]);
  useEffect(() => {
    setSupplies([]);
    if (openInc === null) return;
    let live = true; // đổi sự cố giữa chừng thì bỏ kết quả cũ
    familyApi.incidentSupplies(openInc).then((r) => { if (live) setSupplies(r ?? []); }).catch(() => undefined);
    return () => { live = false; };
  }, [openInc]);
  /** Gom liều thuốc theo từng loại thuốc, mới nhất trước */
  const medGroups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; dosage: string; instructions: string | null; doses: Dose[] }>();
    for (const d of [...(health?.doses ?? [])].sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))) {
      const key = `${d.medicationName}|${d.dosage}`;
      if (!map.has(key)) map.set(key, { key, name: d.medicationName, dosage: d.dosage, instructions: d.instructions, doses: [] });
      map.get(key)!.doses.push(d);
    }
    return [...map.values()];
  }, [health]);
  const actItem = schedule?.items.find((x) => x.packageActivityId === openAct);
  const medItem = medGroups.find((g) => g.key === openMed);
  const incItem = incidents.find((x) => x.incidentId === openInc);
  const [showOther, setShowOther] = useState(false);
  const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
  /** Ghi nhận hôm nay của 1 hoạt động theo gói */
  const entriesOf = (it: { packageActivityId: number; careLogId: number | null }) =>
    allEntries.filter((e) => isToday(e.recordedAt) && (e.packageActivityId === it.packageActivityId || (it.careLogId != null && e.careLogId === it.careLogId)));
  const shownIds = new Set((schedule?.items ?? []).flatMap((it) => entriesOf(it).map((e) => e.careLogId)));
  const otherNotes = allEntries.filter((e) => e.careType !== "VITALS" && !shownIds.has(e.careLogId));
  const vitals = useMemo(() => [...(health?.vitals ?? [])].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), [health]);
  const points = vitals.filter((e) => num(e.data?.[metric]) !== null && new Date(e.recordedAt).toDateString() === new Date().toDateString());
  const values = points.map((e) => num(e.data?.[metric])!);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const outCount = points.filter((e) => levelOf(metric, e.data?.[metric]) !== "ok").length;
  const [lo, hi] = VITAL_RANGES[metric];
  const meta = METRICS.find((x) => x.key === metric)!;
  const latest = points[0];
  const latestLevel = latest ? levelOf(metric, latest.data?.[metric]) ?? "ok" : "ok";
  const highest = points.reduce<CareLogEntry | undefined>((b, e) => !b || num(e.data?.[metric])! > num(b.data?.[metric])! ? e : b, undefined)!;
  const lowest = points.reduce<CareLogEntry | undefined>((b, e) => !b || num(e.data?.[metric])! < num(b.data?.[metric])! ? e : b, undefined)!;
  const fmtVal = (e: CareLogEntry) => metric === "systolicBp" && e.data?.diastolicBp != null ? `${e.data.systolicBp}/${e.data.diastolicBp}` : String(e.data?.[metric]);
  const firstTodo = schedule?.items.findIndex((x) => x.status === "Pending" || x.status === "Overdue") ?? -1;
  const openPhoto = (url: string) => { void Linking.openURL(url); };

  return (
    <>
      <Stack.Screen options={{ title: "Theo dõi" }} />
      {/* Phần đầu trắng dính dưới thanh tiêu đề: avatar + trạng thái + 4 tab */}
      <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingBottom: 12 }}>
        <View style={[s.row, { gap: 10, marginBottom: 12 }]}>
          <Avatar name={name ?? "?"} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }} numberOfLines={1}>Cụ {name}</Text>
            <Text style={s.muted}>{todayLabel()}</Text>
          </View>
          {status && <Badge text={statusBadge[status][0]} tone={statusBadge[status][1]} />}
        </View>
        <Segments value={tab} onChange={setTab} items={[
          { value: "today", label: "Hôm nay" }, { value: "vitals", label: "Chỉ số" }, { value: "meds", label: "Thuốc" }, { value: "incidents", label: `Sự cố${incidents.length ? ` ${incidents.length}` : ""}` },
        ]} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        {loading ? <Loading /> : (
          <>
            {tab === "today" && (
              <>
                <Section title="Lịch hoạt động theo gói" right={schedule?.requiredCount ? <Text style={s.muted}>{schedule.doneCount}/{schedule.requiredCount} xong</Text> : undefined} />
                <Card>
                  {!schedule?.items.length ? <Text style={s.muted}>{schedule?.packageId ? "Hôm nay không có hoạt động theo lịch." : "Chưa có gói còn hiệu lực nên chưa có lịch."}</Text>
                    : schedule.items.map((it, i) => {
                      const [label, tone] = i === firstTodo && it.status === "Pending" ? ["Đang diễn ra", "teal" as Tone] : itemBadge[it.status];
                      return (
                        <Pressable key={it.packageActivityId} onPress={() => setOpenAct(it.packageActivityId)}>
                          <TimelineItem last={i === schedule.items.length - 1}
                            time={it.startTime.slice(0, 5)} title={it.activityName}
                            sub={it.note && it.status !== "Pending" ? `${it.status === "Skipped" ? "Lý do bỏ qua: " : ""}${it.note}` : undefined}
                            state={it.status === "Done" ? "done" : i === firstTodo ? "now" : "todo"}
                            badge={<View style={[s.row, { gap: 4 }]}><Badge text={label} tone={tone} /><Ionicons name="chevron-forward" size={16} color={colors.muted} /></View>} />
                        </Pressable>
                      );
                    })}
                </Card>
                <Pressable onPress={() => setShowOther(true)}>
                  <Card style={[s.row, { justifyContent: "space-between" }]}>
                    <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>Ghi nhận khác · 7 ngày ({otherNotes.length})</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                  </Card>
                </Pressable>
              </>
            )}

            {tab === "vitals" && (
              <>
                <Chips value={metric} onChange={setMetric} options={METRICS.map((x) => ({ value: x.key, label: x.chip }))} />
                <Card>
                  <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                    <View>
                      <Text style={s.muted}>{meta.label}</Text>
                      <Text style={{ fontSize: 24, fontWeight: "700", color: colors.text }}>{avg === null ? "—" : metric === "temperature" || metric === "bloodGlucose" ? avg.toFixed(1) : Math.round(avg)} <Text style={[s.muted, { fontSize: 12.5 }]}>TB hôm nay</Text></Text>
                    </View>
                    {values.length > 0 && <Badge text={outCount ? `${outCount} lần vượt ngưỡng` : "Ổn định"} tone={outCount ? "red" : "green"} />}
                  </View>
                  {points.length === 0 ? <Text style={[s.muted, { marginTop: 12 }]}>Chưa đo hôm nay.</Text> : (
                    <>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                        <StatBox label="Mới nhất" value={`${fmtVal(latest)} ${meta.unit}`} sub={timeLabel(latest.recordedAt)}
                          badge={latestLevel === "ok" ? ["Bình thường", "green"] : levelBadge(latestLevel)} />
                        <StatBox label="Cao nhất" value={`${fmtVal(highest)}`} sub={dm(highest.recordedAt)} />
                        <StatBox label="Thấp nhất" value={`${fmtVal(lowest)}`} sub={dm(lowest.recordedAt)} />
                        <StatBox label="Số lần đo" value={String(points.length)} sub="hôm nay" />
                      </View>
                      <Text style={[s.muted, { marginTop: 10 }]}>Bình thường: {lo}–{hi} {meta.unit}</Text>
                    </>
                  )}
                </Card>
                <Section title="Các lần đo" />
                {points.length === 0 ? <Empty text="Chưa đo hôm nay." /> : (
                  <Card style={{ paddingVertical: 4 }}>
                    {points.slice(0, 20).map((e, i, arr) => {
                      const lvl = levelOf(metric, e.data?.[metric]) ?? "ok";
                      const [bt, tone] = lvl === "ok" ? ["Bình thường", "green" as Tone] : levelBadge(lvl);
                      const value = metric === "systolicBp" && e.data?.diastolicBp != null ? `${e.data.systolicBp}/${e.data.diastolicBp}` : String(e.data?.[metric]);
                      return (
                        <View key={e.careLogId} style={[s.row, { gap: 12, paddingVertical: 12, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }]}>
                          <IconTile icon="heart-outline" tone={lvl === "ok" ? "teal" : "red"} size={36} iconSize={18} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontWeight: "700", color: colors.text }}>{value} {meta.unit}</Text>
                            <Text style={s.muted}>{dm(e.recordedAt)} {timeLabel(e.recordedAt)} · đo bởi {e.staffName || "nhân viên"}</Text>
                          </View>
                          <Badge text={bt} tone={tone} />
                        </View>
                      );
                    })}
                  </Card>
                )}
              </>
            )}

            {tab === "meds" && (medGroups.length === 0 ? <Empty text="Chưa có liều thuốc trong 30 ngày." /> : medGroups.map((g) => {
              const given = g.doses.filter((d) => d.status === "Given").length;
              const missed = g.doses.filter((d) => d.status !== "Given" && d.status !== "Pending").length;
              const done = g.doses.filter((d) => d.status !== "Pending");
              const lastGiven = g.doses.find((d) => d.status === "Given");
              return (
                <Pressable key={g.key} onPress={() => setOpenMed(g.key)}>
                  <Card>
                    <View style={[s.row, { gap: 12 }]}>
                      <IconTile icon="medkit-outline" tone="teal" size={40} iconSize={20} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>{g.name} · {g.dosage}</Text>
                        <Text style={s.muted}>30 ngày: {given}/{done.length} lần đã uống{lastGiven ? ` · gần nhất ${dm(lastGiven.scheduledAt)} ${timeLabel(lastGiven.scheduledAt)}` : ""}</Text>
                      </View>
                      {missed > 0 && <Badge text={`${missed} lần không uống`} tone="red" />}
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </View>
                  </Card>
                </Pressable>
              );
            }))}

            {tab === "incidents" && (incidents.length === 0 ? <Empty text="Không có sự cố trong 30 ngày." /> : incidents.map((inc) => {
              const resolved = inc.status === "Resolved";
              const severity = severityLabels[inc.severity] ?? inc.severity;
              return (
                <Pressable key={inc.incidentId} onPress={() => setOpenInc(inc.incidentId)}>
                  <Card>
                    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                      <IconTile icon="warning-outline" tone={resolved ? "green" : "red"} size={40} iconSize={20} />
                      <View style={{ flex: 1 }}>
                        <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start", gap: 6 }]}>
                          <Text style={{ fontWeight: "700", color: colors.text, flex: 1, fontSize: 14.5 }}>{incidentTypeLabels[inc.incidentType] ?? inc.incidentType}</Text>
                          <Badge text={incidentStatusLabels[inc.status] ?? inc.status} tone={resolved ? "green" : "orange"} />
                        </View>
                        <Text style={[s.muted, { marginTop: 2 }]}>Mức {severity.toLowerCase()} · {dm(inc.occurredAt)} {timeLabel(inc.occurredAt)}</Text>
                        <Text style={{ marginTop: 4, color: "#334155", fontSize: 13.5 }} numberOfLines={1}>{inc.description}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} style={{ marginTop: 2 }} />
                    </View>
                  </Card>
                </Pressable>
              );
            }))}
          </>
        )}
      </ScrollView>

      {/* Màn hình nhỏ xem chi tiết */}
      <InfoSheet visible={!!actItem} title={actItem?.activityName ?? ""} subtitle={actItem ? `${actItem.startTime.slice(0, 5)} · ${itemBadge[actItem.status][0]}` : undefined} onClose={() => setOpenAct(null)}>
        {!!actItem?.purpose && <DetailRow label="Mục đích" value={actItem.purpose} />}
        <Text style={[s.muted, { marginTop: 10, fontWeight: "700" }]}>Ghi nhận của nhân viên hôm nay</Text>
        {actItem && (entriesOf(actItem).length === 0 ? <Text style={[s.muted, { marginTop: 6 }]}>Chưa có ghi nhận cho hoạt động này.</Text>
          : entriesOf(actItem).map((e) => <NoteCard key={e.careLogId} e={e} onPhoto={openPhoto} flat />))}
      </InfoSheet>

      <InfoSheet visible={showOther} title="Ghi nhận khác" subtitle="7 ngày gần nhất" onClose={() => setShowOther(false)}>
        {otherNotes.length === 0 ? <Text style={s.muted}>Không có ghi nhận khác trong 7 ngày.</Text>
          : otherNotes.map((e, i) => <View key={e.careLogId} style={{ borderTopWidth: i ? 1 : 0, borderColor: "#f1f5f9" }}><NoteCard e={e} onPhoto={openPhoto} flat /></View>)}
      </InfoSheet>

      <InfoSheet visible={!!medItem} title={medItem ? `${medItem.name} · ${medItem.dosage}` : ""} subtitle="30 ngày gần nhất" onClose={() => setOpenMed(null)}>
        {medItem && (
          <>
            <DetailRow label="Hướng dẫn dùng" value={medItem.instructions || "Theo chỉ định của bác sĩ"} />
            <Text style={[s.muted, { marginTop: 10, marginBottom: 2, fontWeight: "700" }]}>Lịch sử uống thuốc</Text>
            {medItem.doses.map((d, i, arr) => (
              <View key={d.medicationRecordId} style={[s.row, { gap: 8, paddingVertical: 8, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 13.5 }}>{dm(d.scheduledAt)} lúc {timeLabel(d.scheduledAt)}</Text>
                  {!!d.notes && <Text style={s.muted}>Ghi chú: {d.notes}</Text>}
                </View>
                <Badge text={d.statusLabel || d.status} tone={d.status === "Given" ? "green" : d.status === "Pending" ? "orange" : "red"} />
              </View>
            ))}
          </>
        )}
      </InfoSheet>

      <InfoSheet visible={!!incItem} title={incItem ? incidentTypeLabels[incItem.incidentType] ?? incItem.incidentType : ""}
        subtitle={incItem ? incidentStatusLabels[incItem.status] ?? incItem.status : undefined} onClose={() => setOpenInc(null)}>
        {incItem && (
          <>
            <DetailRow label="Thời gian" value={`${timeLabel(incItem.occurredAt)} ngày ${new Date(incItem.occurredAt).toLocaleDateString("vi-VN")}`} />
            <DetailRow label="Mức độ" value={severityLabels[incItem.severity] ?? incItem.severity} />
            <DetailRow label="Người báo cáo" value={incItem.reportedByName || "Nhân viên trung tâm"} />
            <DetailRow label="Mô tả sự việc" value={incItem.description} />
            {!!incItem.medicalDecisionLabel && <DetailRow label="Hướng xử lý" value={[incItem.medicalDecisionLabel, incItem.decisionNotes].filter(Boolean).join(" · ")} />}
            {!!incItem.hospitalName && (
              <View style={{ marginTop: 10, backgroundColor: "#eef2ff", borderColor: "#c7d2fe", borderWidth: 1, borderRadius: 12, padding: 12 }}>
                <View style={[s.row, { gap: 6 }]}><Ionicons name="medical-outline" size={16} color="#3730a3" /><Text style={{ fontWeight: "700", color: "#3730a3" }}>Chuyển viện</Text></View>
                <Text style={{ color: colors.text, marginTop: 4 }}>{incItem.hospitalName}{incItem.hospitalTransferAt ? ` · ${timeLabel(incItem.hospitalTransferAt)} ngày ${dmLabel(incItem.hospitalTransferAt)}` : ""}</Text>
                {!!incItem.hospitalEscort && <Text style={s.muted}>Người đi cùng: {incItem.hospitalEscort}</Text>}
              </View>
            )}
            {!!incItem.photoUrls?.length && (
              <View style={{ marginTop: 10 }}>
                <Text style={[s.muted, { fontWeight: "700" }]}>Ảnh hiện trường</Text>
                <View style={[s.row, { flexWrap: "wrap", gap: 8, marginTop: 6 }]}>
                  {incItem.photoUrls.map((url) => (
                    <Pressable key={url} accessibilityLabel="Xem ảnh" onPress={() => openPhoto(url)}>
                      <Image source={{ uri: url }} style={{ width: 76, height: 76, borderRadius: 10, backgroundColor: "#e2e8f0" }} />
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {supplies.length > 0 && (
              <View style={{ marginTop: 10, marginBottom: 4 }}>
                <Text style={[s.muted, { fontWeight: "700" }]}>Vật tư đã dùng</Text>
                {supplies.map((x) => (
                  <View key={x.supplyTransactionId} style={[s.row, { justifyContent: "space-between", marginTop: 4 }]}>
                    <Text style={{ color: colors.text, flex: 1 }}>{x.supplyName}</Text>
                    <Text style={s.muted}>{x.quantity} {x.unit}</Text>
                  </View>
                ))}
              </View>
            )}
            <DetailRow label="Kết quả xử lý" value={incItem.resolutionNotes ? incItem.resolutionNotes.replace(/^\[[^\]]*\]:\s*/, "") : incItem.status === "Resolved" ? "Đã xử lý xong." : "Trung tâm đang xử lý, sẽ cập nhật cho gia đình."} />
          </>
        )}
      </InfoSheet>
    </>
  );
}
