import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Card, Chips, colors, Empty, IconTile, Loading, Notice, s, type Tone } from "@/components/ui";
import { accountApi } from "@/lib/services2";
import type { NotificationItem } from "@/lib/types2";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type Filter = "all" | "health" | "attendance" | "billing";
const groupOf = (tone: Tone): Filter => tone === "red" || tone === "orange" ? "health" : tone === "green" ? "attendance" : tone === "blue" ? "billing" : "all";

/** Chọn icon + màu theo loại thông báo (đoán theo tên loại / tiêu đề) */
const look = (n: NotificationItem): [IconName, Tone] => {
  const t = `${n.notificationType} ${n.title}`.toLowerCase();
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
const ago = (v: string) => {
  const min = Math.floor((Date.now() - new Date(v).getTime()) / 60000);
  if (min < 1) return "Vừa xong";
  if (min < 60) return `${min} phút`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} giờ`;
  const d = Math.floor(min / 1440);
  return d === 1 ? "Hôm qua" : d < 7 ? `${d} ngày` : new Date(v).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};

/** Thông báo trong app (cảnh báo chỉ số, sự cố, thuốc, đơn nghỉ...). Bấm để đánh dấu đã đọc. */
export default function Notifications() {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setItems((await accountApi.notifications(false, 50)).items); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được thông báo."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const read = async (n: NotificationItem) => {
    if (n.isRead) return;
    try { await accountApi.markRead(n.notificationId); setItems((cur) => cur?.map((x) => x.notificationId === n.notificationId ? { ...x, isRead: true } : x) ?? null); }
    catch { /* bỏ qua */ }
  };

  const unread = items?.filter((n) => !n.isRead).length ?? 0;
  const shown = (items ?? []).filter((n) => filter === "all" || groupOf(look(n)[1]) === filter);
  return (
    <>
      <Stack.Screen options={{
        headerRight: () => unread > 0 ? (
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
            <Pressable key={n.notificationId} onPress={() => void read(n)}>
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
    </>
  );
}
