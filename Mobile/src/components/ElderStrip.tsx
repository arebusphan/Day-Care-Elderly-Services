import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, colors } from "@/components/ui";
import { staffApi } from "@/lib/services";

type Person = { id: number; name: string };

/** Dải cụ đang có mặt trong ca: chạm để chuyển sang care log của cụ khác */
export function ElderStrip({ currentId }: { currentId: number }) {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    Promise.all([staffApi.myGroup(), staffApi.attendance()])
      .then(([g, a]) => {
        const present = new Set(a.filter((x) => x.checkInAt && !x.checkOutAt).map((x) => x.elderlyId));
        setPeople(g.elderlyList.filter((e) => present.has(e.elderlyId) || e.elderlyId === currentId).map((e) => ({ id: e.elderlyId, name: e.fullName })));
      })
      .catch(() => undefined);
  }, [currentId]);
  if (people.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 8 }} contentContainerStyle={{ gap: 8 }}>
      {people.map((p) => {
        const on = p.id === currentId;
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Cụ ${p.name}`} disabled={on}
            onPress={() => router.setParams({ id: String(p.id), name: p.name })} style={{ alignItems: "center", width: 56 }}>
            <View style={{ borderWidth: 2, borderColor: on ? colors.primary : "transparent", borderRadius: 999, padding: 2 }}>
              <Avatar name={p.name} size={34} />
            </View>
            <Text numberOfLines={1} style={{ fontSize: 11, marginTop: 2, fontWeight: on ? "700" : "500", color: on ? colors.primaryDark : colors.muted }}>
              {p.name.trim().split(/\s+/).pop()}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
