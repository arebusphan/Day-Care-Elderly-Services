import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { colors } from "@/components/ui";

/** Thanh đầu xanh của các màn Staff (chữ trắng) */
export const greenStackHeader = {
  headerStyle: { backgroundColor: colors.primaryDark },
  headerTintColor: "#fff",
  headerTitleStyle: { color: "#fff" },
} as const;

/** Khối đầu trang xanh: dòng phụ trên, tiêu đề, dòng phụ dưới, phần bên phải */
export function GreenHeader({ top, title, sub, right, safe = true, onPressTitle, children }: {
  top?: string; title: string; sub?: string; right?: ReactNode; safe?: boolean; onPressTitle?: () => void; children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.primaryDark, paddingHorizontal: 16, paddingTop: (safe ? insets.top : 0) + 12, paddingBottom: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable style={{ flex: 1 }} disabled={!onPressTitle} onPress={onPressTitle} accessibilityRole={onPressTitle ? "button" : undefined} accessibilityLabel={onPressTitle ? "Xem hồ sơ cụ" : undefined}>
          {!!top && <Text style={{ color: "#ccfbf1", fontSize: 12 }}>{top}</Text>}
          <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }} numberOfLines={1}>{title}</Text>
          {!!sub && <Text style={{ color: "#ccfbf1", fontSize: 12.5 }} numberOfLines={2}>{sub}</Text>}
        </Pressable>
        {right}
      </View>
      {children}
    </View>
  );
}
