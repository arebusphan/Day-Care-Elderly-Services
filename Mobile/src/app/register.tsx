import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, Chips, colors, Empty, KeyValue, Loading, Notice, s, Segments } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import { money, type ElderlyProfile, type RegistrationResult, type ServicePackage } from "@/lib/types2";

type RegType = "monthly" | "daily";
type Pattern = "all" | "mwf" | "tts";
const patternDays: Record<Pattern, number[]> = { all: [1, 2, 3, 4, 5], mwf: [1, 3, 5], tts: [2, 4, 6] };
const patternLabels: Record<Pattern, string> = { all: "5 ngày/tuần (T2–T6)", mwf: "T2 · T4 · T6", tts: "T3 · T5 · T7" };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (v: string) => new Date(`${v}T00:00:00`);
const dayLabel = (v: string) => parse(v).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });
const upcoming = (n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); return d; }).filter((d) => d.getDay() !== 0).map(iso);
const monthEnd = (start: string) => { const e = parse(start); e.setMonth(e.getMonth() + 1); e.setDate(e.getDate() - 1); return iso(e); };
const datesIn = (start: string, end: string, days: number[]) => {
  const out: string[] = []; const d = parse(start); const last = parse(end);
  while (d <= last) { if (days.includes(d.getDay())) out.push(iso(d)); d.setDate(d.getDate() + 1); }
  return out;
};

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
    const s = parse(start);
    const first = iso(new Date(s.getFullYear(), s.getMonth(), 1)), last = iso(new Date(s.getFullYear(), s.getMonth() + 1, 0));
    const standard = datesIn(first, last, patternDays[pattern]).length || (pattern === "all" ? 20 : 12);
    packagePrice = Math.round(((pattern === "all" ? pkg.priceMonthFullWeek : pkg.priceMonth3Days) * days) / standard);
  }
  return { packagePrice, supportSurcharge: support ? 75000 * days : 0, roomSurcharge: small ? 60000 * days : 0 };
}

