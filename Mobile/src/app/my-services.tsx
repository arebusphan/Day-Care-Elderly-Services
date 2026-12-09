import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Card, Chips, colors, Empty, IconTile, Loading, Notice, s, Section, type Tone } from "@/components/ui";
import { fmtVN } from "@/lib/dates";
import { familyExtraApi } from "@/lib/services3";
import { money } from "@/lib/types2";
import { shuttleDirectionLabels, shuttleStatus, type FamilyAddServiceRegistration, type FamilyPackageRegistration, type ShuttleRegistration } from "@/lib/types3";

type Filter = "all" | "packages" | "additional" | "transport";
const PACKAGE_STATUS: Record<string, [string, Tone]> = { Confirmed: ["Đang sử dụng", "teal"], Pending: ["Chờ thanh toán", "orange"], Cancelled: ["Đã hủy", "gray"] };
const ADD_STATUS: Record<string, [string, Tone]> = {
  Pending: ["Chờ trung tâm xác nhận", "orange"], Approved: ["Đã xác nhận", "teal"], Rejected: ["Trung tâm chưa thể phục vụ", "red"], Cancelled: ["Đã hủy", "gray"], Completed: ["Đã hoàn tất", "blue"],
};
const date = (v?: string | null) => (v ? fmtVN(v.slice(0, 10)) : "Chưa xác định");

