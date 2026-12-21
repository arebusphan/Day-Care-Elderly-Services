import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Badge, Card, colors, Empty, Hero, Loading, Notice, s, Section } from "@/components/ui";
import { timeLabel } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { staffMoreApi } from "@/lib/services2";
import type { StaffOverview } from "@/lib/types2";

const lastName = (n?: string) => n?.replace(/\(.*?\)/g, "").trim().split(/\s+/).pop() ?? "";
const pill = (icon: React.ComponentProps<typeof Ionicons>["name"], text: string) => (
  <View style={[s.row, { gap: 5, backgroundColor: "rgba(255,255,255,0.22)", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }]}>
    <Ionicons name={icon} size={13} color="#fff" /><Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}>{text}</Text>
  </View>
);

/** Staff › Tổng quan ca trực hôm nay (bản Figma): header xanh, việc cần làm ngay (liều thuốc chờ) */
export default function StaffOverviewScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<StaffOverview | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setData(await staffMoreApi.overview()); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được tổng quan."); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const hasPlan = !!data?.hasPublishedPlan && !!data.group;
  const caption = hasPlan ? "Ca trực hôm nay" : "Xin chào,";
  const name = hasPlan ? `${lastName(user?.fullName)} · ${data!.group!.groupName}` : lastName(user?.fullName);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 12 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      <Hero name={name || "bạn"} caption={caption} unread={data?.unreadNotifications} onBell={() => router.push("/notifications")} bottomSpace={16}>
        <View style={[s.row, { gap: 8, marginTop: 10, flexWrap: "wrap" }]}>
          {pill("calendar-outline", new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" }))}
          {hasPlan && pill("people-outline", data!.group!.groupType === "Support" ? "Nhóm cần hỗ trợ" : "Nhóm bình thường")}
        </View>
      </Hero>
      <View style={{ paddingHorizontal: 12, paddingBottom: 4 }}>
        {!!error && <Notice text={error} tone="error" />}
        {!data ? (error ? null : <Loading />) : data.doses.next.length === 0 ? (
          <Empty text={hasPlan ? "Không còn liều thuốc nào chờ." : "Hôm nay chưa có phân công."} />
        ) : (
          <>
            <Section title="Cần làm ngay" action="Tất cả" onAction={() => router.push("/staff/medication")} />
            {data.doses.next.slice(0, 6).map((d) => {
              const late = new Date(d.scheduledAt).getTime() < Date.now();
              return (
                <Card key={d.medicationRecordId} style={{ padding: 12, marginBottom: 8, borderLeftWidth: 4, borderLeftColor: late ? colors.danger : "#d97706" }}>
                  <View style={[s.row, { gap: 10 }]}>
                    <Text style={{ width: 46, fontWeight: "800", color: colors.primaryDark }}>{timeLabel(d.scheduledAt)}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>Cụ {d.elderlyName}</Text>
                      <Text style={s.muted} numberOfLines={1}>{d.medicationName}</Text>
                    </View>
                    <Badge text={late ? "Quá giờ" : "Sắp tới"} tone={late ? "red" : "orange"} />
                  </View>
                </Card>
              );
            })}
          </>
        )}
      </View>
    </ScrollView>
  );
}
