import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { colors } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useFamilyMenu } from "@/lib/familyMenu";
import { familyApi } from "@/lib/services";

export const FAMILY_GREEN = "#3f765d";
type IconName = React.ComponentProps<typeof Ionicons>["name"];
type Item = { label: string; icon: IconName; go: (e?: { id: string; name: string }) => void; needsElder?: boolean };

const GROUPS: { title: string; items: Item[] }[] = [
  { title: "TỔNG QUAN", items: [{ label: "Trang chủ", icon: "home-outline", go: () => router.navigate("/family") }] },
  { title: "NGƯỜI THÂN", items: [
    { label: "Hồ sơ người thân", icon: "people-outline", go: () => router.push("/family-elderly") },
    { label: "Tổng quan hoạt động", icon: "grid-outline", needsElder: true, go: (e) => router.push({ pathname: "/follow/[id]", params: { id: e!.id, name: e!.name, tab: "today" } }) },
  ] },
  { title: "THEO DÕI", items: [
    { label: "Điểm danh, đón & vắng", icon: "calendar-outline", needsElder: true, go: (e) => router.push({ pathname: "/manage/[id]", params: { id: e!.id, name: e!.name } }) },
    { label: "Theo dõi sức khỏe", icon: "pulse-outline", needsElder: true, go: (e) => router.push({ pathname: "/follow/[id]", params: { id: e!.id, name: e!.name, tab: "vitals" } }) },
    { label: "Đánh giá dịch vụ", icon: "star-outline", needsElder: true, go: (e) => router.push({ pathname: "/feedback", params: { id: e!.id } }) },
  ] },
  { title: "DỊCH VỤ", items: [
    { label: "Gói dịch vụ", icon: "pricetags-outline", go: () => router.navigate("/family/packages") },
    { label: "Dịch vụ của tôi", icon: "briefcase-outline", go: () => router.push("/my-services") },
    { label: "Dịch vụ bổ sung", icon: "add-circle-outline", go: () => router.push("/addons") },
  ] },
  { title: "TÀI CHÍNH & TÀI KHOẢN", items: [
    { label: "Hóa đơn & chi phí", icon: "document-text-outline", go: () => router.push("/invoices") },
    { label: "Đổi mật khẩu", icon: "lock-closed-outline", go: () => router.push("/password") },
  ] },
];

const STAFF_GROUPS: { title: string; items: Item[] }[] = [
  { title: "CÔNG VIỆC HÔM NAY", items: [
    { label: "Cụ hôm nay", icon: "people-outline", go: () => router.navigate("/staff/elderly") },
    { label: "Ghi nhanh hôm nay", icon: "checkbox-outline", go: () => router.push("/quick-log") },
    { label: "Thuốc hôm nay", icon: "medkit-outline", go: () => router.navigate("/staff/medication") },
  ] },
  { title: "VẬT TƯ & LỊCH", items: [
    { label: "Vật tư y tế", icon: "cube-outline", go: () => router.push("/supplies") },
    { label: "Lịch & đơn nghỉ", icon: "calendar-outline", go: () => router.push("/schedule") },
    { label: "Nghỉ đột xuất", icon: "person-remove-outline", go: () => router.push("/cover") },
  ] },
  { title: "TÀI KHOẢN", items: [
    { label: "Tài khoản của tôi", icon: "person-circle-outline", go: () => router.navigate("/staff/me") },
    { label: "Đổi mật khẩu", icon: "lock-closed-outline", go: () => router.push("/password") },
  ] },
];

/** Ngăn menu ☰ trượt từ trái, liệt kê đủ các trang của Gia đình (thay cho 3 tab dưới) */
export function FamilyDrawer() {
  const { user, logout } = useAuth();
  const { open, setOpen } = useFamilyMenu();
  const { top, bottom } = useSafeAreaInsets();
  const [elder, setElder] = useState<{ id: string; name: string } | undefined>();
  useEffect(() => {
    if (!open || !user || user.roles.includes("Staff")) return;
    familyApi.elderly().then((l) => setElder(l[0] ? { id: String(l[0].elderlyId), name: l[0].fullName } : undefined)).catch(() => undefined);
  }, [open, user]);
  if (!user) return null;
  const groups = user.roles.includes("Staff") ? STAFF_GROUPS : GROUPS;
  const run = (it: Item) => { setOpen(false); setTimeout(() => it.go(elder), 60); };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        <View style={{ width: 290, maxWidth: "85%", backgroundColor: "#fff", paddingTop: top + 8, paddingBottom: bottom }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderColor: colors.line }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: FAMILY_GREEN, alignItems: "center", justifyContent: "center" }}><Ionicons name="sunny-outline" size={20} color="#fff" /></View>
            <View><Text style={{ fontSize: 16, fontWeight: "800", color: "#2f5c48" }}>DayCare</Text><Text style={{ fontSize: 10, letterSpacing: 1, color: colors.muted }}>CHĂM SÓC BAN NGÀY</Text></View>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
            {groups.map((g) => (
              <View key={g.title}>
                <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.8, color: "#2f5c48", paddingTop: 16, paddingBottom: 6, paddingHorizontal: 6 }}>{g.title}</Text>
                {g.items.filter((it) => !it.needsElder || elder).map((it) => (
                  <Pressable key={it.label} accessibilityRole="button" onPress={() => run(it)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, paddingHorizontal: 8, borderRadius: 10, backgroundColor: pressed ? "#f1f5f9" : "transparent" })}>
                    <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: "#eef2f6", alignItems: "center", justifyContent: "center" }}><Ionicons name={it.icon} size={17} color={FAMILY_GREEN} /></View>
                    <Text style={{ fontSize: 14.5, fontWeight: "500", color: colors.text }}>{it.label}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
            <Pressable accessibilityRole="button" onPress={() => { setOpen(false); void logout(); }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 8, marginTop: 14 }}>
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
              <Text style={{ fontSize: 14.5, fontWeight: "700", color: colors.danger }}>Đăng xuất</Text>
            </Pressable>
          </ScrollView>
        </View>
        <Pressable accessibilityLabel="Đóng menu" style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.5)" }} onPress={() => setOpen(false)} />
      </View>
    </Modal>
  );
}
