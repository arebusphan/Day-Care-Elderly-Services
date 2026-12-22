import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { dmLabel } from "@/lib/api";
import { Text } from "@/components/AppText";
import { Card, Chips, colors, Empty, IconTile, Loading, Notice, s, type Tone } from "@/components/ui";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { greenStackHeader } from "@/components/GreenHeader";
import { roleOf, useAuth } from "@/lib/auth";
import { familyApi } from "@/lib/services";
import { accountApi } from "@/lib/services2";
import type { FamilyElderly } from "@/lib/types";
import type { NotificationItem } from "@/lib/types2";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type Filter = "all" | "health" | "attendance" | "billing";
const groupOf = (tone: Tone): Filter => tone === "red" || tone === "orange" ? "health" : tone === "green" ? "attendance" : tone === "blue" ? "billing" : "all";

/** Chọn icon + màu theo loại thông báo (đoán theo tên loại / tiêu đề) */
const look = (n: NotificationItem): [IconName, Tone] => {
  const t = `${n.notificationType} ${n.title}`.toLowerCase();
  if (/vitalsok/.test(t)) return ["heart-outline", "green"];
  if (/carelog/.test(t)) return ["document-text-outline", "teal"];
  if (/incident|sự cố|té|ngã/.test(t)) return ["warning-outline", "red"];
  if (/vital|ngưỡng|huyết áp|đường huyết|alert/.test(t)) return ["heart-outline", "red"];
  if (/medication|thuốc|dose/.test(t)) return ["medkit-outline", "orange"];
  if (/invoice|billing|hóa đơn|thanh toán/.test(t)) return ["document-text-outline", "blue"];
  if (/checkin|checkout|attendance|điểm danh|đã đến|đã về|đón/.test(t)) return ["checkmark-circle-outline", "green"];
  if (/request|leave|shift|đơn|ca/.test(t)) return ["calendar-outline", "violet"];
  if (/message|tin nhắn/.test(t)) return ["chatbubble-outline", "teal"];
  if (/stock|vật tư/.test(t)) return ["cube-outline", "orange"];
  return ["notifications-outline", "teal"];
};
type Target = "incidents" | "vitals" | "meds" | "attendance" | "shuttle" | "billing" | "messages" | "requests" | "supplies" | "home";
/** Đoán màn cần mở theo loại / tiêu đề thông báo */
const targetOf = (n: NotificationItem): Target => {
  const t = `${n.notificationType} ${n.relatedEntityType ?? ""} ${n.title}`.toLowerCase();
  if (/handover|dropoff|pickup|đã đón|đã trả/.test(t)) return "shuttle";
  // Cảnh báo chỉ số có relatedEntityType = IncidentReport nên phải xét theo loại trước, kẻo bị đưa nhầm sang tab Sự cố
  if (/^vitals(ok)?$/i.test(n.notificationType)) return "vitals";
  if (/^carelog$/i.test(n.notificationType)) return "home"; // mở tab "Hôm nay" có dòng nhật ký
  if (/incident|sự cố|té|ngã/.test(t)) return "incidents";
  if (/vital|ngưỡng|chỉ số|huyết áp|đường huyết|alert/.test(t) && !/medication/.test(t)) return "vitals";
  if (/medication|thuốc|dose/.test(t)) return "meds";
  if (/invoice|billing|hóa đơn|thanh toán/.test(t)) return "billing";
  if (/checkin|checkout|attendance|điểm danh|đã đến|đã về|vắng/.test(t)) return "attendance";
  if (/message|tin nhắn/.test(t)) return "messages";
  if (/stock|vật tư/.test(t)) return "supplies";
  if (/request|leave|shift|đơn nghỉ|đổi ca|(^|\s)ca(\s|$)/.test(t)) return "requests";
  return "home";
};
const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase();

