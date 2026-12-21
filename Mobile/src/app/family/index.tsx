import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { GreenHeader } from "@/components/GreenHeader";
import { Avatar, Badge, Card, colors, Empty, Loading, Notice, Progress, QuickActions, s, Section, TimelineItem, type Tone } from "@/components/ui";
import { timeLabel } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { familyApi } from "@/lib/services";
import { familyMoreApi } from "@/lib/services2";
import { familyExtraApi } from "@/lib/services3";
import type { HomeHandover } from "@/lib/types3";
import type { FamilyElderly, ScheduleDay, ScheduleStatus } from "@/lib/types";
import { memberStatusLabels, type FamilyOverview, type MemberStatus } from "@/lib/types2";
import { bpLevel, levelBadge, levelOf } from "@/lib/vitals";

const lastName = (n?: string) => n?.replace(/\(.*?\)/g, "").trim().split(/\s+/).pop() ?? "";
const statusTone: Record<MemberStatus, Tone> = { Present: "green", Left: "teal", NotArrived: "gray", Absent: "orange" };
const itemBadge: Record<ScheduleStatus, [string, Tone]> = { Done: ["Xong", "green"], Skipped: ["Bỏ qua", "gray"], Overdue: ["Chưa ghi nhận", "orange"], Pending: ["Sắp tới", "gray"] };
const daysLeft = (end: string | null) => {
  if (!end) return null;
  const d = Math.ceil((new Date(end).getTime() - Date.now()) / 86400000);
  return d >= 0 ? d : null;
};
const today = () => {
  const d = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" });
  return d.charAt(0).toUpperCase() + d.slice(1);
};

