import { goBack } from "@/lib/nav";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { Text } from "@/components/AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Calendar, DateField } from "@/components/DatePicker";
import { Button, Card, Chips, colors, Empty, KeyValue, Loading, Notice, s, Segments } from "@/components/ui";
import { addDays, datesIn, daysInMonth, dayLabelVN, dowOf, fmtVN, monthEnd, parseIso, toIso, todayVN } from "@/lib/dates";
import { familyMoreApi } from "@/lib/services2";
import { money, type ElderlyProfile, type RegistrationResult, type ServicePackage } from "@/lib/types2";
import { familyExtraApi } from "@/lib/services3";
import { addOnQuantity, type AddService, type PayOSResult } from "@/lib/types3";

type RegType = "monthly" | "daily";
type Pattern = "all" | "mwf" | "tts";
type Step = 2 | 3 | 4 | 5;
const patternDays: Record<Pattern, number[]> = { all: [1, 2, 3, 4, 5], mwf: [1, 3, 5], tts: [2, 4, 6] };
const patternLabels: Record<Pattern, string> = { all: "5 ngày/tuần (T2–T6)", mwf: "T2 · T4 · T6", tts: "T3 · T5 · T7" };
/** Cùng 5 bước như web: 1 chọn gói (màn danh sách) → 2 dịch vụ bổ sung → 3 hình thức → 4 phòng → 5 xác nhận */
const STEPS = ["Chọn gói", "Dịch vụ bổ sung", "Hình thức đăng ký", "Chọn phòng", "Xác nhận & thanh toán"];
const firstOpenDay = () => { const t = todayVN(); return dowOf(t) === 0 ? addDays(t, 1) : t; };

/** Cùng công thức với BE PackagePricing (server kiểm tra lại tổng tiền, lệch là từ chối):
 *  - theo ngày: giá/ngày × số ngày
 *  - theo tháng: giá tháng chuẩn × số buổi đã chọn / số buổi chuẩn của lịch đó trong tháng bắt đầu
 *  - phụ phí hỗ trợ (chỉ gói Cơ bản) 75.000đ và phòng 1–2 người 60.000đ tính theo từng buổi */
function quote(pkg: ServicePackage, elderly: ElderlyProfile, type: RegType, pattern: Pattern, days: number, room: "large" | "small", start: string) {
  const basic = pkg.packageName.toLowerCase().includes("cơ bản");
  const support = basic && (elderly.mobilityStatus === "Support" || elderly.mobilityStatus === "Cần hỗ trợ");
  const small = room === "small" && !pkg.endOfLifeRoomIncluded;
  let packagePrice = pkg.pricePerDay * days;
  if (type === "monthly") {
    const [y, m] = parseIso(start);
    const standard = datesIn(toIso(y, m, 1), toIso(y, m, daysInMonth(y, m)), patternDays[pattern]).length || (pattern === "all" ? 20 : 12);
    packagePrice = Math.round(((pattern === "all" ? pkg.priceMonthFullWeek : pkg.priceMonth3Days) * days) / standard);
  }
  return { packagePrice, supportSurcharge: support ? 75000 * days : 0, roomSurcharge: small ? 60000 * days : 0 };
}