/** Gia đình › Đăng ký gói dịch vụ cho người thân */
export default function Register() {
  const { packageId } = useLocalSearchParams<{ packageId: string }>();
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  const [people, setPeople] = useState<ElderlyProfile[] | null>(null);
  const [elderlyId, setElderlyId] = useState("");
  const [type, setType] = useState<RegType>("monthly");
  const [pattern, setPattern] = useState<Pattern>("all");
  const [start, setStart] = useState(upcoming(7)[0]);
  const [picked, setPicked] = useState<string[]>([]);
  const [room, setRoom] = useState<"large" | "small">("large");
  const [confirm, setConfirm] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const [error, setError] = useState("");
  const insets = useSafeAreaInsets();

  useEffect(() => {
    Promise.all([familyMoreApi.packages(), familyMoreApi.profiles()]).then(([pk, pr]) => {
      setPkg(pk.find((p) => String(p.packageId) === packageId) ?? null);
      const active = pr.filter((p) => p.isActive !== false);
      setPeople(active); if (active.length > 0) setElderlyId(String(active[0].elderlyId));
    }).catch((err) => { setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); setPeople([]); });
  }, [packageId]);

  const elderly = people?.find((p) => String(p.elderlyId) === elderlyId) ?? null;
  const end = type === "monthly" ? monthEnd(start) : picked[picked.length - 1] ?? "";
  const dates = useMemo(() => (type === "monthly" ? datesIn(start, monthEnd(start), patternDays[pattern]) : [...picked].sort()), [type, start, pattern, picked]);
  const q = pkg && elderly && dates.length > 0 ? quote(pkg, elderly, type, pattern, dates.length, room, start) : null;
  const total = q ? q.packagePrice + q.supportSurcharge + q.roomSurcharge : 0;

  const submit = async () => {
    if (!pkg || !elderly || !q) return;
    setSaving(true); setError("");
    try {
      const r = await familyMoreApi.register({
        packageId: String(pkg.packageId), elderlyId: elderly.elderlyId, registrationType: type,
        monthlyPattern: type === "monthly" ? pattern : undefined, startDate: dates[0] ?? start, endDate: type === "monthly" ? end : dates[dates.length - 1],
        roomType: room, totalDays: dates.length, ...q, totalAmount: total, selectedDates: dates, paymentMethod: "Thanh toán demo (test)", cancellationPolicyAccepted: policy,
      });
      setResult(r); setConfirm(false);
    } catch (err) { setError(err instanceof Error ? err.message : "Không đăng ký được."); setConfirm(false); }
    finally { setSaving(false); }
  };

  if (people === null) return <Loading />;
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
      <Button title="Về danh sách gói" variant="outline" onPress={() => router.back()} />
    </ScrollView>
  );

  const radio = (value: "large" | "small", title: string, sub: string) => {
    const on = room === value;
    return (
      <Pressable key={value} onPress={() => setRoom(value)} style={[s.row, { gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryTint : "#fff", marginBottom: 8 }]}>
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? colors.primary : "#cbd5e1", backgroundColor: "#fff" }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{title}</Text>
          <Text style={s.muted}>{sub}</Text>
        </View>
      </Pressable>
    );
  };
  const endOfLife = pkg.endOfLifeRoomIncluded;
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
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        {!!error && <Notice text={error} tone="error" />}
        {people.length === 0 ? <Empty text="Hãy thêm hồ sơ người thân trước khi đăng ký." /> : (
          <>
            <Text style={s.label}>Người thân</Text>
            <Chips value={elderlyId} onChange={setElderlyId} options={people.map((p) => ({ value: String(p.elderlyId), label: `Cụ ${p.fullName}` }))} />
            <Text style={s.label}>Hình thức</Text>
            <Segments value={type} onChange={setType} items={[{ value: "monthly", label: "Theo tháng" }, { value: "daily", label: "Theo ngày" }]} />
            <View style={{ height: 12 }} />
            {type === "monthly" ? (
              <>
                <Text style={s.label}>Lịch đến</Text>
                <Chips value={pattern} onChange={setPattern} options={(Object.keys(patternLabels) as Pattern[]).map((p) => ({ value: p, label: patternLabels[p] }))} />
                <Text style={s.label}>Ngày bắt đầu</Text>
                <Chips value={start} onChange={setStart} options={upcoming(14).map((d) => ({ value: d, label: dayLabel(d) }))} />
                <Text style={[s.muted, { marginBottom: 12 }]}>Từ {dayLabel(start)} đến {dayLabel(end)} · {dates.length} buổi</Text>
              </>
            ) : (
              <>
                <Text style={s.label}>Chọn ngày (không gồm Chủ nhật)</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {upcoming(21).map((d) => {
                    const on = picked.includes(d);
                    return (
                      <Pressable key={d} onPress={() => setPicked(on ? picked.filter((x) => x !== d) : [...picked, d].sort())}
                        style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "#fff" }}>
                        <Text style={{ color: on ? "#fff" : colors.text, fontSize: 13, fontWeight: "600" }}>{dayLabel(d)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[s.muted, { marginTop: 8, marginBottom: 12 }]}>Đã chọn {picked.length} ngày</Text>
              </>
            )}
            <Text style={s.label}>Phòng nghỉ trưa</Text>
            {radio("large", "Phòng chung", "Đã gồm trong gói")}
            {radio("small", "Phòng 1–2 người", endOfLife ? "Đã gồm trong gói" : `+ ${money(60000)} / buổi`)}
            <Card style={{ marginTop: 8 }}>
              {q ? (
                <>
                  <KeyValue label={type === "monthly" ? `${patternLabels[pattern]} · ${dates.length} buổi` : `${dates.length} ngày lẻ`} value={money(q.packagePrice)} />
                  {q.supportSurcharge > 0 && <KeyValue label="Phụ phí cần hỗ trợ" value={money(q.supportSurcharge)} />}
                  <KeyValue label="Phòng nghỉ trưa" value={money(q.roomSurcharge)} />
                  <KeyValue label="Tổng" value={<Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryDark }}>{money(total)}</Text>} last />
                  <Text style={[s.muted, { marginTop: 6 }]}>Ngày vắng không được hoàn tiền.</Text>
                </>
              ) : <Text style={s.muted}>Chọn ngày để xem chi phí.</Text>}
            </Card>
            <Pressable onPress={() => setPolicy(!policy)} style={[s.row, { gap: 10, alignItems: "flex-start", marginBottom: 12 }]}>
              <Ionicons name={policy ? "checkbox" : "square-outline"} size={22} color={policy ? colors.primary : colors.faint} />
              <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.text }}>
                <Text style={{ fontWeight: "700" }}>Tôi đã đọc chính sách hủy và hoàn phí.</Text> Hủy trước buổi kế tiếp ít nhất 24 giờ: hoàn phí các buổi chưa dùng. Hủy trong 24 giờ: trung tâm giữ 50% phí buổi kế tiếp, các buổi còn lại hoàn theo tỷ lệ. Buổi đã bắt đầu tính là đã dùng.
              </Text>
            </Pressable>
            {confirm && <Notice tone="warn" text={`Xác nhận đăng ký ${pkg.packageName} cho ${elderly?.fullName}, thanh toán DEMO ${money(total)}? (không trừ tiền thật, chỉ để test)`} />}
          </>
        )}
      </ScrollView>
      {people.length > 0 && (
        <View style={[s.row, { gap: 10, backgroundColor: "#fff", borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 + insets.bottom }]}>
          <Button title="Quay lại" variant="outline" onPress={() => (confirm ? setConfirm(false) : router.back())} style={{ flex: 1 }} />
          {confirm
            ? <Button title="Thanh toán demo" icon="wallet-outline" disabled={!policy} onPress={() => void submit()} loading={saving} style={{ flex: 2 }} />
            : <Button title="Tiếp tục" disabled={!q || !policy} onPress={() => setConfirm(true)} style={{ flex: 2 }} />}
        </View>
      )}
    </>
  );
}
