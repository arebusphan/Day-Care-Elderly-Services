import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { FAMILY_GREEN } from "@/components/FamilyDrawer";
import { Avatar, colors } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useFamilyMenu } from "@/lib/familyMenu";

/** Thanh đầu trắng của Gia đình: ☰ mở menu, logo, chuông thông báo (chấm đỏ khi chưa đọc), avatar → Tôi */
export function FamilyTopBar({ title, unread, back }: { title?: string; unread?: boolean; back?: boolean }) {
  const { user } = useAuth();
  const { setOpen } = useFamilyMenu();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: "#fff", paddingTop: top + 8, paddingBottom: 10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderColor: colors.line }}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => (router.canGoBack() ? router.back() : router.navigate("/family"))} style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: "#eef2f6", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Mở menu" onPress={() => setOpen(true)} style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: "#eef2f6", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="menu" size={22} color={colors.text} />
        </Pressable>
      )}
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
        {!back && <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: FAMILY_GREEN, alignItems: "center", justifyContent: "center" }}><Ionicons name="sunny-outline" size={16} color="#fff" /></View>}
        <Text style={{ fontSize: 16, fontWeight: "800", color: "#2f5c48" }} numberOfLines={1}>{title ?? "DayCare"}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Thông báo" onPress={() => router.push("/notifications")} style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: "#eef2f6", alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="notifications-outline" size={21} color={colors.text} />
        {!!unread && <View style={{ position: "absolute", top: 8, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.danger }} />}
      </Pressable>
      {back && (
        <Pressable accessibilityRole="button" accessibilityLabel="Mở menu" onPress={() => setOpen(true)} style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: "#eef2f6", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="menu" size={22} color={colors.text} />
        </Pressable>
      )}
      {!back && <Pressable accessibilityRole="button" accessibilityLabel="Tài khoản" onPress={() => router.navigate(user?.roles.includes("Staff") ? "/staff/me" : "/family/me")}>
        <Avatar name={user?.fullName ?? "?"} size={36} />
      </Pressable>}
    </View>
  );
}
