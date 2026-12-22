import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { LinearGradient } from "expo-linear-gradient";
import { Badge, Button, Card, Chips, colors, Empty, Field, KeyValue, Loading, Notice, s, Segments } from "@/components/ui";
import { familyApi } from "@/lib/services";
import type { AddonCharge } from "@/lib/types";
import { familyMoreApi } from "@/lib/services2";
import { familyExtraApi } from "@/lib/services3";
import { money, type Invoice } from "@/lib/types2";
import type { CancellationQuote } from "@/lib/types3";

const when = (v?: string) => (v ? new Date(v).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "—");

const statusText: Record<string, string> = { paid: "Đã thanh toán", pending: "Chờ thanh toán", refunded: "Đã hoàn", cancelled: "Đã hủy", expired: "Hết hạn" };
const refundText: Record<string, string> = { Pending: "Chờ hoàn tiền", Completed: "Đã hoàn tiền", Processing: "Đang hoàn tiền" };
type Filter = "all" | Invoice["status"];

/** Gia đình › Hóa đơn & chi phí: thẻ tổng xanh ngọc, lọc theo trạng thái, bấm thẻ để xem chi tiết */
export default function Invoices() {
  const [list, setList] = useState<Invoice[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelling, setCancelling] = useState<Invoice | null>(null);
  const [view, setView] = useState<"package" | "addon">("package");
  const [charges, setCharges] = useState<AddonCharge[] | null>(null);
  const [chargeError, setChargeError] = useState("");
  const load = useCallback(async () => {
    familyApi.addonCharges().then((r) => { setCharges(r ?? []); setChargeError(""); })
      .catch((err) => { setCharges([]); setChargeError(err instanceof Error ? err.message : "Không tải được phí dịch vụ."); });
    try { setList(await familyMoreApi.invoices()); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được hóa đơn."); setList([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["health"], load);

  const all = list ?? [];
  const year = new Date().getFullYear();
  const inYear = (i: Invoice) => { const m = i.createdAt.match(/(\d{4})/); return !m || Number(m[1]) === year; };
  const paid = all.filter((i) => i.status === "paid" && inYear(i)).reduce((sum, i) => sum + i.totalAmount, 0);
  const pending = all.filter((i) => i.status === "pending").length;
  const shown = all.filter((i) => filter === "all" || i.status === filter);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      {!!notice && <Notice text={notice} />}
      <CancelModal invoice={cancelling} onClose={() => setCancelling(null)} onDone={(msg) => { setCancelling(null); setNotice(msg); void load(); }} />
      <Segments value={view} onChange={setView} items={[{ value: "package", label: "Hóa đơn gói" }, { value: "addon", label: "Phí dịch vụ thêm" }]} />
      {view === "addon" ? <Charges list={charges} error={chargeError} /> : <>
      <LinearGradient colors={["#2f5c48", "#4f8b72"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, padding: 18, marginBottom: 12, overflow: "hidden" }}>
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
                {!!i.canCancel && !!i.registrationId && (
                  <Button small variant="dangerOutline" icon="close-circle-outline" title="Hủy gói & xem tiền hoàn" style={{ marginTop: 10 }} onPress={() => { setNotice(""); setCancelling(i); }} />
                )}
              </View>
            )}
          </Card>
        </Pressable>
      ))}
      </>}
    </ScrollView>
  );
}

/** Dịch vụ lẻ nhân viên đã ghi cho cụ: tổng còn chờ + từng khoản (gia đình chỉ xem) */
function Charges({ list, error }: { list: AddonCharge[] | null; error: string }) {
  if (list === null) return <Loading />;
  if (error) return <Notice text={error} tone="error" />;
  const waiting = list.filter((c) => c.paymentStatus !== "Paid").reduce((sum, c) => sum + c.amount, 0);
  return (
    <>
      <Card style={{ backgroundColor: "#fffbeb", borderColor: "#fde68a" }}>
        <Text style={{ fontSize: 12.5, color: "#92400e" }}>Còn chờ thanh toán</Text>
        <Text style={{ fontSize: 26, fontWeight: "800", color: "#78350f" }}>{money(waiting)}</Text>
        {waiting > 0 && <Text style={s.muted}>Thanh toán trực tiếp tại trung tâm</Text>}
      </Card>
      {list.length === 0 ? <Empty text="Chưa có dịch vụ bổ sung nào." /> : list.map((c) => {
        const paid = c.paymentStatus === "Paid";
        return (
          <Card key={c.careLogId}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={{ fontWeight: "700", fontSize: 14.5, color: colors.text, flex: 1 }}>{c.serviceName}</Text>
              <Text style={{ fontWeight: "800", fontSize: 15, color: colors.text }}>{money(c.amount)}</Text>
            </View>
            <View style={[s.row, { justifyContent: "space-between", marginTop: 6 }]}>
              <Text style={[s.muted, { flex: 1 }]}>Cụ {c.elderlyName} · {when(c.usedAt)}</Text>
              <Badge text={paid ? "Đã thanh toán" : "Chờ thanh toán"} tone={paid ? "green" : "orange"} />
            </View>
            {!!c.paymentNote && <Text style={[s.muted, { marginTop: 4 }]}>{c.paymentNote}</Text>}
          </Card>
        );
      })}
    </>
  );
}

