import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { GreenHeader } from "@/components/GreenHeader";
import { Badge, Button, Card, colors, Empty, IconTile, Loading, Notice, s, type Tone } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import { money, type ServicePackage } from "@/lib/types2";

const TONES: Tone[] = ["teal", "blue", "violet", "pink", "orange"];
const ICONS = ["sunny-outline", "walk-outline", "bulb-outline", "heart-outline", "medkit-outline"] as const;

/** Gia đình › Dịch vụ: mỗi gói 1 dòng, gói đang dùng lên đầu, chạm để xem chi tiết và đăng ký */
export default function Packages() {
  // Mở từ thẻ người thân: biết đang đăng ký cho cụ nào
  const { elderlyId, name } = useLocalSearchParams<{ elderlyId?: string; name?: string }>();
  const [list, setList] = useState<ServicePackage[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [using, setUsing] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    familyMoreApi.overview().then((o) => setUsing(new Set(o.members.filter((m) => !elderlyId || String(m.elderlyId) === elderlyId).flatMap((m) => m.packages.map((x) => x.packageName))))).catch(() => undefined);
    try { setList((await familyMoreApi.packages()).filter((p) => p.isActive)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được gói dịch vụ."); setList([]); }
  }, [elderlyId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // Gói đang dùng lên đầu; màu và icon giữ theo thứ tự gốc
  const rows = (list ?? []).map((p, idx) => ({ p, idx })).sort((x, y) => Number(using.has(y.p.packageName)) - Number(using.has(x.p.packageName)));
  const seg = (label: string, on: boolean, onPress?: () => void) => (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 10, backgroundColor: on ? colors.primaryDark : "transparent" }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: on ? "#fff" : colors.text }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <GreenHeader title="Dịch vụ" sub={elderlyId ? `Đang đăng ký cho cụ ${name}` : undefined}
        right={elderlyId ? <Pressable onPress={() => router.setParams({ elderlyId: undefined, name: undefined })} hitSlop={8}><Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>Đổi</Text></Pressable> : undefined} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 90 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        <Card style={{ flexDirection: "row", gap: 4, padding: 4 }}>
          {seg("Gói", true)}
          {seg("Dịch vụ thêm", false, () => router.push("/addons"))}
          {seg("Của tôi", false, () => router.push("/my-services"))}
        </Card>
        {list === null ? <Loading /> : list.length === 0 ? <Empty text="Chưa có gói dịch vụ." /> : rows.map(({ p, idx }) => {
          const key = String(p.packageId);
          const full = p.availableSlots <= 0;
          const inUse = using.has(p.packageName);
          const services = p.includedServices.length ? p.includedServices : p.highlights;
          const expanded = open === key;
          return (
            <Card key={key} style={inUse ? { borderWidth: 1.5, borderColor: colors.primary } : undefined}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : key)} style={[s.row, { gap: 12 }]}>
                <IconTile icon={ICONS[idx % ICONS.length]} tone={TONES[idx % TONES.length]} size={42} iconSize={21} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15.5, fontWeight: "700", color: colors.text }}>Gói {p.packageName}</Text>
                  <Text style={[s.muted, { marginTop: 2 }]}>{money(p.pricePerDay)} / ngày</Text>
                </View>
                {inUse ? <Badge text="Đang dùng" tone="green" /> : full ? <Badge text="Hết chỗ" tone="red" /> : null}
                <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.faint} />
              </Pressable>
              {expanded && (
                <View style={{ marginTop: 12 }}>
                  {!!p.targetAudience && <Text style={s.muted}>{p.targetAudience}</Text>}
                  {!full && <Text style={[s.muted, { marginTop: 4 }]}>Còn {p.availableSlots}/{p.totalSlots} chỗ</Text>}
                  <View style={[s.row, { marginTop: 8 }]}>
                    <View style={{ flex: 1, backgroundColor: "#f8fafc", borderRadius: 10, padding: 10 }}><Text style={s.muted}>Tháng 3 buổi/tuần</Text><Text style={{ fontWeight: "700", color: colors.text }}>{money(p.priceMonth3Days)}</Text></View>
                    <View style={{ flex: 1, backgroundColor: "#f8fafc", borderRadius: 10, padding: 10 }}><Text style={s.muted}>Tháng cả tuần</Text><Text style={{ fontWeight: "700", color: colors.text }}>{money(p.priceMonthFullWeek)}</Text></View>
                  </View>
                  {services.map((x) => (
                    <View key={x} style={[s.row, { marginTop: 6, alignItems: "flex-start" }]}>
                      <Ionicons name="checkmark" size={16} color={colors.primary} style={{ marginTop: 1 }} />
                      <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>{x}</Text>
                    </View>
                  ))}
                  {!!p.description && <Text style={[s.muted, { marginTop: 8 }]}>{p.description}</Text>}
                  {!!p.pricingNote && <Text style={[s.muted, { marginTop: 6 }]}>{p.pricingNote}</Text>}
                  <Button title="Đăng ký" disabled={full} onPress={() => router.push({ pathname: "/register", params: { packageId: key, ...(elderlyId ? { elderlyId, name } : {}) } })} style={{ marginTop: 12 }} />
                </View>
              )}
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}
