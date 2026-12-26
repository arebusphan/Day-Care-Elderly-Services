import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { ColorFilter } from "@/components/ColorFilter";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Sheet } from "@/components/Sheet";
import { Avatar, Badge, Button, Card, colors, Empty, Loading, Notice, s } from "@/components/ui";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { HeroBand } from "@/components/HeroBand";
import { dmLabel, timeLabel } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { staffMoreApi } from "@/lib/services2";
import { staffApi } from "@/lib/services";
import { staffExtraApi } from "@/lib/services3";
import type { Attendance, ElderlyInGroup, MyGroup } from "@/lib/types";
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
  const checkOut = async (person: ElderlyInGroup) => {
    setBusy(person.elderlyId); setError(""); setNotice("");
    try {
      if (usesShuttle(person.elderlyId, "Dropoff")) {
        await staffExtraApi.checkOutToShuttle(person.elderlyId);
        setNotice(`Đã giao ${person.fullName} cho xe đưa đón. Khi trả cụ tới nhà, bấm "Đã trả về nhà".`);
      } else {
        await staffApi.checkOut({ elderlyId: person.elderlyId });
        setNotice(`Đã check-out ${person.fullName}.`);
      }
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Không check-out được."); }
    finally { setBusy(null); }
  };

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
      <FamilyTopBar unread={unread > 0} />
      <HeroBand top={`${weekday}, ${dmLabel(new Date())}`} title={`Chào ${firstName}`} sub={people.length ? `${hereCount}/${people.length} cụ có mặt` : undefined} />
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
                    : here ? <Button small variant="outline" title="Trả cụ" loading={busy === p.elderlyId} onPress={() => void checkOut(p)} />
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
      <Sheet visible={!!handover}
        title={handover?.direction === "Pickup" ? `Đã đón cụ ${handover.person.fullName} tại nhà?` : `Đã trả cụ ${handover?.person.fullName ?? ""} về nhà?`}
        message="Gia đình sẽ nhận thông báo để xác nhận. Quá hạn, hệ thống tự xác nhận."
        onCancel={() => setHandover(null)} onConfirm={() => markHandover("")} />
    </>
  );
}