/** Hủy gói: xem trước tiền hoàn theo chính sách (BE tính), có tiền hoàn thì nhập tài khoản nhận */
function CancelModal({ invoice, onClose, onDone }: { invoice: Invoice | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [quote, setQuote] = useState<CancellationQuote | null>(null);
  const [bank, setBank] = useState("");
  const [holder, setHolder] = useState("");
  const [account, setAccount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setQuote(null); setBank(""); setHolder(""); setAccount(""); setError("");
    if (!invoice?.registrationId) return;
    familyExtraApi.cancellationQuote(invoice.registrationId).then(setQuote)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tính được số tiền hoàn."));
  }, [invoice]);

  const submit = async () => {
    if (!invoice?.registrationId || !quote) return;
    const needBank = quote.refundAmount > 0;
    const acc = account.replace(/\s/g, "");
    if (needBank && (!bank.trim() || !holder.trim())) { setError("Nhập tên ngân hàng và chủ tài khoản nhận tiền hoàn."); return; }
    if (needBank && !/^\d{6,34}$/.test(acc)) { setError("Số tài khoản cần có từ 6 đến 34 chữ số."); return; }
    setSaving(true); setError("");
    try {
      const r = await familyExtraApi.cancelRegistration(invoice.registrationId, needBank ? { refundBankName: bank.trim(), refundAccountName: holder.trim(), refundAccountNumber: acc } : {});
      onDone(`${r.message} Số tiền hoàn: ${money(r.refundAmount)}.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Không thể hủy đăng ký."); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={!!invoice} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
        <ScrollView style={{ flexGrow: 0, maxHeight: "90%", backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24 }} contentContainerStyle={{ padding: 18, paddingTop: 10 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 12 }} />
          <View style={[s.row, { justifyContent: "space-between", marginBottom: 4 }]}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text, flex: 1 }}>Hủy đăng ký {invoice?.registrationCode}</Text>
            <Pressable onPress={onClose} hitSlop={8}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>
          </View>
          <Text style={[s.muted, { marginBottom: 12 }]}>Cụ {invoice?.elderlyName} · {invoice?.packageName}</Text>
          {!!error && <Notice text={error} tone="error" />}
          {!quote ? (error ? null : <Loading />) : (
            <>
              <KeyValue label="Tổng đã trả" value={money(quote.totalAmount)} />
              <KeyValue label="Lượt tiếp theo" value={quote.nextServiceAt ? when(quote.nextServiceAt) : "Không còn lượt sắp tới"} />
              <KeyValue label="Hạn hủy (trước 24 giờ)" value={quote.cancellationDeadline ? when(quote.cancellationDeadline) : "Không áp dụng"} />
              <KeyValue label="Phần đã sử dụng" value={money(quote.usedAmount)} />
              <KeyValue label="Phí giữ chỗ" value={money(quote.cancellationFeeAmount)} />
              <KeyValue label="Dự kiến hoàn" value={<Text style={{ fontSize: 17, fontWeight: "800", color: colors.primaryDark }}>{money(quote.refundAmount)}</Text>} last />
              {quote.isLateCancellation && <Notice tone="warn" text="Hủy trong vòng 24 giờ trước lượt kế tiếp: trung tâm giữ phí giữ chỗ." />}
              {!quote.canCancel ? <Notice tone="error" text="Đăng ký này không hủy được nữa." /> : (
                <>
                  {quote.refundAmount > 0 && (
                    <>
                      <Text style={[s.label, { marginTop: 8 }]}>Tài khoản nhận tiền hoàn</Text>
                      <Field label="Ngân hàng" value={bank} onChangeText={setBank} placeholder="VD: Vietcombank" />
                      <Field label="Chủ tài khoản" value={holder} onChangeText={setHolder} autoCapitalize="characters" />
                      <Field label="Số tài khoản" value={account} onChangeText={setAccount} keyboardType="number-pad" />
                    </>
                  )}
                  <Text style={[s.muted, { marginBottom: 12 }]}>Trung tâm sẽ chuyển khoản khoản hoàn và cập nhật trạng thái tại đây.</Text>
                  <View style={s.row}>
                    <Button title="Giữ gói" variant="outline" onPress={onClose} style={{ flex: 1 }} />
                    <Button title="Xác nhận hủy" variant="danger" onPress={() => void submit()} loading={saving} style={{ flex: 2 }} />
                  </View>
                </>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
