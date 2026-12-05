import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Badge, Card, colors, Empty, Hero, ListRow, Loading, Notice, s, Section, StatTile } from "@/components/ui";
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

/** Staff › Tổng quan ca trực hôm nay (bản Figma): header xanh, 4 ô số liệu, liều thuốc sắp tới */
export default function StaffOverviewScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<StaffOverview | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setData(await staffMoreApi.overview()); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được tổng quan."); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const present = data?.members.filter((m) => m.status === "Present").length ?? 0;
  const closed = data?.members.filter((m) => m.closed).length ?? 0;
  const hasPlan = !!data?.hasPublishedPlan && !!data.group;
  const caption = hasPlan ? "Ca trực hôm nay" : "Xin chào,";
  const name = hasPlan ? `${lastName(user?.fullName)} · ${data!.group!.groupName}` : lastName(user?.fullName);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 24 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      <Hero name={name || "bạn"} caption={caption} unread={data?.unreadNotifications} onBell={() => router.push("/notifications")}>
        <View style={[s.row, { gap: 8, marginTop: 14, flexWrap: "wrap" }]}>
          {pill("calendar-outline", new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" }))}
          {hasPlan && pill("people-outline", data!.group!.groupType === "Support" ? "Nhóm cần hỗ trợ" : "Nhóm bình thường")}
        </View>
      </Hero>
      <View style={{ padding: 16 }}>
        {!!error && <Notice text={error} tone="error" />}
        {!data ? (error ? null : <Loading />) : !hasPlan ? <Empty text="Hôm nay chưa có phân công." /> : (
          <>
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}>
              <StatTile icon="people-outline" tone="teal" value={data.members.length} label="Cụ phụ trách" sub={`${present} có mặt`} onPress={() => router.push("/staff/elderly")} />
              <StatTile icon="medkit-outline" tone="orange" value={data.doses.pending} label="Thuốc chờ" sub={data.doses.overdue ? `${data.doses.overdue} quá giờ` : `${data.doses.total} liều hôm nay`} onPress={() => router.push("/staff/medication")} />
            </View>
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 4 }}>
              <StatTile icon="clipboard-outline" tone="blue" value={`${closed}/${data.members.length}`} label="Care log đã chốt" />
              <StatTile icon="warning-outline" tone="red" value={data.openIncidents} label="Sự cố đang mở" sub={data.openIncidents ? "Cần theo dõi" : "Không có"} />
            </View>
            {data.doses.next.length === 0 ? <><Section title="Liều thuốc sắp tới" /><Empty text="Không còn liều thuốc nào chờ." /></> : (
              <>
                <Section title="Liều thuốc sắp tới" action="Tất cả" onAction={() => router.push("/staff/medication")} />
                <Card style={{ paddingVertical: 4 }}>
                  {data.doses.next.slice(0, 4).map((d, i, arr) => {
                    const late = new Date(d.scheduledAt).getTime() < Date.now();
                    return (
                      <ListRow key={d.medicationRecordId} last={i === arr.length - 1}
                        left={<Text style={{ width: 46, fontWeight: "800", color: colors.primaryDark }}>{timeLabel(d.scheduledAt)}</Text>}
                        title={`Cụ ${d.elderlyName}`} sub={d.medicationName}
                        right={<Badge text={late ? "Quá giờ" : "Sắp tới"} tone={late ? "red" : "orange"} />} />
                    );
                  })}
                </Card>
              </>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}
