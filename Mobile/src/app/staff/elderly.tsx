import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { ColorFilter } from "@/components/ColorFilter";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Sheet } from "@/components/Sheet";
import { Avatar, Badge, Button, Card, colors, Empty, Field, Loading, Notice, s } from "@/components/ui";
import { GreenHeader } from "@/components/GreenHeader";
import { dmLabel, timeLabel } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { staffMoreApi } from "@/lib/services2";
import { staffApi } from "@/lib/services";
import { staffExtraApi } from "@/lib/services3";
import type { Attendance, ElderlyInGroup, MyGroup, PickupPerson } from "@/lib/types";
import { coversDirection, handoverDirectionLabels, handoverStatus, type HandoverDirection, type HomeHandover, type ShuttleToday } from "@/lib/types3";

/** Staff: các cụ được phân công hôm nay + điểm danh. Bấm vào cụ đã check-in để ghi care log. */
export default function StaffHome() {
  const [filter, setFilter] = useState<"all" | "present" | "waiting" | "left">("all");
  const [group, setGroup] = useState<MyGroup | null>(null);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkout, setCheckout] = useState<ElderlyInGroup | null>(null);
  const [shuttle, setShuttle] = useState<Map<number, ShuttleToday>>(new Map());
  const [handovers, setHandovers] = useState<HomeHandover[]>([]);
  const [presentCount, setPresentCount] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const [openIncidents, setOpenIncidents] = useState<Map<number, number>>(new Map());
  const { user } = useAuth();
  const [handover, setHandover] = useState<{ person: ElderlyInGroup; direction: HandoverDirection } | null>(null);

  const load = useCallback(async () => {
    setError("");
    staffMoreApi.overview().then((o) => setUnread(o.unreadNotifications)).catch(() => undefined);
    staffApi.incidents().then((list) => {
      const counts = new Map<number, number>();
      for (const i of list) if (i.status !== "Resolved") counts.set(i.elderlyId, (counts.get(i.elderlyId) ?? 0) + 1);
      setOpenIncidents(counts);
    }).catch(() => undefined);
    try {
      const [g, a, sh, ho, pr] = await Promise.all([
        staffApi.myGroup(), staffApi.attendance(),
        staffExtraApi.shuttleToday().catch(() => [] as ShuttleToday[]),
        staffExtraApi.handovers().catch(() => [] as HomeHandover[]),
        staffExtraApi.presentToday().catch(() => null),
      ]);
      setGroup(g);
      const mine = new Set(g.elderlyList.map((e) => e.elderlyId));
      setAttendance(a.filter((x) => mine.has(x.elderlyId)));
      // Cụ có đăng ký đưa đón đã duyệt hôm nay → mới hiện nút đón / trả tại nhà
      setShuttle(new Map(sh.filter((x) => mine.has(x.elderlyId)).map((x) => [x.elderlyId, x])));
      setHandovers(ho.filter((x) => mine.has(x.elderlyId)));
      setPresentCount(pr ? pr.filter((x) => mine.has(x.elderlyId)).length : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(["attendance", "incidents", "notification"], load);

  const checkIn = async (person: ElderlyInGroup) => {
    setBusy(person.elderlyId); setError(""); setNotice("");
    try { await staffApi.checkIn(person.elderlyId); setNotice(`Đã điểm danh ${person.fullName}.`); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không check-in được."); }
    finally { setBusy(null); }
  };

  const people = group?.elderlyList ?? [];
  const byId = new Map(attendance.map((a) => [a.elderlyId, a]));
  const presentIds = new Set(attendance.filter((a) => a.checkInAt && !a.checkOutAt).map((a) => a.elderlyId));
  const leftCount = people.filter((p) => !!byId.get(p.elderlyId)?.checkOutAt).length;
  const shown = filter === "present" ? people.filter((p) => presentIds.has(p.elderlyId)) : filter === "waiting" ? people.filter((p) => !byId.get(p.elderlyId)?.checkInAt) : filter === "left" ? people.filter((p) => !!byId.get(p.elderlyId)?.checkOutAt) : people;
  const waiting = people.filter((p) => !byId.get(p.elderlyId)?.checkInAt).length;
  const hereCount = presentCount ?? people.filter((p) => !!byId.get(p.elderlyId)?.checkInAt && !byId.get(p.elderlyId)?.checkOutAt).length;
  const usesShuttle = (id: number, d: HandoverDirection) => { const x = shuttle.get(id); return !!x && coversDirection(x.direction, d); };
  const handoverOf = (id: number, d: HandoverDirection) => handovers.find((h) => h.elderlyId === id && h.direction === d);
  const markHandover = async (notes: string) => {
    if (!handover) return;
    const { person, direction } = handover;
    await staffExtraApi.createHandover(person.elderlyId, direction, notes || undefined);
    setHandover(null);
    setNotice(`Đã ghi nhận ${direction === "Pickup" ? `đã đón ${person.fullName} tại nhà` : `đã trả ${person.fullName} về nhà`}. Đang chờ gia đình xác nhận.`);
    await load();
  };
  const open = (p: ElderlyInGroup) => router.push({ pathname: "/care/[id]", params: { id: String(p.elderlyId), name: p.fullName } });

  const firstName = user?.fullName.replace(/\s*\(.*\)\s*$/, "").split(" ").pop() ?? "";
  const weekday = new Date().toLocaleDateString("vi-VN", { weekday: "long" });

  return (
    <>
      <GreenHeader top={`${weekday}, ${dmLabel(new Date())}`} title={`Chào ${firstName}`}
        sub={people.length ? `${hereCount}/${people.length} cụ có mặt` : undefined}
        right={(
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Thông báo, ${unread} mới` : "Thông báo"} hitSlop={8} onPress={() => router.push("/notifications")}>
            <Ionicons name="notifications-outline" size={24} color="#fff" />
            {unread > 0 && <View style={{ position: "absolute", top: 0, right: 0, width: 9, height: 9, borderRadius: 5, backgroundColor: "#fb7185" }} />}
          </Pressable>
        )} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 88 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        <ColorFilter value={filter} onChange={setFilter} items={[
          { value: "all", label: `Tất cả ${people.length}`, color: colors.primaryDark, soft: colors.primarySoft },
          { value: "waiting", label: `Chưa đến ${waiting}`, color: colors.warn, soft: colors.warnSoft },
          { value: "present", label: `Có mặt ${presentIds.size}`, color: colors.ok, soft: colors.okSoft },
          { value: "left", label: `Đã về ${leftCount}`, color: colors.blue, soft: colors.blueSoft },
        ]} />
        {!!error && <Notice text={error} tone="error" />}
        {!!notice && <Notice text={notice} />}
        {presentIds.size > 0 && <Text style={[s.muted, { marginBottom: 6, marginTop: -4 }]}>Chạm vào cụ đang có mặt để ghi care log</Text>}
        {loading ? <Loading /> : shown.length === 0 ? <Empty text={people.length === 0 ? "Hôm nay chưa có phân công." : "Không có cụ nào."} /> : shown.map((p) => {
          const a = byId.get(p.elderlyId);
          const checkedIn = !!a?.checkInAt;
          const out = !!a?.checkOutAt;
          const here = checkedIn && !out;
          const bus = shuttle.get(p.elderlyId);
          const hos = (["Pickup", "Dropoff"] as const).map((d) => handoverOf(p.elderlyId, d)).filter((h): h is HomeHandover => !!h);
          const needPickup = !checkedIn && usesShuttle(p.elderlyId, "Pickup") && !handoverOf(p.elderlyId, "Pickup");
          const needDropoff = out && usesShuttle(p.elderlyId, "Dropoff") && !handoverOf(p.elderlyId, "Dropoff");
          return (
            <Pressable key={p.elderlyId} onPress={here ? () => open(p) : undefined} disabled={!here}>
              <Card style={{ padding: 10, marginBottom: 8, borderRadius: 16 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Avatar name={p.fullName} size={40} active={!out} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }} numberOfLines={1}>Cụ {p.fullName}</Text>
                    {!!openIncidents.get(p.elderlyId) && <Text style={{ fontSize: 12, fontWeight: "600", color: colors.danger }}>{openIncidents.get(p.elderlyId)} sự cố chưa xử lý</Text>}
                    <View style={[s.row, { gap: 6, marginTop: 4, flexWrap: "wrap" }]}>
                      <Badge text={out ? "Đã về" : checkedIn ? "Có mặt" : "Chưa đến"} tone={out ? "blue" : checkedIn ? "green" : "orange"} />
                      {(out || checkedIn) && <Text style={[s.muted, { fontSize: 12 }]}>{timeLabel(out ? a!.checkOutAt! : a!.checkInAt!)}</Text>}
                      {p.mobilityStatus === "Support" && <Badge text="Cần hỗ trợ" tone="orange" />}
                      {!!bus && <Badge text={`Xe đưa đón${bus.hasWheelchair ? " · xe lăn" : ""}`} tone="blue" />}
                    </View>
                  </View>
                  {!checkedIn
                    ? <Button small title="Điểm danh" onPress={() => void checkIn(p)} loading={busy === p.elderlyId} />
                    : here ? <Button small variant="outline" title="Trả cụ" onPress={() => setCheckout(p)} />
                    : <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
                </View>
                {!!bus && !checkedIn && <Text style={[s.muted, { fontSize: 12, marginTop: 6 }]} numberOfLines={2}>Đón tại: {bus.pickupAddress}{bus.contactPhone ? ` · ${bus.contactName ?? "Liên hệ"} ${bus.contactPhone}` : ""}</Text>}
                {hos.map((h) => (
                  <View key={h.handoverId} style={[s.row, { gap: 6, marginTop: 6, flexWrap: "wrap" }]}>
                    <Ionicons name={h.direction === "Pickup" ? "bus-outline" : "home-outline"} size={14} color={colors.muted} />
                    <Text style={[s.muted, { fontSize: 12 }]}>{handoverDirectionLabels[h.direction]} {timeLabel(h.handedAt)}</Text>
                    <Badge text={handoverStatus[h.confirmStatus][0]} tone={handoverStatus[h.confirmStatus][1]} />
                    {!!h.disputeReason && <Text style={{ color: colors.danger, fontSize: 12, width: "100%" }}>Lý do: {h.disputeReason}</Text>}
                  </View>
                ))}
                {(needPickup || needDropoff) && (
                  <Button small variant="soft" icon={needPickup ? "bus-outline" : "home-outline"} title={needPickup ? "Đã đón tại nhà" : "Đã trả về nhà"} style={{ marginTop: 8 }}
                    onPress={() => setHandover({ person: p, direction: needPickup ? "Pickup" : "Dropoff" })} />
                )}
              </Card>
            </Pressable>
          );
        })}
      </ScrollView>
      <CheckoutModal person={checkout} toShuttleDefault={!!checkout && usesShuttle(checkout.elderlyId, "Dropoff")} onClose={() => setCheckout(null)} onDone={(msg) => { setCheckout(null); setNotice(msg); void load(); }} />
      <Sheet visible={!!handover}
        title={handover?.direction === "Pickup" ? `Đã đón cụ ${handover.person.fullName} tại nhà?` : `Đã trả cụ ${handover?.person.fullName ?? ""} về nhà?`}
        message="Gia đình sẽ nhận thông báo để xác nhận. Quá hạn, hệ thống tự xác nhận."
        onCancel={() => setHandover(null)} onConfirm={() => markHandover("")} />
    </>
  );
}

/** BR-30: giao cụ cho người đón trong danh sách ủy quyền (đối chiếu 4 số cuối CCCD), hoặc ngoại lệ có lý do */
function CheckoutModal({ person, toShuttleDefault, onClose, onDone }: { person: ElderlyInGroup | null; toShuttleDefault: boolean; onClose: () => void; onDone: (msg: string) => void }) {
  const [persons, setPersons] = useState<PickupPerson[] | null>(null);
  const [pickId, setPickId] = useState<string>("");
  const [last4, setLast4] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const onShow = async () => {
    setPersons(null); setPickId(toShuttleDefault ? "shuttle" : ""); setLast4(""); setReason(""); setError("");
    if (!person) return;
    try { setPersons(await staffApi.pickupPersons(person.elderlyId)); } catch { setPersons([]); }
  };

  const submit = async () => {
    if (!person) return;
    if (pickId === "shuttle") {
      setSaving(true); setError("");
      try { await staffExtraApi.checkOutToShuttle(person.elderlyId); onDone(`Đã giao ${person.fullName} cho xe đưa đón. Khi trả cụ tới nhà, bấm "Đã trả về nhà".`); }
      catch (err) { setError(err instanceof Error ? err.message : "Không check-out được."); }
      finally { setSaving(false); }
      return;
    }
    const override = pickId === "other";
    if (!override && pickId && !/^\d{4}$/.test(last4)) { setError("Nhập đúng 4 số cuối CCCD người đón."); return; }
    if (override && !reason.trim()) { setError("Nhập lý do giao cho người ngoài danh sách."); return; }
    setSaving(true); setError("");
    try {
      await staffApi.checkOut({ elderlyId: person.elderlyId, pickupPersonId: pickId && !override ? Number(pickId) : undefined, idCardLast4: !override && last4 ? last4 : undefined, overrideReason: override ? reason.trim() : undefined });
      onDone(`Đã check-out ${person.fullName}.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Không check-out được."); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={!!person} transparent animationType="slide" onShow={() => void onShow()} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
        <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10 }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 12 }} />
          <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text, flex: 1 }} numberOfLines={1}>Trả cụ {person?.fullName}</Text>
            <Pressable onPress={onClose} hitSlop={8}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>
          </View>
          <Text style={s.label}>Chọn người đón</Text>
          {!!error && <Notice text={error} tone="error" />}
          {persons === null ? <Loading /> : [
            ...(toShuttleDefault ? [{ id: "shuttle", name: "Xe đưa đón của trung tâm", sub: "Cụ đăng ký trả về nhà bằng xe" }] : []),
            ...persons.map((p) => ({ id: String(p.pickupPersonId), name: p.fullName, sub: p.relationship ?? p.phoneNumber })),
            { id: "other", name: "Người khác (ngoài danh sách)", sub: "Cần ghi lý do" },
          ].map((o) => {
            const on = pickId === o.id;
            return (
              <Pressable key={o.id} onPress={() => setPickId(o.id)} style={[s.row, { gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryTint : "#fff", marginBottom: 8 }]}>
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.primary : "#cbd5e1", alignItems: "center", justifyContent: "center" }}>{on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />}</View>
                {o.id === "shuttle" ? <Ionicons name="bus-outline" size={24} color={colors.primary} /> : o.id !== "other" && <Avatar name={o.name} size={34} />}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14 }}>{o.name}</Text>
                  <Text style={[s.muted, { fontSize: 12.5 }]}>{o.sub}</Text>
                </View>
              </Pressable>
            );
          })}
          {!!pickId && pickId !== "other" && pickId !== "shuttle" && <Field label="4 số cuối CCCD người đón" value={last4} onChangeText={setLast4} keyboardType="number-pad" maxLength={4} />}
          {pickId === "other" && <Field label="Lý do (gia đình và quản lý sẽ được báo)" value={reason} onChangeText={setReason} multiline />}
          <View style={[s.row, { marginTop: 8 }]}>
            <Button title="Hủy" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button title="Xác nhận trả cụ" onPress={() => void submit()} loading={saving} disabled={!pickId && (persons?.length ?? 0) > 0} style={{ flex: 2 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
