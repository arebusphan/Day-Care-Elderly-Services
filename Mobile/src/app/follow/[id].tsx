import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Linking, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, Badge, Card, Chips, colors, Empty, IconTile, Loading, Notice, s, Section, Segments, TimelineItem, type Tone } from "@/components/ui";
import { timeLabel } from "@/lib/api";
import { careTypeLabels, incidentStatusLabels, incidentTypeLabels, severityLabels } from "@/lib/labels";
import { familyApi } from "@/lib/services";
import { familyMoreApi } from "@/lib/services2";
import type { CareLogDay, CareLogEntry, HealthHistory, Incident, ScheduleDay, ScheduleStatus } from "@/lib/types";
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
const dm = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
const todayLabel = () => { const d = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }); return d.charAt(0).toUpperCase() + d.slice(1); };
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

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

  const notes: CareLogEntry[] = useMemo(() => timeline.flatMap((d) => d.entries).filter((e) => e.careType !== "VITALS")
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), [timeline]);
  const vitals = useMemo(() => [...(health?.vitals ?? [])].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), [health]);
  const points = vitals.filter((e) => num(e.data?.[metric]) !== null);
  const values = points.map((e) => num(e.data?.[metric])!);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const outCount = points.filter((e) => levelOf(metric, e.data?.[metric]) !== "ok").length;
  const chart = [...points].reverse().slice(-14);
  const [lo, hi] = VITAL_RANGES[metric];
  const max = Math.max(hi * 1.15, ...values), min = Math.min(lo * 0.6, ...values);
  const meta = METRICS.find((x) => x.key === metric)!;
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
            <Text style={s.muted}>{tab === "vitals" ? "30 ngày gần nhất" : todayLabel()}</Text>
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
                        <TimelineItem key={it.packageActivityId} last={i === schedule.items.length - 1}
                          time={it.startTime.slice(0, 5)} title={it.activityName}
                          sub={it.note && it.status !== "Pending" ? `${it.status === "Skipped" ? "Lý do bỏ qua: " : ""}${it.note}` : undefined}
                          state={it.status === "Done" ? "done" : i === firstTodo ? "now" : "todo"}
                          badge={<Badge text={label} tone={tone} />} />
                      );
                    })}
                </Card>
                <Section title="Ghi nhận của nhân viên" right={<Text style={{ fontSize: 13, fontWeight: "600", color: colors.primaryDark }}>7 ngày</Text>} />
                {notes.length === 0 ? <Empty text="Chưa có ghi nhận trong 7 ngày." /> : notes.map((e) => (
                  <Card key={e.careLogId}>
                    <View style={[s.row, { gap: 10 }]}>
                      <Avatar name={e.staffName || "Nhân viên"} size={32} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: colors.text }}>{e.staffName || "Nhân viên"} · {new Date(e.recordedAt).toDateString() === new Date().toDateString() ? timeLabel(e.recordedAt) : `${dm(e.recordedAt)} ${timeLabel(e.recordedAt)}`}</Text>
                        <Text style={s.muted}>{careTypeLabels[e.careType] ?? e.careType}</Text>
                      </View>
                    </View>
                    <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 21, color: colors.text }}>{e.description}</Text>
                    {e.photos?.length > 0 && (
                      <View style={[s.row, { marginTop: 8, flexWrap: "wrap" }]}>
                        {e.photos.map((p) => (
                          <Pressable key={p.photoId} onPress={() => openPhoto(p.url)}>
                            <Image source={{ uri: p.url }} style={{ width: 90, height: 70, borderRadius: 10, backgroundColor: "#ccfbf1" }} />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </Card>
                ))}
              </>
            )}

            {tab === "vitals" && (
              <>
                <Chips value={metric} onChange={setMetric} options={METRICS.map((x) => ({ value: x.key, label: x.chip }))} />
                <Card>
                  <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                    <View>
                      <Text style={s.muted}>{meta.label}</Text>
                      <Text style={{ fontSize: 24, fontWeight: "700", color: colors.text }}>{avg === null ? "—" : metric === "temperature" || metric === "bloodGlucose" ? avg.toFixed(1) : Math.round(avg)} <Text style={[s.muted, { fontSize: 12.5 }]}>TB 30 ngày</Text></Text>
                    </View>
                    {values.length > 0 && <Badge text={outCount ? `${outCount} lần vượt ngưỡng` : "Ổn định"} tone={outCount ? "red" : "green"} />}
                  </View>
                  {chart.length === 0 ? <Text style={[s.muted, { marginTop: 12 }]}>Chưa có lần đo nào.</Text> : (
                    <>
                      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 7, height: 110, marginTop: 8, paddingTop: 6 }}>
                        {chart.map((e) => {
                          const v = num(e.data?.[metric])!;
                          const bad = levelOf(metric, v) !== "ok";
                          return <View key={e.careLogId} style={{ flex: 1, height: `${Math.max(8, ((v - min) / (max - min)) * 100)}%`, backgroundColor: bad ? "#fb7185" : "#99f6e4", borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />;
                        })}
                      </View>
                      <View style={[s.row, { justifyContent: "space-between", marginTop: 4 }]}>
                        <Text style={s.muted}>{dm(chart[0].recordedAt)}</Text>
                        {chart.length > 2 && <Text style={s.muted}>{dm(chart[Math.floor(chart.length / 2)].recordedAt)}</Text>}
                        <Text style={s.muted}>{dm(chart[chart.length - 1].recordedAt)}</Text>
                      </View>
                    </>
                  )}
                </Card>
                <Section title="Các lần đo" />
                {points.length === 0 ? <Empty text="Chưa có lần đo." /> : (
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

            {tab === "meds" && (!health?.doses.length ? <Empty text="Chưa có liều thuốc trong 30 ngày." /> : (
              <Card style={{ paddingVertical: 4 }}>
                {[...health.doses].sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)).map((d, i, arr) => (
                  <View key={d.medicationRecordId} style={[s.row, { gap: 12, paddingVertical: 12, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }]}>
                    <IconTile icon="medkit-outline" tone="teal" size={36} iconSize={18} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "700", color: colors.text }}>{d.medicationName} · {d.dosage}</Text>
                      <Text style={s.muted}>{dm(d.scheduledAt)} {timeLabel(d.scheduledAt)}{d.notes ? ` · ${d.notes}` : ""}</Text>
                    </View>
                    <Badge text={d.statusLabel || d.status} tone={d.status === "Given" ? "green" : d.status === "Pending" ? "orange" : "red"} />
                  </View>
                ))}
              </Card>
            ))}

            {tab === "incidents" && (incidents.length === 0 ? <Empty text="Không có sự cố trong 30 ngày." /> : incidents.map((inc) => (
              <Card key={inc.incidentId} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <IconTile icon="warning-outline" tone={inc.status === "Resolved" ? "green" : "red"} size={40} iconSize={20} />
                <View style={{ flex: 1 }}>
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <Text style={{ fontWeight: "700", color: colors.text, flex: 1, fontSize: 14.5 }}>{incidentTypeLabels[inc.incidentType] ?? inc.incidentType}</Text>
                    <Badge text={incidentStatusLabels[inc.status] ?? inc.status} tone={inc.status === "Resolved" ? "green" : "orange"} />
                  </View>
                  <Text style={[s.muted, { marginTop: 2 }]}>Mức {(severityLabels[inc.severity] ?? inc.severity).toLowerCase()} · {dm(inc.occurredAt)} {timeLabel(inc.occurredAt)}</Text>
                  <Text style={{ marginTop: 6, color: colors.text, fontSize: 13.5, lineHeight: 20 }}>{inc.description}</Text>
                  {!!inc.resolutionNotes && <Text style={{ marginTop: 4, color: "#334155", fontSize: 13.5 }}>Đã xử lý: {inc.resolutionNotes}</Text>}
                </View>
              </Card>
            )))}
          </>
        )}
      </ScrollView>
    </>
  );
}
