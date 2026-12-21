import { Pressable, View } from "react-native";
import { Text } from "@/components/AppText";

/** Hàng nút lọc, mỗi trạng thái một màu (đang chọn thì tô đậm) */
export function ColorFilter<T extends string>({ items, value, onChange }: {
  items: { value: T; label: string; color: string; soft: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
      {items.map((it) => {
        const on = value === it.value;
        return (
          <Pressable key={it.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(it.value)}
            style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 999, backgroundColor: on ? it.color : it.soft }}>
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700", color: on ? "#fff" : it.color }}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
