import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, Badge, Button, Card, colors, Empty, Loading, Notice, s, type Tone } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import type { ElderlyProfile, FamilyOverview, MemberStatus } from "@/lib/types2";

const statusBadge: Record<MemberStatus, [string, Tone]> = { Present: ["Đang có mặt", "green"], Left: ["Đã về", "teal"], NotArrived: ["Chưa đến", "gray"], Absent: ["Vắng hôm nay", "gray"] };

/** Gia đình › Người thân (bản Figma): thẻ mỗi cụ (trạng thái hôm nay, tuổi · giới tính, gói) + 3 nút */
export default function FamilyElderlyList() {
  const [people, setPeople] = useState<ElderlyProfile[] | null>(null);
  const [overview, setOverview] = useState<FamilyOverview | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [p, o] = await Promise.all([familyMoreApi.profiles(), familyMoreApi.overview().catch(() => null)]);
      setPeople(p); setOverview(o); setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được hồ sơ người thân."); setPeople([]); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(["attendance"], load);

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      {people === null ? <Loading /> : people.length === 0 ? <Empty text="Chưa có hồ sơ người thân." /> : people.map((p) => {
        const params = { id: String(p.elderlyId), name: p.fullName };
        const m = overview?.members.find((x) => x.elderlyId === p.elderlyId);
        const pkg = m?.packages[0];
        const st = m ? statusBadge[m.status] : null;
        return (
          <Card key={p.elderlyId}>
            <View style={[s.row, { gap: 12, alignItems: "flex-start" }]}>
              <Avatar name={p.fullName} size={52} />
              <View style={{ flex: 1 }}>
                <View style={[s.row, { justifyContent: "space-between" }]}>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text, flex: 1 }} numberOfLines={1}>Cụ {p.fullName}</Text>
                  {st && <Badge text={st[0]} tone={st[1]} />}
                </View>
                <Text style={[s.muted, { marginTop: 4 }]}>{[p.age ? `${p.age} tuổi` : null, p.gender, p.relationship].filter(Boolean).join(" · ")}</Text>
                <View style={{ marginTop: 8 }}><Badge text={pkg ? `Gói ${pkg.packageName}` : "Chưa đăng ký gói"} tone={pkg ? "teal" : "orange"} /></View>
              </View>
            </View>
            <View style={[s.row, { marginTop: 12 }]}>
              <Button small variant="soft" icon="pulse-outline" title="Theo dõi" onPress={() => router.push({ pathname: "/follow/[id]", params })} style={{ flex: 1, paddingHorizontal: 6 }} />
              <Button small variant="outline" icon="person-outline" title="Hồ sơ" onPress={() => router.push({ pathname: "/profile/[id]", params: { id: params.id } })} style={{ flex: 1, paddingHorizontal: 6 }} />
              <Button small variant="outline" icon="calendar-outline" title="Đón & vắng" onPress={() => router.push({ pathname: "/manage/[id]", params })} style={{ flex: 1, paddingHorizontal: 6 }} />
            </View>
            <Button small icon="pricetags-outline" title={pkg ? "Đăng ký thêm dịch vụ" : "Đăng ký dịch vụ"} onPress={() => router.push({ pathname: "/family/packages", params: { elderlyId: params.id, name: p.fullName } })} style={{ marginTop: 8 }} />
          </Card>
        );
      })}
      <Button title="Thêm người thân" icon="add" onPress={() => router.push({ pathname: "/profile/[id]", params: { id: "new" } })} style={{ paddingVertical: 13 }} />
    </ScrollView>
  );
}
