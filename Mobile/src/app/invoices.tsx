import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { LinearGradient } from "expo-linear-gradient";
import { Badge, Card, Chips, colors, Empty, KeyValue, Loading, Notice, s } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import { money, type Invoice } from "@/lib/types2";

const statusText: Record<string, string> = { paid: "Đã thanh toán", pending: "Chờ thanh toán", refunded: "Đã hoàn", cancelled: "Đã hủy", expired: "Hết hạn" };
const refundText: Record<string, string> = { Pending: "Chờ hoàn tiền", Completed: "Đã hoàn tiền", Processing: "Đang hoàn tiền" };
type Filter = "all" | Invoice["status"];

/** Gia đình › Hóa đơn & chi phí: thẻ tổng xanh ngọc, lọc theo trạng thái, bấm thẻ để xem chi tiết */
export default function Invoices() {
  const [list, setList] = useState<Invoice[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setList(await familyMoreApi.invoices()); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được hóa đơn."); setList([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const all = list ?? [];
  const year = new Date().getFullYear();
  const inYear = (i: Invoice) => { const m = i.createdAt.match(/(\d{4})/); return !m || Number(m[1]) === year; };
  const paid = all.filter((i) => i.status === "paid" && inYear(i)).reduce((sum, i) => sum + i.totalAmount, 0);
  const pending = all.filter((i) => i.status === "pending").length;
  const shown = all.filter((i) => filter === "all" || i.status === filter);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      <LinearGradient colors={["#0f766e", "#14b8a6"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, padding: 18, marginBottom: 12, overflow: "hidden" }}>
        <View style={{ position: "absolute", right: -30, top: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(255,255,255,0.1)" }} />
        <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 13 }}>Tổng đã thanh toán năm {year}</Text>
        <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 4 }}>{money(paid)}</Text>
        <View style={[s.row, { marginTop: 12, gap: 8 }]}>
          <View style={{ backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}>{all.length} hóa đơn</Text></View>
          {pending > 0 && <Badge text={`${pending} chờ thanh toán`} tone="orange" />}
        </View>
      </LinearGradient>
      <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: "Tất cả" }, { value: "pending", label: "Chờ thanh toán" }, { value: "paid", label: "Đã thanh toán" }]} />
      {list === null ? <Loading /> : shown.length === 0 ? <Empty text="Chưa có hóa đơn." /> : shown.map((i) => (
        <Pressable key={i.id} onPress={() => setOpen(open === i.id ? null : i.id)}>
          <Card>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={{ fontWeight: "700", fontSize: 15, color: colors.text, flex: 1 }}>{i.id}</Text>
              <Badge text={statusText[i.status.toLowerCase()] ?? i.status} tone={i.status === "paid" ? "green" : i.status === "pending" ? "orange" : "gray"} />
            </View>
            <Text style={[s.muted, { marginTop: 2 }]}>Cụ {i.elderlyName} · {i.packageName} – {i.serviceTypeLabel}</Text>
            <View style={[s.row, { justifyContent: "space-between", marginTop: 8 }]}>
              <View style={[s.row, { gap: 4 }]}><Ionicons name="calendar-outline" size={14} color={colors.muted} /><Text style={s.muted}>{i.createdAt}</Text></View>
              <Text style={{ fontWeight: "800", fontSize: 16, color: colors.text }}>{money(i.totalAmount)}</Text>
            </View>
            {open === i.id && (
              <View style={{ marginTop: 10, borderTopWidth: 1, borderColor: colors.border, paddingTop: 4 }}>
                <KeyValue label="Mã đăng ký" value={i.registrationCode} />
                {!!i.invoiceVatNo && <KeyValue label="Số HĐ VAT" value={i.invoiceVatNo} />}
                <KeyValue label="Phòng" value={i.roomTypeLabel} />
                <KeyValue label="Số ngày" value={String(i.totalDays)} />
                {!!i.datesDescription && <KeyValue label="Thời gian" value={i.datesDescription} />}
                <KeyValue label="Giá gói" value={money(i.packagePrice)} />
                {i.supportSurcharge > 0 && <KeyValue label="Phụ phí hỗ trợ" value={money(i.supportSurcharge)} />}
                {i.roomSurcharge > 0 && <KeyValue label="Phụ phí phòng nhỏ" value={money(i.roomSurcharge)} />}
                {!!i.refundStatus && i.refundStatus !== "None" && <KeyValue label={refundText[i.refundStatus] ?? "Hoàn tiền"} value={money(i.refundAmount ?? 0)} />}
                {!!i.cancellationFeeAmount && <KeyValue label="Phí hủy" value={money(i.cancellationFeeAmount)} />}
                <KeyValue label="Thanh toán" value={i.paymentMethod} last />
              </View>
            )}
          </Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
