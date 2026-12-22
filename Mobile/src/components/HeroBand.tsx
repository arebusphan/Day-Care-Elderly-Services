import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Text } from "@/components/AppText";
import { FAMILY_GREEN } from "@/components/FamilyDrawer";

/** Dải gradient xanh dưới thanh đầu: dòng nhỏ, tiêu đề, dòng phụ và phần thêm (chip…) */
export function HeroBand({ top, title, sub, children }: { top?: string; title: string; sub?: string; children?: ReactNode }) {
  return (
    <LinearGradient colors={["#4f8b72", FAMILY_GREEN, "#2c6a8a"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingHorizontal: 16, paddingVertical: 16 }}>
      {!!top && <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8 }}>{top.toUpperCase()}</Text>}
      <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800", marginTop: top ? 4 : 0 }} numberOfLines={1}>{title}</Text>
      {!!sub && <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 12.5, marginTop: 2 }} numberOfLines={2}>{sub}</Text>}
      {children ? <View style={{ marginTop: 10 }}>{children}</View> : null}
    </LinearGradient>
  );
}
