import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { colors } from "@/components/ui";

const TABS = [
  { href: "/staff/elderly", title: "Cụ hôm nay", icon: "people", active: true },
  { href: "/staff/medication", title: "Thuốc", icon: "medkit-outline", active: false },
  { href: "/staff/me", title: "Tôi", icon: "person-circle-outline", active: false },
] as const;

/** Thanh dưới cho màn mở đè lên tab (Chăm sóc), giống thanh tab của Staff */
export function StaffBottomBar() {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: "row", backgroundColor: "#fff", borderTopWidth: 1, borderColor: colors.line, height: 66 + (Platform.OS === "ios" ? 12 : bottom), paddingTop: 8 }}>
      {TABS.map((t) => {
        const color = t.active ? colors.primary : colors.faint;
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.title} accessibilityState={{ selected: t.active }} onPress={() => router.dismissTo(t.href)} style={{ flex: 1, alignItems: "center" }}>
            <View style={{ position: "absolute", top: -8, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: t.active ? colors.primary : "transparent" }} />
            <Ionicons name={t.icon} color={color} size={23} style={{ marginBottom: 4 }} />
            <Text style={{ fontSize: 11, fontWeight: "600", color }}>{t.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
