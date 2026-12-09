import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Badge, Button, Card, Chips, colors, Empty, Loading, Notice, s, toneColors, type Tone } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import { money, type ServicePackage } from "@/lib/types2";

const HEADER_TONES: Tone[] = ["teal", "blue", "violet", "orange", "red"];

/** Gia đình › Danh sách gói dịch vụ: đầu thẻ màu, giá ngày + 2 giá tháng, dịch vụ bao gồm */
export default function Packages() {
  // Mở từ thẻ người thân: biết đang đăng ký cho cụ nào
  const { elderlyId, name } = useLocalSearchParams<{ elderlyId?: string; name?: string }>();
  const [list, setList] = useState<ServicePackage[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [using, setUsing] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    familyMoreApi.overview().then((o) => setUsing(new Set(o.members.filter((m) => !elderlyId || String(m.elderlyId) === elderlyId).flatMap((m) => m.packages.map((x) => x.packageName))))).catch(() => undefined);
    try { setList((await familyMoreApi.packages()).filter((p) => p.isActive)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được gói dịch vụ."); setList([]); }
  }, [elderlyId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      {!!elderlyId && (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.primaryTint, borderColor: "#99f6e4" }}>
          <Ionicons name="person-circle-outline" size={26} color={colors.primaryDark} />
          <View style={{ flex: 1 }}>
            <Text style={s.muted}>Đang đăng ký dịch vụ cho</Text>
            <Text style={{ fontSize: 15.5, fontWeight: "800", color: colors.primaryDark }} numberOfLines={1}>Cụ {name}</Text>
          </View>
          <Pressable onPress={() => router.setParams({ elderlyId: undefined, name: undefined })} hitSlop={8}><Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>Đổi</Text></Pressable>
        </Card>
      )}
      <View style={[s.row, { marginBottom: 12 }]}>
        <Button small variant="outline" icon="albums-outline" title="Dịch vụ của tôi" onPress={() => router.push("/my-services")} style={{ flex: 1 }} />
        <Button small variant="soft" icon="medkit-outline" title="Dịch vụ bổ sung" onPress={() => router.push("/addons")} style={{ flex: 1 }} />
      </View>
      {!!list?.length && <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: "Tất cả" }, ...list.map((p) => ({ value: String(p.packageId), label: p.packageName }))]} />}
      {list === null ? <Loading /> : list.length === 0 ? <Empty text="Chưa có gói dịch vụ." /> : list.map((p, idx) => {
        if (filter !== "all" && filter !== String(p.packageId)) return null;
        const key = String(p.packageId);
        const full = p.availableSlots <= 0;
        const [bg, fg] = toneColors[HEADER_TONES[idx % HEADER_TONES.length]];
        const services = p.includedServices.length ? p.includedServices : p.highlights;
        const expanded = open === key;
        return (
          <Card key={key} style={{ padding: 0, overflow: "hidden" }}>
            <View style={{ backgroundColor: bg, paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: fg }}>Gói {p.packageName}</Text>
                {!!p.targetAudience && <Text style={{ fontSize: 12.5, color: fg, opacity: 0.85, marginTop: 3 }} numberOfLines={expanded ? undefined : 2}>{p.targetAudience}</Text>}
              </View>
              {using.has(p.packageName) ? <Badge text="Đang dùng" tone="green" /> : full ? <Badge text="Hết chỗ" tone="red" /> : null}
            </View>
            <View style={{ padding: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: "800", color: colors.text }}>{money(p.pricePerDay)}<Text style={{ fontSize: 14, fontWeight: "400", color: colors.muted }}> / ngày</Text></Text>
              {!full && <Text style={[s.muted, { marginTop: 2 }]}>Còn {p.availableSlots}/{p.totalSlots} chỗ</Text>}
              <View style={[s.row, { marginTop: 8 }]}>
                <View style={{ flex: 1, backgroundColor: "#f8fafc", borderRadius: 10, padding: 10 }}><Text style={s.muted}>Tháng 3 buổi/tuần</Text><Text style={{ fontWeight: "700", color: colors.text }}>{money(p.priceMonth3Days)}</Text></View>
                <View style={{ flex: 1, backgroundColor: "#f8fafc", borderRadius: 10, padding: 10 }}><Text style={s.muted}>Tháng cả tuần</Text><Text style={{ fontWeight: "700", color: colors.text }}>{money(p.priceMonthFullWeek)}</Text></View>
              </View>
              {services.length > 0 && <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 12 }}>Dịch vụ bao gồm</Text>}
              {(expanded ? services : services.slice(0, 3)).map((h) => (
                <View key={h} style={[s.row, { marginTop: 5, alignItems: "flex-start" }]}>
                  <Ionicons name="checkmark" size={16} color={colors.primary} style={{ marginTop: 1 }} />
                  <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>{h}</Text>
                </View>
              ))}
              {expanded && !!p.description && <Text style={[s.muted, { marginTop: 8 }]}>{p.description}</Text>}
              {expanded && !!p.pricingNote && <Text style={[s.muted, { marginTop: 6 }]}>{p.pricingNote}</Text>}
              {(services.length > 3 || !!p.description) && (
                <Pressable onPress={() => setOpen(expanded ? null : key)} hitSlop={6}>
                  <Text style={{ color: colors.primaryDark, fontWeight: "600", fontSize: 13, marginTop: 8 }}>{expanded ? "Thu gọn" : "Xem chi tiết"}</Text>
                </Pressable>
              )}
              <Button title="Đăng ký" disabled={full} onPress={() => router.push({ pathname: "/register", params: { packageId: key, ...(elderlyId ? { elderlyId, name } : {}) } })} style={{ marginTop: 12 }} />
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}
