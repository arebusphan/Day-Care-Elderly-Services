import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, Badge, Card, colors, Empty, Hero, Loading, Notice, QuickActions, s, Section, TimelineItem, type Tone } from "@/components/ui";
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
  const d = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  return d.charAt(0).toUpperCase() + d.slice(1);
};

/** Gia đình › Tổng quan (bản Figma): header gradient, thẻ cụ đè lên header, lối tắt, chỉ số hôm nay, dòng thời gian */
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
  const shownTimeline = timeline.slice(Math.max(0, (doneIdx < 0 ? timeline.length : doneIdx) - 2)).slice(0, 4);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 24 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      <Hero name={`${lastName(user?.fullName) || "bạn"} 👋`} unread={data?.unreadNotifications} onBell={() => router.push("/notifications")} bottomSpace={30}>
        <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13, marginTop: 14 }}>{today()}</Text>
        {members.length > 1 && (
          <View style={[s.row, { marginTop: 10, flexWrap: "wrap" }]}>
            {members.map((x) => {
              const on = x.elderlyId === m?.elderlyId;
              return (
                <Pressable key={x.elderlyId} onPress={() => setSelected(String(x.elderlyId))} style={{ borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: on ? "#fff" : "rgba(255,255,255,0.22)" }}>
                  <Text style={{ fontSize: 12.5, fontWeight: "600", color: on ? colors.primaryDark : "#fff" }}>Cụ {lastName(x.fullName)}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </Hero>

      <View style={{ paddingHorizontal: 16, marginTop: -16 }}>
        {!!error && <Notice text={error} tone="error" />}
        {pendingHandovers.map((h) => (
          <Pressable key={h.handoverId} onPress={() => router.push({ pathname: "/manage/[id]", params: { id: String(h.elderlyId), name: h.elderlyName, tab: "shuttle" } })}>
            <Notice tone="warn" icon={h.direction === "Pickup" ? "bus-outline" : "home-outline"}
              text={`${h.direction === "Pickup" ? "Nhân viên đã đón" : "Nhân viên đã trả"} cụ ${h.elderlyName} lúc ${timeLabel(h.handedAt)}. Chạm để xác nhận.`} />
          </Pressable>
        ))}
        {!data ? (error ? null : <Card><Loading /></Card>) : !m ? <Card><Empty text="Chưa có hồ sơ người thân." /></Card> : (
          <>
            {/* Thẻ người thân đè lên header */}
            <Pressable onPress={() => router.push({ pathname: "/follow/[id]", params: params! })}>
              <Card style={{ borderRadius: 20 }}>
                <View style={[s.row, { gap: 12 }]}>
                  <Avatar name={m.fullName} size={54} />
                  <View style={{ flex: 1 }}>
                    <View style={[s.row, { justifyContent: "space-between" }]}>
                      <Text style={{ fontSize: 16.5, fontWeight: "700", color: colors.text, flex: 1 }} numberOfLines={1}>Cụ {m.fullName}</Text>
                      <Badge text={statusText} tone={statusTone[m.status]} />
                    </View>
                    <Text style={[s.muted, { marginTop: 4 }]} numberOfLines={1}>
                      {[person?.age ? `${person.age} tuổi` : person?.relationship, pkg ? `Gói ${pkg.packageName}` : "Chưa có gói"].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </View>
                <View style={[s.row, { justifyContent: "space-between", marginTop: 12, backgroundColor: colors.primaryTint, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }]}>
                  <Pressable onPress={() => router.push("/family/packages")} hitSlop={6}>
                    <Text style={s.muted}>Gói còn hiệu lực</Text>
                    <Text style={{ fontSize: 20, fontWeight: "700", color: colors.primaryDark }}>{left !== null ? `${left} ngày` : pkg ? "Dài hạn" : "—"}</Text>
                  </Pressable>
                  <Pressable onPress={() => openFollow("today")} hitSlop={6} style={{ alignItems: "flex-end" }}>
                    <Text style={s.muted}>Hoạt động hôm nay</Text>
                    <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14 }}>{plan?.requiredCount ? `${plan.doneCount}/${plan.requiredCount} việc xong` : "Chưa có lịch"}</Text>
                  </Pressable>
                </View>
                {m.openIncidents.length > 0 && (
                  <Pressable onPress={() => openFollow("incidents")} hitSlop={6} style={[s.row, { gap: 6, marginTop: 10 }]}>
                    <Ionicons name="warning-outline" size={15} color={colors.danger} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: colors.danger, flex: 1 }}>{m.openIncidents.length} sự cố đang xử lý</Text>
                    <Ionicons name="chevron-forward" size={15} color={colors.danger} />
                  </Pressable>
                )}
              </Card>
            </Pressable>

            <View style={{ marginTop: 4 }}>
              <QuickActions items={[
                { icon: "pulse-outline", label: "Theo dõi", tone: "teal", onPress: () => router.push({ pathname: "/follow/[id]", params: params! }) },
                { icon: "calendar-outline", label: "Đón & vắng", tone: "orange", onPress: () => router.push({ pathname: "/manage/[id]", params: params! }) },
                { icon: "document-text-outline", label: "Hóa đơn", tone: "blue", onPress: () => router.push("/invoices") },
                { icon: "star-outline", label: "Đánh giá", tone: "pink", onPress: () => router.push({ pathname: "/feedback", params: { id: String(m.elderlyId) } }) },
              ]} />
            </View>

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

            <Section title="Hôm nay của cụ" action="Nhật ký" onAction={() => openFollow("today")} />
            <Card>
              {shownTimeline.length === 0 ? <Text style={s.muted}>Chưa có hoạt động hôm nay.</Text> : shownTimeline.map((it, i, arr) => (
                <Pressable key={it.key} onPress={() => openFollow("today")}>
                  <TimelineItem strong last={i === arr.length - 1} time={it.time} title={it.title} sub={it.sub} state={it.state} badge={<Badge text={it.badge[0]} tone={it.badge[1]} />} />
                </Pressable>
              ))}
            </Card>
          </>
        )}
      </View>
    </ScrollView>
  );
}
