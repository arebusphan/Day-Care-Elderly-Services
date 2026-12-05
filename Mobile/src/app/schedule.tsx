import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Badge, Button, Card, Chips, colors, Empty, Field, IconTile, Loading, Notice, s, Section, Segments } from "@/components/ui";
import { Sheet } from "@/components/Sheet";
import { staffMoreApi } from "@/lib/services2";
import { availabilityLabels, requestStatusLabels, requestTypeLabels, type MyScheduleDay, type StaffRequest, type StaffRequestType } from "@/lib/types2";

const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });
const wd = (d: string) => { const n = new Date(`${d}T00:00:00`).getDay(); return n === 0 ? "CN" : `T${n + 1}`; };
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const statusTone = (st: StaffRequest["status"]) => st === "Approved" ? "green" : st === "Rejected" ? "red" : "orange";

/** Staff › Lịch & đơn nghỉ (bản Figma): dải tuần có nhóm mỗi ngày, tạo đơn nghỉ phép / đổi ca, đơn của tôi */
export default function MySchedule() {
  const [days, setDays] = useState<MyScheduleDay[] | null>(null);
  const [week, setWeek] = useState(0);
  const [picked, setPicked] = useState<string>("");
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [colleagues, setColleagues] = useState<{ userId: number; fullName: string }[]>([]);
  const [type, setType] = useState<StaffRequestType>("Leave");
  const [date, setDate] = useState("");
  const [swapWith, setSwapWith] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelId, setCancelId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [d, r, c] = await Promise.all([staffMoreApi.mySchedule(14), staffMoreApi.myRequests(), staffMoreApi.colleagues().catch(() => [])]);
      setDays(d); setRequests(r); setColleagues(c);
      setPicked((cur) => cur || d[0]?.date || "");
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được lịch."); setDays([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!date) { setError("Chọn ngày."); return; }
    if (type === "ShiftChange" && !swapWith) { setError("Chọn đồng nghiệp đổi ca."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      await staffMoreApi.createRequest({ requestType: type, requestDate: date, swapWithStaffId: type === "ShiftChange" ? Number(swapWith) : null, reason: reason.trim() || undefined });
      setNotice("Đã gửi đơn, chờ quản lý duyệt."); setDate(""); setSwapWith(""); setReason(""); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Không gửi được đơn."); }
    finally { setSaving(false); }
  };

  const all = days ?? [];
  const weeks = Math.max(1, Math.ceil(all.length / 7));
  const shown = all.slice(week * 7, week * 7 + 7);
  const sel = all.find((d) => d.date === picked);
  const workDays = all.filter((d) => !d.isSunday);
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        {!!notice && <Notice text={notice} />}
        {days === null ? <Loading /> : (
          <>
            <Card>
              <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
                <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>{shown.length ? `Tuần ${ddmm(shown[0].date)} – ${ddmm(shown[shown.length - 1].date)}` : "Lịch làm việc"}</Text>
                <View style={[s.row, { gap: 12 }]}>
                  <Pressable onPress={() => setWeek(week - 1)} disabled={week === 0} hitSlop={8}><Ionicons name="chevron-back" size={18} color={week === 0 ? "#cbd5e1" : colors.muted} /></Pressable>
                  <Pressable onPress={() => setWeek(week + 1)} disabled={week >= weeks - 1} hitSlop={8}><Ionicons name="chevron-forward" size={18} color={week >= weeks - 1 ? "#cbd5e1" : colors.muted} /></Pressable>
                </View>
              </View>
              {shown.length === 0 ? <Empty text="Chưa có lịch." /> : (
                <View style={[s.row, { justifyContent: "space-between" }]}>
                  {shown.map((d) => {
                    const on = d.date === picked;
                    const off = d.isSunday || d.availability === "Closed";
                    return (
                      <Pressable key={d.date} onPress={() => setPicked(d.date)} style={{ width: 44, paddingVertical: 8, borderRadius: 14, alignItems: "center", backgroundColor: on ? colors.primary : "transparent", opacity: off && !on ? 0.4 : 1 }}>
                        <Text style={{ fontSize: 12, fontWeight: "600", color: on ? "#d1fae5" : colors.muted }}>{wd(d.date)}</Text>
                        <Text style={{ fontSize: 17, fontWeight: "700", color: on ? "#fff" : colors.text, marginTop: 2 }}>{Number(d.date.slice(8, 10))}</Text>
                        <Text style={{ fontSize: 10.5, color: on ? "#ccfbf1" : d.availability === "Working" ? colors.primaryDark : colors.warn, marginTop: 2 }} numberOfLines={1}>
                          {d.isSunday ? "" : d.availability !== "Working" ? "Nghỉ" : d.group ? d.group.groupName.replace(/^Nhóm\s*/i, "N.") : "—"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {!!sel && (
                <View style={{ marginTop: 12, backgroundColor: "#f8fafc", borderRadius: 12, padding: 10 }}>
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5, flex: 1 }}>{dayLabel(sel.date)} · {sel.group ? sel.group.groupName : sel.isSunday ? "Chủ nhật" : "Chưa phân nhóm"}</Text>
                    <Badge text={availabilityLabels[sel.availability]} tone={sel.availability === "Working" ? "green" : sel.availability === "Closed" ? "gray" : "orange"} />
                  </View>
                  {!!sel.group && <Text style={[s.muted, { marginTop: 4 }]}>{sel.group.members} cụ · {sel.group.planStatus === "Published" ? "đã công bố" : "nháp"}</Text>}
                  {!!sel.note && <Text style={s.muted}>{sel.note}</Text>}
                  {sel.requests.map((r) => {
                    const [t, st] = r.split(":") as [StaffRequestType, StaffRequest["status"]];
                    return <Text key={r} style={{ color: colors.warn, fontSize: 12.5 }}>Đơn {requestTypeLabels[t]?.toLowerCase() ?? t} · {requestStatusLabels[st]?.toLowerCase() ?? st}</Text>;
                  })}
                </View>
              )}
            </Card>

            <Card>
              <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15, marginBottom: 12 }}>Tạo đơn</Text>
              <Segments value={type} onChange={setType} items={[{ value: "Leave", label: "Nghỉ phép" }, { value: "ShiftChange", label: "Đổi ca" }]} />
              <Text style={[s.label, { marginTop: 12 }]}>Ngày</Text>
              <Chips value={date} onChange={setDate} options={workDays.map((d) => ({ value: d.date, label: dayLabel(d.date) }))} />
              {type === "ShiftChange" && (
                <>
                  <Text style={s.label}>Đổi ca với</Text>
                  {colleagues.length === 0 ? <Text style={[s.muted, { marginBottom: 12 }]}>Không có đồng nghiệp.</Text> : <Chips value={swapWith} onChange={setSwapWith} options={colleagues.map((c) => ({ value: String(c.userId), label: c.fullName }))} />}
                </>
              )}
              <Field label="Lý do" value={reason} onChangeText={setReason} placeholder="VD: việc gia đình" />
              <Button title="Gửi đơn" icon="send" onPress={() => void submit()} loading={saving} />
            </Card>

            <Section title="Đơn của tôi" />
            {requests.length === 0 ? <Empty text="Chưa có đơn nào." /> : requests.map((r) => (
              <Card key={r.requestId} style={{ padding: 12 }}>
                <View style={[s.row, { gap: 12 }]}>
                  <IconTile icon={r.requestType === "Leave" ? "calendar-outline" : "swap-horizontal"} tone={statusTone(r.status)} size={38} iconSize={19} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{r.requestType === "Leave" ? "Nghỉ phép" : "Đổi ca"} · {ddmm(r.requestDate.slice(0, 10))}</Text>
                    <Text style={s.muted} numberOfLines={2}>{[r.swapWithStaffName ? `Với ${r.swapWithStaffName}` : null, r.reason].filter(Boolean).join(" · ") || "Không ghi lý do"}</Text>
                  </View>
                  <Badge text={requestStatusLabels[r.status]} tone={statusTone(r.status)} />
                </View>
                {!!r.reviewNote && <Text style={[s.muted, { marginTop: 6, paddingLeft: 50 }]}>Quản lý: {r.reviewNote}</Text>}
                {r.status === "Pending" && <Button small variant="outline" title="Hủy đơn" onPress={() => setCancelId(r.requestId)} style={{ marginTop: 8, marginLeft: 50, alignSelf: "flex-start" }} />}
              </Card>
            ))}
          </>
        )}
      </ScrollView>
      <Sheet visible={cancelId !== null} title="Hủy đơn này?" confirmText="Hủy đơn" danger onCancel={() => setCancelId(null)} onConfirm={async () => {
        if (cancelId === null) return;
        await staffMoreApi.cancelRequest(cancelId); setCancelId(null); setNotice("Đã hủy đơn."); await load();
      }} />
    </>
  );
}
