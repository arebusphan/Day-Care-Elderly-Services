import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { FAMILY_GREEN } from "@/components/FamilyDrawer";
import { colors } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { familyApi } from "@/lib/services";

type Key = "home" | "attendance" | "health" | "services" | "elders" | "meds" | "supplies" | "schedule" | "quick";
type IconName = React.ComponentProps<typeof Ionicons>["name"];
const TABS: { key: Key; title: string; icon: IconName }[] = [
  { key: "home", title: "Trang chủ", icon: "home" },
  { key: "attendance", title: "Điểm danh", icon: "calendar" },
  { key: "health", title: "Sức khỏe", icon: "pulse" },
  { key: "services", title: "Dịch vụ", icon: "pricetags" },
];

const STAFF_TABS: { key: Key; title: string; icon: IconName }[] = [
  { key: "elders", title: "Cụ hôm nay", icon: "people" },
  { key: "quick", title: "Ghi nhanh", icon: "checkbox" },
  { key: "meds", title: "Thuốc", icon: "medkit" },
  { key: "supplies", title: "Vật tư", icon: "cube" },
  { key: "schedule", title: "Lịch", icon: "calendar" },
];
const STAFF_SCREENS: Record<string, Key | null> = {
  staff: null, care: "elders", elder: "elders", medication: "meds", "quick-log": "quick", supplies: "supplies", schedule: "schedule", "staff-messages": null, notifications: null, password: null,
};

/** Màn của Gia đình → mục được tô sáng (màn chat không có thanh vì còn ô nhập tin) */
const SCREENS: Record<string, Key | null> = {
  family: "home", manage: "attendance", follow: "health", addons: "services", "my-services": "services", register: "services",
  profile: null, "family-elderly": null, "family-messages": null, invoices: null, feedback: null, notifications: null, password: null,
};

/** Thanh tab dưới của Gia đình: Trang chủ, Điểm danh, Sức khỏe, Dịch vụ (các trang còn lại nằm trong menu ☰) */
export function FamilyBottomBar() {
  const { user } = useAuth();
  const segments = useSegments() as string[];
  const first = segments[0];
  const { bottom } = useSafeAreaInsets();
  const [elder, setElder] = useState<{ id: string; name: string } | undefined>();
  const isStaff = !!user?.roles.includes("Staff");
  const isFamily = !!user && !isStaff;
  useEffect(() => {
    if (!isFamily) return;
    familyApi.elderly().then((l) => setElder(l[0] ? { id: String(l[0].elderlyId), name: l[0].fullName } : undefined)).catch(() => undefined);
  }, [isFamily]);
  const map = isStaff ? STAFF_SCREENS : SCREENS;
  if (!user || !first || !(first in map)) return null;
  const active: Key | null = isStaff ? (first === "staff" ? (segments[1] === "medication" ? "meds" : segments[1] === "elderly" ? "elders" : null) : map[first]) : first === "family" ? (segments[1] === "packages" ? "services" : segments[1] === "me" ? null : "home") : SCREENS[first];
  const go = (k: Key) => {
    if (k === "elders") router.dismissTo("/staff/elderly");
    else if (k === "meds") router.dismissTo("/staff/medication");
    else if (k === "quick") router.navigate("/quick-log");
    else if (k === "supplies") router.navigate("/supplies");
    else if (k === "schedule") router.navigate("/schedule");
    else if (k === "home") router.dismissTo("/family");
    else if (k === "services") router.dismissTo("/family/packages");
    else if (!elder) router.push("/family-elderly");
    else if (k === "attendance") router.push({ pathname: "/manage/[id]", params: { id: elder.id, name: elder.name } });
    else router.push({ pathname: "/follow/[id]", params: { id: elder.id, name: elder.name, tab: "vitals" } });
  };
  return (
    <View style={{ flexDirection: "row", backgroundColor: "#fff", borderTopWidth: 1, borderColor: colors.line, height: 62 + (Platform.OS === "ios" ? 12 : bottom), paddingTop: 8 }}>
      {(isStaff ? STAFF_TABS : TABS).map((t) => {
        const on = t.key === active;
        const color = on ? FAMILY_GREEN : colors.faint;
        return (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.title} accessibilityState={{ selected: on }} onPress={() => go(t.key)} style={{ flex: 1, alignItems: "center" }}>
            <View style={{ position: "absolute", top: -8, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: on ? FAMILY_GREEN : "transparent" }} />
            <Ionicons name={on ? t.icon : (`${t.icon}-outline` as IconName)} color={color} size={23} style={{ marginBottom: 3 }} />
            <Text style={{ fontSize: 11, fontWeight: "600", color }}>{t.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