/** Gia đình › Đăng ký gói dịch vụ cho người thân (giống luồng 5 bước trên web) */
export default function Register() {
  const { packageId, elderlyId: presetId } = useLocalSearchParams<{ packageId: string; elderlyId?: string }>();
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  const [people, setPeople] = useState<ElderlyProfile[] | null>(null);
  const [addServices, setAddServices] = useState<AddService[]>([]);
  const [addIds, setAddIds] = useState<number[]>([]);
  const [step, setStep] = useState<Step>(2);
  const [elderlyId, setElderlyId] = useState("");
  const [type, setType] = useState<RegType>("monthly");
  const [pattern, setPattern] = useState<Pattern>("all");
  const [start, setStart] = useState(firstOpenDay());
  const [picked, setPicked] = useState<string[]>([]);
  const [room, setRoom] = useState<"large" | "small">("large");
  const [policy, setPolicy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const [error, setError] = useState("");
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [step]);

  useEffect(() => {
    Promise.all([familyMoreApi.packages(), familyMoreApi.profiles()]).then(([pk, pr]) => {
      setPkg(pk.find((p) => String(p.packageId) === packageId) ?? null);
      const active = pr.filter((p) => p.isActive !== false);
      setPeople(active);
      const preset = active.find((p) => String(p.elderlyId) === presetId) ?? active[0];
      if (preset) setElderlyId(String(preset.elderlyId));
    }).catch((err) => { setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); setPeople([]); });
    familyExtraApi.addServices().then(setAddServices).catch(() => setAddServices([]));
  }, [packageId, presetId]);

  const elderly = people?.find((p) => String(p.elderlyId) === elderlyId) ?? null;
  const end = type === "monthly" ? monthEnd(start) : picked[picked.length - 1] ?? "";
  const dates = useMemo(() => (type === "monthly" ? datesIn(start, monthEnd(start), patternDays[pattern]) : [...picked].sort()), [type, start, pattern, picked]);
  const q = pkg && elderly && dates.length > 0 ? quote(pkg, elderly, type, pattern, dates.length, room, start) : null;
  const pkgTotal = q ? q.packagePrice + q.supportSurcharge + q.roomSurcharge : 0;
  const addLines = addIds.map((id) => addServices.find((x) => x.addServiceId === id)).filter((x): x is AddService => !!x)
    .map((sv) => { const qty = addOnQuantity(sv, dates.length); return { sv, qty, amount: sv.priceAmount * qty }; });
  const addTotal = addLines.reduce((sum, l) => sum + l.amount, 0);
  const total = pkgTotal + addTotal;
  const isSupport = elderly?.mobilityStatus === "Support" || elderly?.mobilityStatus === "Cần hỗ trợ";
  const endOfLife = !!pkg?.endOfLifeRoomIncluded;

  const goStep = (n: Step) => { setError(""); setStep(n); };
  const next = () => {
    if (step === 3) setRoom(endOfLife ? "small" : "large");
    if (step === 5) return;
    goStep((step + 1) as Step);
  };
  const back = () => (step === 2 ? goBack("/family/packages") : goStep((step - 1) as Step));

  const body = () => ({
    packageId: String(pkg!.packageId), elderlyId: elderly!.elderlyId, registrationType: type,
    monthlyPattern: type === "monthly" ? pattern : undefined, startDate: dates[0] ?? start, endDate: type === "monthly" ? end : dates[dates.length - 1],
    roomType: room, totalDays: dates.length, ...q!, totalAmount: total, additionalServiceIds: addIds, selectedDates: dates, cancellationPolicyAccepted: policy,
  });
  const submit = async () => {
    if (!pkg || !elderly || !q) return;
    setSaving(true); setError("");
    try {
      const r = await familyMoreApi.register({ ...body(), paymentMethod: "Thanh toán demo (test)" });
      setResult(r);
    } catch (err) { setError(err instanceof Error ? err.message : "Không đăng ký được."); }
    finally { setSaving(false); }
  };

  // ── PayOS: tạo link → mở trang thanh toán → hỏi trạng thái mỗi 3 giây (giống web) ──
  const [payos, setPayos] = useState<PayOSResult | null>(null);
  const [payState, setPayState] = useState<"pending" | "failed" | "expired" | null>(null);
  const [checking, setChecking] = useState(false);
  const payWithPayOS = async () => {
    if (!pkg || !elderly || !q) return;
    setSaving(true); setError("");
    try {
      const r = await familyExtraApi.createPayOS({ ...body(), paymentMethod: "Chuyển khoản QR (PayOS)" });
      setPayos(r); setPayState("pending");
      void Linking.openURL(r.checkoutUrl).catch(() => undefined);
    } catch (err) { setError(err instanceof Error ? err.message : "Không tạo được liên kết thanh toán PayOS."); }
    finally { setSaving(false); }
  };
  const checkPayOS = useCallback(async (manual = false) => {
    if (!payos) return;
    if (manual) { setChecking(true); setError(""); }
    try {
      const st = await familyExtraApi.payOSStatus(payos.orderCode);
      const v = (st.status || "").toUpperCase();
      if (v === "PAID") { setPayState(null); setResult({ registrationCode: st.registrationCode || payos.registrationCode, invoiceNo: st.invoiceNo || payos.invoiceNo, totalAmount: st.totalAmount || payos.amount, status: "paid" }); }
      else if (v === "CANCELLED") setPayState("failed");
      else if (v === "EXPIRED") setPayState("expired");
      else if (manual) setError("Hệ thống chưa ghi nhận thanh toán. Hoàn tất chuyển khoản hoặc đợi vài giây rồi thử lại.");
    } catch (err) { if (manual) setError(err instanceof Error ? err.message : "Không kiểm tra được thanh toán."); }
    finally { if (manual) setChecking(false); }
  }, [payos]);
  useEffect(() => {
    if (payState !== "pending") return;
    const t = setInterval(() => void checkPayOS(), 3000);
    return () => clearInterval(t);
  }, [payState, checkPayOS]);
  const cancelPayOS = async () => {
    if (payos) await familyExtraApi.cancelPayOS(payos.orderCode).catch(() => undefined);
    setPayState("failed");
  };

  if (people === null) return <Loading />;
  if (payos && payState) return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {!!error && <Notice text={error} tone="error" />}
      <Card style={{ alignItems: "center", paddingVertical: 24 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: payState === "pending" ? colors.primaryTint : "#fff1f2", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={payState === "pending" ? "qr-code-outline" : "close"} size={32} color={payState === "pending" ? colors.primary : colors.danger} />
        </View>
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text, marginTop: 12 }}>
          {payState === "pending" ? "Đang chờ thanh toán" : payState === "expired" ? "Liên kết đã hết hạn" : "Đã hủy thanh toán"}
        </Text>
        <Text style={[s.muted, { marginTop: 4, textAlign: "center" }]}>
          {payState === "pending" ? "Quét QR hoặc chuyển khoản trên trang PayOS. App tự cập nhật khi nhận được tiền." : "Đăng ký chưa được thanh toán. Bạn có thể đăng ký lại."}
        </Text>
        <View style={{ alignSelf: "stretch", marginTop: 16 }}>
          <KeyValue label="Mã đăng ký" value={payos.registrationCode} />
          <KeyValue label="Số tiền" value={money(payos.amount)} />
          <KeyValue label="Nội dung CK" value={payos.description} />
          <KeyValue label="Tài khoản" value={`${payos.accountNumber} · ${payos.accountName}`} last />
        </View>
      </Card>
      {payState === "pending" ? (
        <>
          <Button title="Mở trang thanh toán PayOS" icon="open-outline" onPress={() => void Linking.openURL(payos.checkoutUrl)} style={{ marginBottom: 10 }} />
          <Button title="Tôi đã chuyển khoản" variant="soft" icon="refresh" loading={checking} onPress={() => void checkPayOS(true)} style={{ marginBottom: 10 }} />
          <Button title="Hủy thanh toán" variant="dangerOutline" onPress={() => void cancelPayOS()} />
        </>
      ) : (
        <Button title="Đăng ký lại" onPress={() => { setPayos(null); setPayState(null); setError(""); }} />
      )}
    </ScrollView>
  );
  if (!pkg) return <View style={{ padding: 16 }}>{!!error && <Notice text={error} tone="error" />}<Empty text="Không tìm thấy gói dịch vụ." /></View>;
  if (result) return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Card style={{ alignItems: "center", paddingVertical: 24 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.okSoft, alignItems: "center", justifyContent: "center" }}><Ionicons name="checkmark" size={34} color={colors.ok} /></View>
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text, marginTop: 12 }}>Đăng ký thành công</Text>
        <Text style={[s.muted, { marginTop: 4 }]}>Gói {pkg.packageName} · Cụ {elderly?.fullName}</Text>
        <View style={{ alignSelf: "stretch", marginTop: 16 }}>
          <KeyValue label="Mã đăng ký" value={result.registrationCode} />
          <KeyValue label="Hóa đơn" value={result.invoiceNo} />
          <KeyValue label="Tổng tiền" value={money(result.totalAmount)} last />
        </View>
      </Card>
      <Button title="Xem hóa đơn" onPress={() => router.replace("/invoices")} style={{ marginBottom: 10 }} />
      <Button title="Về danh sách gói" variant="outline" onPress={() => goBack("/family/packages")} />
    </ScrollView>
  );

  const radio = (value: "large" | "small", title: string, sub: string, badge: string, disabled = false) => {
    const on = room === value;
    return (
      <Pressable key={value} disabled={disabled} onPress={() => setRoom(value)} style={[s.row, { gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryTint : "#fff", marginBottom: 8, opacity: disabled ? 0.45 : 1 }]}>
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? colors.primary : "#cbd5e1", backgroundColor: "#fff" }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{title}</Text>
          <Text style={s.muted}>{sub}</Text>
        </View>
        <Text style={{ fontSize: 12, fontWeight: "700", color: badge.startsWith("+") ? colors.warn : colors.ok }}>{badge}</Text>
      </Pressable>
    );
  };

  const scheduleText = type === "monthly" ? `Theo tháng (${patternLabels[pattern]})` : `Theo ngày (${dates.length} ngày)`;
  const canNext = step === 3 ? !!elderly && dates.length > 0 : true;
  return (
    <>
      <Stack.Screen options={{
        headerTitle: () => (
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }} numberOfLines={1}>Đăng ký gói {pkg.packageName}</Text>
            <Text style={{ fontSize: 12, fontWeight: "500", color: colors.muted }}>{money(pkg.pricePerDay)} / ngày</Text>
          </View>
        ),
      }} />
      {/* Thanh bước giống web: 1 ✓ 2 3 4 5 */}
      <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingVertical: 10 }}>
        <View style={[s.row, { justifyContent: "center", gap: 4 }]}>
          {STEPS.map((_, i) => {
            const n = i + 1; const done = n < step; const now = n === step;
            return (
              <View key={n} style={[s.row, { gap: 4 }]}>
                <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: now ? colors.primary : done ? "#22c55e" : "#e2e8f0" }}>
                  {done ? <Ionicons name="checkmark" size={15} color="#fff" /> : <Text style={{ fontSize: 12.5, fontWeight: "700", color: now ? "#fff" : colors.muted }}>{n}</Text>}
                </View>
                {n < STEPS.length && <View style={{ width: 18, height: 2, backgroundColor: done ? "#4ade80" : "#e2e8f0" }} />}
              </View>
            );
          })}
        </View>
        <Text style={{ textAlign: "center", marginTop: 6, fontSize: 13.5, fontWeight: "700", color: colors.primaryDark }}>Bước {step}: {STEPS[step - 1]}</Text>
        {!!elderly && <Text style={{ textAlign: "center", marginTop: 2, fontSize: 13, color: colors.muted }}>Đăng ký cho <Text style={{ fontWeight: "800", color: colors.text }}>Cụ {elderly.fullName}</Text></Text>}
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {!!error && <Notice text={error} tone="error" />}
        {people.length === 0 ? <Empty text="Hãy thêm hồ sơ người thân trước khi đăng ký." /> : (
          <>
            {step === 2 && (
              <>
                <Text style={[s.muted, { marginBottom: 12, fontSize: 13.5, lineHeight: 19 }]}>
                  Chọn một hoặc nhiều dịch vụ dùng cùng gói {pkg.packageName}. Giá được cộng theo số ngày/lượt đăng ký ở bước sau; bạn cũng có thể bỏ qua.
                </Text>
                <Pressable onPress={() => router.push("/addons")} hitSlop={6} style={{ marginBottom: 12 }}>
                  <Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13.5 }}>Xem chi tiết các dịch vụ bổ sung →</Text>
                </Pressable>
                {addServices.length === 0 && <Empty text="Chưa tải được danh mục dịch vụ bổ sung. Bạn có thể bỏ qua bước này." />}
                {addServices.map((sv) => {
                  const on = addIds.includes(sv.addServiceId);
                  return (
                    <Pressable key={sv.addServiceId} onPress={() => setAddIds(on ? addIds.filter((x) => x !== sv.addServiceId) : [...addIds, sv.addServiceId])}
                      style={[s.row, { gap: 12, alignItems: "flex-start", padding: 14, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryTint : "#fff", marginBottom: 10 }]}>
                      <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? colors.primary : colors.faint} style={{ marginTop: 1 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>{sv.serviceName}</Text>
                        <Text style={[s.muted, { marginTop: 3, fontSize: 12.5, lineHeight: 18 }]}>{sv.description}</Text>
                        <Text style={{ marginTop: 6, fontWeight: "800", color: colors.primaryDark, fontSize: 14 }}>{money(sv.priceAmount)} / {sv.priceUnit.replace(/^mỗi /, "")}</Text>
                      </View>
                    </Pressable>
                  );
                })}
                {addIds.length > 0 && <Notice tone="info" icon="information-circle-outline" text={`Đã chọn ${addIds.length} dịch vụ. Chi phí dự kiến được cộng ở bước xác nhận.`} />}
              </>
            )}

            {step === 3 && (
              <>
                <Text style={s.label}>Người thân sẽ sử dụng gói</Text>
                <Chips value={elderlyId} onChange={setElderlyId} options={people.map((p) => ({ value: String(p.elderlyId), label: `Cụ ${p.fullName}` }))} />
                {elderly && pkg.packageName.toLowerCase().includes("cơ bản") && isSupport && <Notice tone="warn" text="Gói Cơ bản có phụ phí hỗ trợ tăng cường cho người cần hỗ trợ di chuyển." />}
                <Text style={s.label}>Hình thức</Text>
                <Segments value={type} onChange={setType} items={[{ value: "monthly", label: "Theo tháng" }, { value: "daily", label: "Theo ngày" }]} />
                <View style={{ height: 12 }} />
                {type === "monthly" ? (
                  <>
                    <Text style={s.label}>Cụ đến những ngày nào trong tuần?</Text>
                    <Chips value={pattern} onChange={setPattern} options={(Object.keys(patternLabels) as Pattern[]).map((p) => ({ value: p, label: patternLabels[p] }))} />
                    <DateField label="Ngày bắt đầu" value={start} onChange={setStart} minDate={todayVN()} disableSunday />
                    <Card style={{ backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }}>
                      <Text style={{ color: "#166534", fontSize: 14 }}><Text style={{ fontWeight: "700" }}>Từ:</Text> {fmtVN(start)}  <Text style={{ fontWeight: "700" }}>đến:</Text> {fmtVN(end)}</Text>
                      <Text style={{ color: "#15803d", marginTop: 3, fontSize: 14 }}>Tổng <Text style={{ fontWeight: "700" }}>{dates.length} ngày</Text> đến trung tâm</Text>
                    </Card>
                  </>
                ) : (
                  <>
                    <Text style={s.label}>Chọn từng ngày (bấm vào ngày trên lịch)</Text>
                    <Card>
                      <Calendar selected={picked} minDate={todayVN()} disableSunday onPick={(d) => setPicked(picked.includes(d) ? picked.filter((x) => x !== d) : [...picked, d].sort())} />
                    </Card>
                    <Card style={{ backgroundColor: "#eff6ff", borderColor: "#bfdbfe" }}>
                      <Text style={{ color: "#1e40af", fontSize: 14 }}>Đã chọn <Text style={{ fontWeight: "700" }}>{picked.length} ngày</Text></Text>
                      {picked.length > 0 && <Text style={[s.muted, { marginTop: 4 }]}>{[...picked].sort().map(dayLabelVN).join(" · ")}</Text>}
                      {picked.length >= 20 && <Text style={{ color: colors.warn, marginTop: 6, fontSize: 13, fontWeight: "600" }}>Gợi ý: Đăng ký theo tháng sẽ tiết kiệm hơn so với chọn từng ngày.</Text>}
                    </Card>
                  </>
                )}
              </>
            )}

            {step === 4 && (
              <>
                <Text style={[s.muted, { marginBottom: 12, fontSize: 13.5 }]}>Gói {pkg.packageName} · {scheduleText}</Text>
                <Text style={s.label}>Lựa chọn không gian nghỉ trưa</Text>
                {radio("large", "Khu nghỉ trưa chung", "Không gian sinh hoạt và nghỉ trưa chung, có nhân viên theo dõi ban ngày.", "Đã gồm trong gói", endOfLife)}
                {radio("small", "Khu nghỉ trưa yên tĩnh (phòng 1–2 người)", "Không gian yên tĩnh, phù hợp người cần nghỉ ngơi riêng.", endOfLife ? "Đã gồm trọn gói" : `+ ${money(60000)} / buổi`)}
              </>
            )}

            {step === 5 && (
              <>
                <Card>
                  <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15, marginBottom: 6 }}>Thông tin đăng ký</Text>
                  <KeyValue label="Gói dịch vụ" value={pkg.packageName} />
                  <KeyValue label="Người thân" value={`Cụ ${elderly?.fullName ?? ""}`} />
                  <KeyValue label="Hình thức" value={scheduleText} />
                  <KeyValue label="Khoảng ngày" value={type === "monthly" ? `${fmtVN(start)} – ${fmtVN(end)}` : `${fmtVN(dates[0])} – ${fmtVN(dates[dates.length - 1])}`} />
                  <KeyValue label="Số ngày" value={`${dates.length} ngày`} />
                  <KeyValue label="Không gian nghỉ" value={room === "large" ? "Khu nghỉ trưa chung" : "Khu nghỉ trưa yên tĩnh"} last />
                </Card>
                <Card>
                  <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15, marginBottom: 6 }}>Chi tiết thanh toán</Text>
                  {q ? (
                    <>
                      <KeyValue label={`Giá gói ${pkg.packageName}`} value={money(q.packagePrice)} />
                      {q.supportSurcharge > 0 && <KeyValue label="Phụ phí hỗ trợ tăng cường" value={`+ ${money(q.supportSurcharge)}`} />}
                      {q.roomSurcharge > 0 && <KeyValue label="Phụ phí khu nghỉ trưa yên tĩnh" value={`+ ${money(q.roomSurcharge)}`} />}
                      {room === "small" && endOfLife && <KeyValue label="Khu nghỉ trưa yên tĩnh" value="Đã gồm" />}
                      {addLines.map((l) => <KeyValue key={l.sv.addServiceId} label={`${l.sv.serviceName} (${money(l.sv.priceAmount)} × ${l.qty})`} value={`+ ${money(l.amount)}`} />)}
                      <KeyValue label="TỔNG CỘNG" value={<Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryDark }}>{money(total)}</Text>} last />
                      <Text style={[s.muted, { marginTop: 6 }]}>Ngày vắng không được hoàn tiền.</Text>
                    </>
                  ) : <Text style={s.muted}>Quay lại bước 3 để chọn ngày.</Text>}
                </Card>
                <Pressable onPress={() => setPolicy(!policy)} style={[s.row, { gap: 10, alignItems: "flex-start", marginBottom: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: "#fde68a", backgroundColor: "#fffbeb" }]}>
                  <Ionicons name={policy ? "checkbox" : "square-outline"} size={22} color={policy ? colors.primary : colors.faint} />
                  <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.text }}>
                    <Text style={{ fontWeight: "700" }}>Tôi đã đọc chính sách hủy và hoàn phí.</Text> Hủy trước giờ phục vụ kế tiếp ít nhất 24 giờ: hoàn phần phí của các lượt chưa dùng. Hủy trong 24 giờ: trung tâm giữ 50% phí của lượt kế tiếp; các lượt chưa bắt đầu còn lại được hoàn theo tỷ lệ. Lượt đã bắt đầu được tính là đã sử dụng.
                  </Text>
                </Pressable>
                <Button title="Thanh toán demo (test)" variant="outline" icon="flask-outline" disabled={!policy || !q} loading={saving} onPress={() => void submit()} />
              </>
            )}
          </>
        )}
      </ScrollView>
      {people.length > 0 && (
        <View style={[s.row, { gap: 10, backgroundColor: "#fff", borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 + insets.bottom }]}>
          <Button title="Quay lại" variant="outline" onPress={back} style={{ flex: 1 }} />
          {step === 5
            ? <Button title="Thanh toán PayOS" icon="qr-code-outline" disabled={!policy || !q} onPress={() => void payWithPayOS()} loading={saving} style={{ flex: 2 }} />
            : <Button title={step === 2 ? (addIds.length ? "Tiếp tục với dịch vụ đã chọn" : "Bỏ qua, tiếp tục") : "Tiếp tục"} disabled={!canNext} onPress={next} style={{ flex: 2 }} />}
        </View>
      )}
    </>
  );
}
