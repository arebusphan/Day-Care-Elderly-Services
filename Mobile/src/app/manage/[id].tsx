import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, Badge, Button, Card, colors, Empty, Field, IconTile, Loading, Notice, s, Section, Segments } from "@/components/ui";
import { Sheet } from "@/components/Sheet";
import { dmLabel, timeLabel } from "@/lib/api";
import { familyMoreApi } from "@/lib/services2";
import type { AbsenceReport, AttendanceRecord, PickupPersonFull } from "@/lib/types2";
import { ShuttleTab } from "@/components/ShuttleTab";

type Tab = "pickup" | "absence" | "history" | "shuttle";
type PickupForm = { id: number | null; fullName: string; relationship: string; phoneNumber: string; idCardLast4: string };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayLabel = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });
const attendanceLabels: Record<string, string> = { Present: "Có mặt", CheckedIn: "Có mặt", CheckedOut: "Đã về", Left: "Đã về", Absent: "Vắng" };

/** Gia đình › Người được đón, báo vắng, lịch sử điểm danh của 1 người thân */
export default function Manage() {
  const { id, name, tab: initialTab } = useLocalSearchParams<{ id: string; name?: string; tab?: Tab }>();
  const elderlyId = Number(id);
  const [tab, setTab] = useState<Tab>(initialTab ?? "pickup");
  const showMessage = useCallback((text: string, tone: "ok" | "error") => {
    if (tone === "ok") { setNotice(text); setError(""); } else { setError(text); setNotice(""); }
  }, []);
  const [pickups, setPickups] = useState<PickupPersonFull[] | null>(null);
  const [absences, setAbsences] = useState<AbsenceReport[]>([]);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [form, setForm] = useState<PickupForm | null>(null);
  const [absDate, setAbsDate] = useState("");
  const [absReason, setAbsReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [remove, setRemove] = useState<{ kind: "pickup" | "absence"; id: number; label: string } | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [p, a, h] = await Promise.all([
        familyMoreApi.pickupPersons(elderlyId), familyMoreApi.absences(), familyMoreApi.attendanceHistory(elderlyId).catch(() => [] as AttendanceRecord[]),
      ]);
      setPickups(p); setAbsences(a.filter((x) => x.elderlyId === elderlyId)); setHistory(h);
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); setPickups([]); }
  }, [elderlyId]);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["attendance"], load);
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);

  const savePickup = async () => {
    if (!form) return;
    if (!form.fullName.trim() || !/^0\d{9}$/.test(form.phoneNumber.trim()) || !/^\d{4}$/.test(form.idCardLast4.trim())) {
      setError("Nhập họ tên, SĐT 10 số (bắt đầu 0) và 4 số cuối CCCD."); return;
    }
    setSaving(true); setError(""); setNotice("");
    const body = { fullName: form.fullName.trim(), relationship: form.relationship.trim() || null, phoneNumber: form.phoneNumber.trim(), idCardLast4: form.idCardLast4.trim() };
    try {
      if (form.id === null) await familyMoreApi.addPickup(elderlyId, body); else await familyMoreApi.updatePickup(form.id, body);
      setNotice("Đã lưu người được đón."); setForm(null); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Không lưu được."); }
    finally { setSaving(false); }
  };

  const reportAbsence = async () => {
    if (!absDate) { setError("Chọn ngày vắng."); return; }
    setSaving(true); setError(""); setNotice("");
    try { await familyMoreApi.reportAbsence(elderlyId, absDate, absReason.trim() || undefined); setNotice("Đã báo vắng. Ngày vắng không được hoàn tiền."); setAbsDate(""); setAbsReason(""); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không báo vắng được."); }
    finally { setSaving(false); }
  };

  // Dải chọn ngày theo tuần (như Figma): 2 tuần tới, Chủ nhật và ngày đã qua / đã báo thì mờ
  const [week, setWeek] = useState(0);
  const monday = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + week * 7); return d; })();
  const weekDays = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d; });
  const todayIso = iso(new Date());
  const reported = new Set(absences.map((a) => a.absenceDate.slice(0, 10)));
  const fullDate = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  const recent = history.slice(0, 5);
  const histRow = (h: AttendanceRecord, i: number, arr: AttendanceRecord[]) => (
    <View key={h.attendanceId} style={[s.row, { gap: 12, paddingVertical: 12, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }]}>
      <Text style={{ width: 44, fontWeight: "700", color: colors.text }}>{dmLabel(`${h.attendanceDate.slice(0, 10)}T00:00:00`)}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12.5, color: colors.text }}>{h.checkInAt ? `Đến ${timeLabel(h.checkInAt)}` : "Không đến"}</Text>
        <Text style={s.muted}>Về {h.checkOutAt ? timeLabel(h.checkOutAt) : "—"}</Text>
      </View>
      <Badge text={attendanceLabels[h.status] ?? h.status} tone={h.status === "Absent" ? "orange" : h.checkOutAt ? "teal" : "green"} />
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: "Đón, vắng & điểm danh" }} />
      <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingBottom: 12 }}>
        {!!name && <Text style={[s.muted, { textAlign: "center", marginBottom: 8, marginTop: -4 }]}>Cụ {name}</Text>}
        <Segments value={tab} onChange={(t) => { setTab(t); setError(""); setNotice(""); }} items={[
          { value: "pickup", label: "Người đón" }, { value: "shuttle", label: "Đưa đón" }, { value: "absence", label: "Báo vắng" }, { value: "history", label: "Điểm danh" },
        ]} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        {!!notice && <Notice text={notice} />}
        {tab === "shuttle" ? <ShuttleTab elderlyId={elderlyId} onMessage={showMessage} /> : pickups === null ? <Loading /> : tab === "pickup" ? (
          <>
            <Notice tone="info" icon="shield-outline" text="Nhân viên chỉ giao cụ cho người trong danh sách, đối chiếu 4 số cuối CCCD." />
            {form && (
              <Card>
                <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15, marginBottom: 12 }}>{form.id === null ? "Thêm người được đón" : "Sửa người được đón"}</Text>
                <Field label="Họ tên" value={form.fullName} onChangeText={(v) => setForm({ ...form, fullName: v })} />
                <Field label="Quan hệ (vd con trai)" value={form.relationship} onChangeText={(v) => setForm({ ...form, relationship: v })} />
                <Field label="Số điện thoại" value={form.phoneNumber} onChangeText={(v) => setForm({ ...form, phoneNumber: v })} keyboardType="phone-pad" />
                <Field label="4 số cuối CCCD" value={form.idCardLast4} onChangeText={(v) => setForm({ ...form, idCardLast4: v })} keyboardType="number-pad" maxLength={4} />
                <View style={[s.row, { gap: 10 }]}>
                  <Button title="Hủy" variant="outline" onPress={() => setForm(null)} style={{ flex: 1 }} />
                  <Button title="Lưu" onPress={() => void savePickup()} loading={saving} style={{ flex: 2 }} />
                </View>
              </Card>
            )}
            {pickups.length === 0 && !form && <Empty text="Chưa có người được đón." />}
            {pickups.map((p) => (
              <Card key={p.pickupPersonId}>
                <View style={[s.row, { gap: 12, alignItems: "flex-start" }]}>
                  <Avatar name={p.fullName} size={46} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>{p.fullName}</Text>
                    <Text style={[s.muted, { marginTop: 4 }]}>{[p.relationship, p.phoneNumber].filter(Boolean).join(" · ")}</Text>
                    <View style={{ marginTop: 8 }}><Badge text={`CCCD •••• ${p.idCardLast4}`} /></View>
                  </View>
                </View>
                <View style={[s.row, { marginTop: 12, gap: 8 }]}>
                  <Button small variant="outline" icon="create-outline" title="Sửa" style={{ flex: 1 }} onPress={() => setForm({ id: p.pickupPersonId, fullName: p.fullName, relationship: p.relationship ?? "", phoneNumber: p.phoneNumber, idCardLast4: p.idCardLast4 })} />
                  <Button small variant="dangerOutline" icon="trash-outline" title="Xóa" style={{ flex: 1 }} onPress={() => setRemove({ kind: "pickup", id: p.pickupPersonId, label: p.fullName })} />
                </View>
              </Card>
            ))}
            {!form && <Button title="Thêm người được đón" icon="add" variant="soft" style={{ paddingVertical: 13 }} onPress={() => setForm({ id: null, fullName: "", relationship: "", phoneNumber: "", idCardLast4: "" })} />}
            {recent.length > 0 && (
              <>
                <View style={{ height: 16 }} />
                <Section title="Điểm danh gần đây" />
                <Card style={{ paddingVertical: 4 }}>{recent.map(histRow)}</Card>
              </>
            )}
          </>
        ) : tab === "absence" ? (
          <>
            <Notice tone="warn" text="Ngày vắng vẫn tính phí theo gói (không hoàn tiền)." />
            <Card>
              <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
                <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>Chọn ngày vắng</Text>
                <View style={[s.row, { gap: 10 }]}>
                  <Pressable onPress={() => setWeek(0)} disabled={week === 0} hitSlop={8}><Ionicons name="chevron-back" size={18} color={week === 0 ? "#cbd5e1" : colors.muted} /></Pressable>
                  <Text style={s.muted}>Tháng {monday.getMonth() + 1}/{monday.getFullYear()}</Text>
                  <Pressable onPress={() => setWeek(1)} disabled={week === 1} hitSlop={8}><Ionicons name="chevron-forward" size={18} color={week === 1 ? "#cbd5e1" : colors.muted} /></Pressable>
                </View>
              </View>
              <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
                {weekDays.map((d) => {
                  const v = iso(d);
                  const off = d.getDay() === 0 || v < todayIso || reported.has(v);
                  const on = absDate === v;
                  return (
                    <Pressable key={v} disabled={off} onPress={() => setAbsDate(v)} style={{ width: 42, paddingVertical: 8, borderRadius: 14, alignItems: "center", backgroundColor: on ? colors.primary : "transparent", opacity: off ? 0.4 : 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: on ? "#d1fae5" : colors.muted }}>{d.getDay() === 0 ? "CN" : `T${d.getDay() + 1}`}</Text>
                      <Text style={{ fontSize: 17, fontWeight: "700", color: on ? "#fff" : colors.text, marginTop: 2 }}>{d.getDate()}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Field label="Lý do" value={absReason} onChangeText={setAbsReason} placeholder="VD: đi khám định kỳ" />
              <Button title="Gửi báo vắng" icon="send" onPress={() => void reportAbsence()} loading={saving} disabled={!absDate} />
            </Card>
            <Section title="Đã báo vắng" />
            {absences.length === 0 ? <Empty text="Chưa báo vắng ngày nào." /> : (
              <Card style={{ paddingVertical: 4 }}>
                {absences.map((a, i) => (
                  <View key={a.absenceId} style={[s.row, { gap: 12, paddingVertical: 12, borderBottomWidth: i === absences.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }]}>
                    <IconTile icon="calendar-outline" tone="orange" size={38} iconSize={19} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "700", color: colors.text }}>{fullDate(a.absenceDate)}</Text>
                      <Text style={s.muted}>{a.reason || "Không ghi lý do"}</Text>
                    </View>
                    {a.absenceDate.slice(0, 10) >= todayIso
                      ? <Button small variant="outline" title="Hủy" onPress={() => setRemove({ kind: "absence", id: a.absenceId, label: dayLabel(a.absenceDate) })} />
                      : <Badge text="Đã qua" />}
                  </View>
                ))}
              </Card>
            )}
          </>
        ) : history.length === 0 ? <Empty text="Chưa có lịch sử điểm danh." /> : (
          <Card style={{ paddingVertical: 4 }}>{history.map(histRow)}</Card>
        )}
      </ScrollView>
      <Sheet visible={!!remove} title={remove?.kind === "pickup" ? `Xóa ${remove.label} khỏi danh sách đón?` : `Hủy báo vắng ${remove?.label ?? ""}?`} confirmText="Xác nhận" danger
        onCancel={() => setRemove(null)} onConfirm={async () => {
          if (!remove) return;
          if (remove.kind === "pickup") await familyMoreApi.removePickup(remove.id); else await familyMoreApi.cancelAbsence(remove.id);
          setRemove(null); await load();
        }} />
    </>
  );
}