/** Gia đình › Dịch vụ của tôi (giống web FamilyMyServicesView): gói đã mua, yêu cầu bổ sung, đăng ký đưa đón */
export default function MyServices() {
  const [packages, setPackages] = useState<FamilyPackageRegistration[]>([]);
  const [additional, setAdditional] = useState<FamilyAddServiceRegistration[]>([]);
  const [transport, setTransport] = useState<ShuttleRegistration[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState("");
  const [cancel, setCancel] = useState<FamilyAddServiceRegistration | null>(null);

  const load = useCallback(async () => {
    const [p, a, t] = await Promise.allSettled([familyExtraApi.myPackages(), familyExtraApi.addServiceRegistrations(), familyExtraApi.shuttle()]);
    const msgs: string[] = [];
    const msg = (r: PromiseRejectedResult, d: string) => (r.reason instanceof Error ? r.reason.message : d);
    if (p.status === "fulfilled") setPackages(p.value ?? []); else msgs.push(msg(p, "Không tải được các gói dịch vụ."));
    if (a.status === "fulfilled") setAdditional(a.value ?? []); else msgs.push(msg(a, "Không tải được dịch vụ bổ sung."));
    if (t.status === "fulfilled") setTransport(t.value ?? []); else msgs.push(msg(t, "Không tải được đăng ký đưa đón."));
    setErrors(msgs); setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const active = useMemo(() => ({
    packages: packages.filter((x) => x.status === "Confirmed").length,
    additional: additional.filter((x) => x.status === "Pending" || x.status === "Approved").length,
    transport: transport.filter((x) => x.status === "Pending" || x.status === "Approved").length,
  }), [packages, additional, transport]);
  const count = packages.length + additional.length + transport.length;
  const showP = filter === "all" || filter === "packages";
  const showA = filter === "all" || filter === "additional";
  const showT = filter === "all" || filter === "transport";

  const stat = (icon: React.ComponentProps<typeof Ionicons>["name"], tone: Tone, value: number, label: string) => (
    <View key={label} style={[s.card, { flex: 1, marginBottom: 0, padding: 10 }]}>
      <IconTile icon={icon} tone={tone} size={30} iconSize={16} />
      <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 4 }}>{value}</Text>
      <Text style={{ fontSize: 11.5, fontWeight: "600", color: colors.muted }}>{label}</Text>
    </View>
  );
  const owner = (name: string) => <Badge text={`Dành cho: ${name}`} tone="violet" />;

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        <Card style={{ backgroundColor: "#f0fdfa", borderColor: "#99f6e4" }}>
          <Text style={{ fontSize: 11.5, fontWeight: "800", color: colors.primaryDark, letterSpacing: 0.5 }}>KHÔNG GIAN GIA ĐÌNH</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 4 }}>Dịch vụ của tôi</Text>
          <Text style={[s.muted, { marginTop: 6, fontSize: 13.5, lineHeight: 19 }]}>Theo dõi gói đã mua và các yêu cầu dịch vụ. Mỗi dịch vụ đều hiển thị người thân được đăng ký.</Text>
          <View style={[s.row, { marginTop: 12 }]}>
            <Button small title="Mua gói dịch vụ" onPress={() => router.push("/family/packages")} style={{ flex: 1 }} />
            <Button small variant="outline" title="Dịch vụ bổ sung" onPress={() => router.push("/addons")} style={{ flex: 1 }} />
          </View>
        </Card>

        <View style={[s.row, { gap: 8, marginBottom: 12, alignItems: "stretch" }]}>
          {stat("pricetags-outline", "teal", active.packages, "Gói đang dùng")}
          {stat("time-outline", "orange", active.additional, "Bổ sung đang mở")}
          {stat("bus-outline", "blue", active.transport, "Đưa đón đang mở")}
        </View>

        <Chips value={filter} onChange={setFilter} options={[
          { value: "all", label: `Tất cả (${count})` }, { value: "packages", label: `Gói (${packages.length})` },
          { value: "additional", label: `Bổ sung (${additional.length})` }, { value: "transport", label: `Đưa đón (${transport.length})` },
        ]} />

        {!!notice && <Notice text={notice} />}
        {errors.map((e) => <Notice key={e} text={e} tone="error" />)}
        {loading && <Loading />}
        {!loading && count === 0 && errors.length === 0 && (
          <Card style={{ alignItems: "center", paddingVertical: 28 }}>
            <Ionicons name="pricetags-outline" size={30} color={colors.faint} />
            <Text style={{ fontWeight: "700", color: colors.text, marginTop: 8 }}>Chưa có dịch vụ nào</Text>
            <Text style={[s.muted, { marginTop: 4, textAlign: "center" }]}>Đăng ký gói hoặc gửi yêu cầu dịch vụ cho một hồ sơ người thân.</Text>
            <Button title="Chọn gói dịch vụ" onPress={() => router.push("/family/packages")} style={{ marginTop: 14 }} />
          </Card>
        )}

        {showP && packages.length > 0 && (
          <>
            <Section title="Gói dịch vụ" />
            {packages.map((it) => {
              const [label, tone] = PACKAGE_STATUS[it.status] ?? [it.status, "gray" as Tone];
              return (
                <Card key={it.registrationId}>
                  <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                    <View style={{ flex: 1, gap: 6 }}>
                      {owner(it.elderlyName)}
                      <Text style={{ fontSize: 16.5, fontWeight: "700", color: colors.text }}>{it.packageName}</Text>
                      <Text style={s.muted}>Mã đăng ký: {it.registrationCode}</Text>
                    </View>
                    <Badge text={label} tone={tone} />
                  </View>
                  <View style={{ borderTopWidth: 1, borderColor: "#f1f5f9", marginTop: 12, paddingTop: 10, gap: 6 }}>
                    <Text style={{ fontSize: 13.5, color: "#475569" }}>📅 {date(it.startDate)}{it.endDate ? ` – ${date(it.endDate)}` : " – Chưa có ngày kết thúc"}</Text>
                    <Text style={{ fontSize: 13.5, color: "#475569" }}>🔁 {it.registrationType === "monthly" ? "Theo tháng" : "Theo ngày"}</Text>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{money(it.totalAmount)}</Text>
                  </View>
                  {it.status === "Pending" && <Pressable onPress={() => router.push("/invoices")} hitSlop={6} style={{ marginTop: 8 }}><Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Xem thanh toán và hóa đơn</Text></Pressable>}
                </Card>
              );
            })}
          </>
        )}

        {showA && additional.length > 0 && (
          <>
            <Section title="Dịch vụ bổ sung" />
            {additional.map((it) => {
              const [label, tone] = ADD_STATUS[it.status] ?? [it.status, "gray" as Tone];
              return (
                <Card key={it.addServiceRegistrationId}>
                  <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                    <View style={{ flex: 1, gap: 4 }}>
                      {owner(it.elderlyName)}
                      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primaryDark, marginTop: 4 }}>{it.category}</Text>
                      <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>{it.serviceName}</Text>
                      <Text style={s.muted}>Gửi yêu cầu ngày {date(it.createdAt)}</Text>
                    </View>
                    <Badge text={label} tone={tone} />
                  </View>
                  {!!it.requestNote && <View style={{ backgroundColor: "#f8fafc", borderRadius: 12, padding: 10, marginTop: 10 }}><Text style={{ fontSize: 13, color: "#475569" }}><Text style={{ fontWeight: "700" }}>Ghi chú: </Text>{it.requestNote}</Text></View>}
                  {!!it.centerNote && <View style={{ backgroundColor: "#f0fdfa", borderRadius: 12, padding: 10, marginTop: 8 }}><Text style={{ fontSize: 13, color: "#134e4a" }}><Text style={{ fontWeight: "700" }}>Phản hồi trung tâm: </Text>{it.centerNote}</Text></View>}
                  {it.status === "Pending" && <Button small variant="dangerOutline" title="Hủy yêu cầu" onPress={() => setCancel(it)} style={{ marginTop: 10, alignSelf: "flex-start" }} />}
                </Card>
              );
            })}
          </>
        )}

        {showT && transport.length > 0 && (
          <>
            <Section title="Dịch vụ đưa đón" />
            {transport.map((it) => {
              const [label, tone] = shuttleStatus[it.status] ?? [it.status, "gray" as const];
              return (
                <Card key={it.registrationId}>
                  <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                    <View style={{ flex: 1, gap: 4 }}>
                      {owner(it.elderlyName)}
                      <Text style={{ fontSize: 15.5, fontWeight: "700", color: colors.text, marginTop: 4 }}>{shuttleDirectionLabels[it.direction]}</Text>
                      <Text style={{ fontSize: 13.5, color: "#475569" }}>{it.pickupAddress}</Text>
                      <Text style={s.muted}>Đăng ký ngày {date(it.createdAt)}</Text>
                    </View>
                    <Badge text={label} tone={tone} />
                  </View>
                  {!!it.reviewNote && <View style={{ backgroundColor: "#f8fafc", borderRadius: 12, padding: 10, marginTop: 10 }}><Text style={{ fontSize: 13, color: "#475569" }}>Phản hồi trung tâm: {it.reviewNote}</Text></View>}
                  <Pressable onPress={() => router.push({ pathname: "/manage/[id]", params: { id: String(it.elderlyId), name: it.elderlyName, tab: "shuttle" } })} hitSlop={6} style={{ marginTop: 8 }}>
                    <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Quản lý đăng ký đưa đón</Text>
                  </Pressable>
                </Card>
              );
            })}
          </>
        )}
        {!loading && count > 0 && showP && !packages.length && showA && !additional.length && showT && !transport.length && <Empty text="Không có mục nào." />}
      </ScrollView>

      <Sheet visible={!!cancel} title={`Hủy yêu cầu ${cancel?.serviceName ?? ""}?`} message={cancel ? `Yêu cầu cho cụ ${cancel.elderlyName} sẽ bị hủy.` : undefined} confirmText="Hủy yêu cầu" danger
        onCancel={() => setCancel(null)} onConfirm={async () => {
          if (!cancel) return;
          const updated = await familyExtraApi.cancelAddService(cancel.addServiceRegistrationId);
          setAdditional((items) => items.map((x) => x.addServiceRegistrationId === cancel.addServiceRegistrationId ? updated : x));
          setNotice("Đã hủy yêu cầu dịch vụ bổ sung."); setCancel(null);
        }} />
    </>
  );
}