const ago = (v: string) => {
  const min = Math.floor((Date.now() - new Date(v).getTime()) / 60000);
  if (min < 1) return "Vừa xong";
  if (min < 60) return `${min} phút`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} giờ`;
  const d = Math.floor(min / 1440);
  return d === 1 ? "Hôm qua" : d < 7 ? `${d} ngày` : dmLabel(v);
};

/** Thông báo trong app (cảnh báo chỉ số, sự cố, thuốc, đơn nghỉ...). Bấm để đánh dấu đã đọc và mở màn của chức năng đó. */
export default function Notifications() {
  const { user } = useAuth();
  const role = roleOf(user);
  const [elderly, setElderly] = useState<FamilyElderly[]>([]);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setItems((await accountApi.notifications(false, 50)).items); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được thông báo."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["notification"], load);
  useEffect(() => {
    if (role === "family") familyApi.elderly().then(setElderly).catch(() => setElderly([]));
  }, [role]);

  const read = async (n: NotificationItem) => {
    if (n.isRead) return;
    try { await accountApi.markRead(n.notificationId); setItems((cur) => cur?.map((x) => x.notificationId === n.notificationId ? { ...x, isRead: true } : x) ?? null); }
    catch { /* bỏ qua */ }
  };

  /** Mở màn của chức năng mà thông báo nói tới */
  const open = (n: NotificationItem) => {
    void read(n);
    const target = targetOf(n);
    if (role === "staff") {
      if (target === "meds") router.push("/staff/medication");
      else if (target === "messages") router.push("/staff-messages");
      else if (target === "supplies") router.push("/supplies");
      else if (target === "requests") router.push("/schedule");
      else if (target === "incidents" || target === "vitals" || target === "attendance" || target === "shuttle") router.push("/staff/elderly");
      return;
    }
    if (role !== "family") return;
    if (target === "billing") { router.push("/invoices"); return; }
    if (target === "messages") { router.push("/family-messages"); return; }
    // Tìm cụ được nhắc tên trong thông báo; không thấy thì lấy cụ đầu tiên
    const text = fold(`${n.title} ${n.message}`);
    const who = elderly.find((e) => text.includes(fold(e.fullName))) ?? elderly[0];
    if (!who) return;
    const params = { id: String(who.elderlyId), name: who.fullName };
    if (target === "shuttle") router.push({ pathname: "/manage/[id]", params: { ...params, tab: "shuttle" } });
    else if (target === "attendance") router.push({ pathname: "/manage/[id]", params: { ...params, tab: "history" } });
    else if (target === "incidents" || target === "vitals" || target === "meds") router.push({ pathname: "/follow/[id]", params: { ...params, tab: target } });
    else router.push({ pathname: "/follow/[id]", params });
  };

  const unread = items?.filter((n) => !n.isRead).length ?? 0;
  const shown = (items ?? []).filter((n) => filter === "all" || groupOf(look(n)[1]) === filter);
  const isStaff = !!user?.roles.includes("Staff");
  return (
    <View style={{ flex: 1 }}>
      {!isStaff && <FamilyTopBar back title="Thông báo" />}
      {!isStaff && unread > 0 && (
        <Pressable onPress={() => void accountApi.markAllRead().then(load)} style={{ alignSelf: "flex-end", paddingHorizontal: 16, paddingTop: 10 }}><Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>Đọc hết</Text></Pressable>
      )}
      <Stack.Screen options={{
        ...(isStaff ? greenStackHeader : { headerShown: false }),
        headerRight: () => isStaff && unread > 0 ? (
          <Pressable onPress={() => void accountApi.markAllRead().then(load)} hitSlop={8} style={{ paddingHorizontal: 8 }}>
            <Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>Đọc hết</Text>
          </Pressable>
        ) : null,
      }} />
      <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: "Tất cả" }, { value: "health", label: "Sức khỏe" }, { value: "attendance", label: "Điểm danh" }, { value: "billing", label: "Hóa đơn" }]} />
        {items === null ? <Loading /> : shown.length === 0 ? <Empty text="Chưa có thông báo." /> : shown.map((n) => {
          const [icon, tone] = look(n);
          return (
            <Pressable key={n.notificationId} onPress={() => open(n)}>
              <Card style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", ...(n.isRead ? {} : { backgroundColor: colors.primaryTint, borderColor: "#99f6e4" }) }}>
                <IconTile icon={icon} tone={tone} size={40} iconSize={20} />
                <View style={{ flex: 1 }}>
                  <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                    <Text style={{ flex: 1, fontSize: 14.5, fontWeight: n.isRead ? "600" : "700", color: colors.text }}>{n.title}</Text>
                    <Text style={[s.muted, { fontSize: 12 }]}>{ago(n.createdAt)}</Text>
                  </View>
                  <Text style={{ marginTop: 4, color: colors.muted, fontSize: 13.5, lineHeight: 19 }}>{n.message}</Text>
                </View>
              </Card>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
