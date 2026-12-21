import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useSegments } from "expo-router";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { colors } from "@/components/ui";
import { useAuth } from "@/lib/auth";

const TABS = [
  { key: "home", href: "/family", title: "Tổng quan", icon: "home" },
  { key: "packages", href: "/family/packages", title: "Dịch vụ", icon: "pricetags" },
  { key: "me", href: "/family/me", title: "Tôi", icon: "person-circle" },
] as const;

/** Màn con của Gia đình → tab được tô sáng (màn chat không có thanh vì còn ô nhập tin) */
const SCREENS: Record<string, (typeof TABS)[number]["key"]> = {
  follow: "home", manage: "home", profile: "home", "family-messages": "home",
  addons: "packages", "my-services": "packages", register: "packages",
  "family-elderly": "me", invoices: "me", feedback: "me", notifications: "me", password: "me",
};

/** Thanh dưới cho màn mở đè lên tab, giống thanh tab của Gia đình */
export function FamilyBottomBar() {
  const { user } = useAuth();
  const first = useSegments()[0] as string | undefined;
  const { bottom } = useSafeAreaInsets();
  const active = first ? SCREENS[first] : undefined;
  if (!active || !user || user.roles.includes("Staff")) return null;
  return (
    <View style={{ flexDirection: "row", backgroundColor: "#fff", borderTopWidth: 1, borderColor: colors.line, height: 66 + (Platform.OS === "ios" ? 12 : bottom), paddingTop: 8 }}>
      {TABS.map((t) => {
        const on = t.key === active;
        const color = on ? colors.primary : colors.faint;
        return (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.title} accessibilityState={{ selected: on }} onPress={() => router.dismissTo(t.href)} style={{ flex: 1, alignItems: "center" }}>
            <View style={{ position: "absolute", top: -8, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: on ? colors.primary : "transparent" }} />
            <Ionicons name={on ? t.icon : `${t.icon}-outline`} color={color} size={23} style={{ marginBottom: 4 }} />
            <Text style={{ fontSize: 11, fontWeight: "600", color }}>{t.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