/** Gia đình › Tổng quan: đầu trang xanh chọn cụ, thẻ cụ, sự cố, lối tắt, hoạt động và chỉ số hôm nay */
export default function FamilyOverviewScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<FamilyOverview | null>(null);
  const [plans, setPlans] = useState<Record<number, ScheduleDay | null>>({});
  const [people, setPeople] = useState<Record<number, FamilyElderly>>({});
  const [selected, setSelected] = useState<string>("");
  const [pendingHandovers, setPendingHandovers] = useState<HomeHandover[]>([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [o, list] = await Promise.all([familyMoreApi.overview(), familyApi.elderly().catch(() => [] as FamilyElderly[])]);
      setData(o); setError("");
      setPeople(Object.fromEntries(list.map((p) => [p.elderlyId, p])));
      familyExtraApi.handovers().then((h) => setPendingHandovers(h.filter((x) => x.confirmStatus === "Pending"))).catch(() => setPendingHandovers([]));
      const sc = await Promise.all(o.members.map((m) => familyApi.schedule(m.elderlyId).catch(() => null)));
      setPlans(Object.fromEntries(o.members.map((m, i) => [m.elderlyId, sc[i]])));
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được."); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(["attendance", "incidents", "health", "notification"], load);

  const members = data?.members ?? [];
  const m = members.find((x) => String(x.elderlyId) === selected) ?? members[0];
  const plan = m ? plans[m.elderlyId] : null;
  const person = m ? people[m.elderlyId] : undefined;
  const params = m ? { id: String(m.elderlyId), name: m.fullName } : undefined;
  const openFollow = (tab?: "today" | "vitals" | "meds" | "incidents") => {
    if (params) router.push({ pathname: "/follow/[id]", params: tab ? { ...params, tab } : params });
  };
  const pkg = m?.packages[0];
  const left = daysLeft(pkg?.endDate ?? null);
  const statusText = m?.checkOutAt ? `Đã về ${timeLabel(m.checkOutAt)}` : m?.checkInAt ? `Đã đến ${timeLabel(m.checkInAt)}` : m ? memberStatusLabels[m.status] : "";
  const bp = bpLevel(m?.latestVitals?.bloodPressure);
  const glu = levelOf("bloodGlucose", m?.latestVitals?.bloodGlucose);

  // Dòng thời gian: giờ đến trung tâm + các hoạt động theo gói
  const firstTodo = plan?.items.findIndex((x) => x.status === "Pending" || x.status === "Overdue") ?? -1;
  const timeline = [
    ...(m?.checkInAt ? [{ key: "in", time: timeLabel(m.checkInAt), title: "Đến trung tâm", sub: undefined as string | undefined, state: "done" as const, badge: ["Xong", "green"] as [string, Tone] }] : []),
    ...(plan?.items ?? []).map((it, idx) => ({
      key: String(it.packageActivityId), time: it.startTime.slice(0, 5), title: it.activityName,
      sub: it.status === "Done" && it.note ? it.note : undefined,
      state: (it.status === "Done" ? "done" : idx === firstTodo ? "now" : "todo") as "done" | "now" | "todo",
      badge: (idx === firstTodo && it.status === "Pending" ? ["Đang diễn ra", "teal"] : itemBadge[it.status]) as [string, Tone],
    })),
  ];
  const doneIdx = timeline.findIndex((x) => x.state !== "done");
  const shownTimeline = timeline.slice(Math.max(0, (doneIdx < 0 ? timeline.length : doneIdx) - 2)).slice(0, 3);

  const chip = (on: boolean) => ({ borderRadius: 99, paddingHorizontal: 13, paddingVertical: 5, backgroundColor: on ? "#fff" : "rgba(255,255,255,0.2)" });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <GreenHeader top={today()} title={`Chào ${lastName(user?.fullName) || "bạn"}`}
        right={(
          <Pressable accessibilityRole="button" accessibilityLabel="Thông báo" onPress={() => router.push("/notifications")} hitSlop={8} style={{ padding: 6 }}>
            <Ionicons name="notifications-outline" size={23} color="#fff" />
            {!!data?.unreadNotifications && <View style={{ position: "absolute", top: 5, right: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: "#fb7185" }} />}
          </Pressable>
        )}>
        <View style={[s.row, { marginTop: 10, flexWrap: "wrap" }]}>
          {members.map((x) => {
            const on = x.elderlyId === m?.elderlyId;
            return (
              <Pressable key={x.elderlyId} onPress={() => setSelected(String(x.elderlyId))} style={chip(on)}>
                <Text style={{ fontSize: 12.5, fontWeight: "600", color: on ? colors.primaryDark : "#fff" }}>Cụ {lastName(x.fullName)}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => router.push({ pathname: "/profile/[id]", params: { id: "new" } })} style={chip(false)}>
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: "#fff" }}>+ Thêm</Text>
          </Pressable>
        </View>
      </GreenHeader>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 90 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        {pendingHandovers.map((h) => (
          <Pressable key={h.handoverId} onPress={() => router.push({ pathname: "/manage/[id]", params: { id: String(h.elderlyId), name: h.elderlyName, tab: "shuttle" } })}>
            <Notice tone="warn" icon={h.direction === "Pickup" ? "bus-outline" : "home-outline"}
              text={`${h.direction === "Pickup" ? "Nhân viên đã đón" : "Nhân viên đã trả"} cụ ${h.elderlyName} lúc ${timeLabel(h.handedAt)}. Chạm để xác nhận.`} />
          </Pressable>
        ))}
        {!data ? (error ? null : <Card><Loading /></Card>) : !m ? <Card><Empty text="Chưa có hồ sơ người thân." /></Card> : (
          <>
            <Card>
              <Pressable onPress={() => router.push({ pathname: "/follow/[id]", params: params! })} style={[s.row, { gap: 12 }]}>
                <Avatar name={m.fullName} size={50} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16.5, fontWeight: "700", color: colors.text }} numberOfLines={1}>Cụ {m.fullName}</Text>
                  <Text style={[s.muted, { marginTop: 3 }]} numberOfLines={2}>
                    {[person?.age ? `${person.age} tuổi` : person?.relationship, pkg ? `Gói ${pkg.packageName}` : "Chưa có gói", left !== null ? `còn ${left} ngày` : null].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </Pressable>
              <View style={[s.row, { justifyContent: "space-between", marginTop: 10 }]}>
                <Badge text={statusText} tone={statusTone[m.status]} />
                <Pressable onPress={() => router.push({ pathname: "/profile/[id]", params: { id: params!.id } })} hitSlop={8}>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: colors.primaryDark }}>Hồ sơ ›</Text>
                </Pressable>
              </View>
            </Card>

            {m.openIncidents.length > 0 && (
              <Pressable onPress={() => openFollow("incidents")}>
                <Card style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fef2f2", borderColor: "#fecaca" }}>
                  <Ionicons name="warning-outline" size={18} color={colors.danger} />
                  <Text style={{ flex: 1, fontSize: 13.5, fontWeight: "700", color: colors.danger }}>{m.openIncidents.length} sự cố đang xử lý</Text>
                  <Ionicons name="chevron-forward" size={17} color={colors.danger} />
                </Card>
              </Pressable>
            )}

            <Card style={{ paddingBottom: 0 }}>
              <QuickActions items={[
                { icon: "pulse-outline", label: "Theo dõi", tone: "teal", onPress: () => router.push({ pathname: "/follow/[id]", params: params! }) },
                { icon: "bus-outline", label: "Đón & vắng", tone: "orange", onPress: () => router.push({ pathname: "/manage/[id]", params: params! }) },
                { icon: "document-text-outline", label: "Hóa đơn", tone: "blue", onPress: () => router.push("/invoices") },
                { icon: "star-outline", label: "Đánh giá", tone: "pink", onPress: () => router.push({ pathname: "/feedback", params: { id: String(m.elderlyId) } }) },
              ]} />
            </Card>

            <Section title="Hôm nay của cụ" action="Nhật ký" onAction={() => openFollow("today")} />
            <Card>
              {!!plan?.requiredCount && (
                <View style={{ marginBottom: 12, gap: 6 }}>
                  <Text style={s.muted}>{plan.doneCount}/{plan.requiredCount} việc xong</Text>
                  <Progress value={plan.doneCount} total={plan.requiredCount} />
                </View>
              )}
              {shownTimeline.length === 0 ? <Text style={s.muted}>Chưa có hoạt động hôm nay.</Text> : shownTimeline.map((it, i, arr) => (
                <Pressable key={it.key} onPress={() => openFollow("today")}>
                  <TimelineItem strong last={i === arr.length - 1} time={it.time} title={it.title} sub={it.sub} state={it.state} badge={<Badge text={it.badge[0]} tone={it.badge[1]} />} />
                </Pressable>
              ))}
            </Card>

            <Section title="Chỉ số hôm nay" action="Xem tất cả" onAction={() => openFollow("vitals")} />
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
              <Pressable style={{ flex: 1 }} onPress={() => openFollow("vitals")}>
              <Card style={{ flex: 1, marginBottom: 0, padding: 12 }}>
                <View style={[s.row, { justifyContent: "space-between" }]}>
                  <View style={[s.row, { gap: 6 }]}><Ionicons name="heart-outline" size={16} color="#e11d48" /><Text style={{ fontSize: 12.5, fontWeight: "600", color: colors.text }}>Huyết áp</Text></View>
                  {bp && <Badge text={levelBadge(bp)[0]} tone={levelBadge(bp)[1]} />}
                </View>
                <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text, marginTop: 6 }}>{m.latestVitals?.bloodPressure ?? "—"}<Text style={{ fontSize: 12, fontWeight: "600", color: colors.muted }}> mmHg</Text></Text>
              </Card>
              </Pressable>
              <Pressable style={{ flex: 1 }} onPress={() => openFollow("vitals")}>
              <Card style={{ flex: 1, marginBottom: 0, padding: 12 }}>
                <View style={[s.row, { justifyContent: "space-between" }]}>
                  <View style={[s.row, { gap: 6 }]}><Ionicons name="water-outline" size={16} color="#7c3aed" /><Text style={{ fontSize: 12.5, fontWeight: "600", color: colors.text }}>Đường huyết</Text></View>
                  {glu && <Badge text={levelBadge(glu)[0]} tone={levelBadge(glu)[1]} />}
                </View>
                <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text, marginTop: 6 }}>{m.latestVitals?.bloodGlucose ?? "—"}<Text style={{ fontSize: 12, fontWeight: "600", color: colors.muted }}> mmol/L</Text></Text>
              </Card>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
