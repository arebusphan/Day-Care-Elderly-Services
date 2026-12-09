import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Button, Card, Chips, colors, Empty, Field, IconTile, Loading, Notice, s, type Tone } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import { familyExtraApi } from "@/lib/services3";
import { money, type ElderlyProfile } from "@/lib/types2";
import type { AddService } from "@/lib/types3";

/** Gia đình › Dịch vụ bổ sung (giống web FamilyAdditionalServicesView): thẻ dịch vụ + gửi yêu cầu cho người thân */
export default function AddOns() {
  const [list, setList] = useState<AddService[] | null>(null);
  const [people, setPeople] = useState<ElderlyProfile[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [req, setReq] = useState<AddService | null>(null);
  const [elderlyId, setElderlyId] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [reqError, setReqError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try { setList(await familyExtraApi.addServices()); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được dịch vụ bổ sung."); setList([]); }
    familyMoreApi.profiles().then((p) => setPeople(p.filter((x) => x.isActive !== false))).catch(() => setPeople([]));
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const open = (sv: AddService) => {
    if (sv.code === "SHUTTLE") {
      // Đưa đón: đăng ký theo từng người thân ở tab "Đưa đón" (giống khung đăng ký xe trên web)
      if (people.length === 1) router.push({ pathname: "/manage/[id]", params: { id: String(people[0].elderlyId), name: people[0].fullName, tab: "shuttle" } });
      else if (people.length === 0) setError("Hãy thêm hồ sơ người thân trước khi đăng ký dịch vụ bổ sung.");
      else { setReq(sv); setElderlyId(String(people[0].elderlyId)); setNote(""); setReqError(""); }
      return;
    }
    if (people.length === 0) { setError("Hãy thêm hồ sơ người thân trước khi đăng ký dịch vụ bổ sung."); return; }
    setReq(sv); setElderlyId(String(people[0].elderlyId)); setNote(""); setReqError(""); setNotice("");
  };

  const submit = async () => {
    if (!req || !elderlyId) { setReqError("Vui lòng chọn người thân để gắn dịch vụ."); return; }
    const person = people.find((p) => String(p.elderlyId) === elderlyId);
    if (req.code === "SHUTTLE") {
      setReq(null);
      router.push({ pathname: "/manage/[id]", params: { id: elderlyId, name: person?.fullName ?? "", tab: "shuttle" } });
      return;
    }
    setSaving(true); setReqError("");
    try {
      await familyExtraApi.requestAddService({ serviceCode: req.code, elderlyId: Number(elderlyId), requestNote: note.trim() || undefined });
      setNotice(`Đã gửi yêu cầu “${req.serviceName}”. Trung tâm sẽ xác nhận phạm vi phục vụ và chi phí.`);
      setReq(null);
    } catch (err) { setReqError(err instanceof Error ? err.message : "Chưa gửi được yêu cầu dịch vụ."); }
    finally { setSaving(false); }
  };

  const look = (sv: AddService): [React.ComponentProps<typeof Ionicons>["name"], Tone] =>
    sv.code === "SHUTTLE" ? ["bus-outline", "blue"] : sv.category === "Dinh dưỡng" ? ["restaurant-outline", "orange"] : ["heart-outline", "teal"];

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        <Card style={{ backgroundColor: "#f0fdfa", borderColor: "#99f6e4" }}>
          <Text style={{ fontSize: 11.5, fontWeight: "800", color: colors.primaryDark, letterSpacing: 0.5 }}>HỖ TRỢ THÊM CHO GIA ĐÌNH</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 4 }}>Dịch vụ bổ sung</Text>
          <Text style={[s.muted, { marginTop: 6, fontSize: 13.5, lineHeight: 19 }]}>Chọn dịch vụ cần thiết; giá tính theo ngày, lượt, lần hoặc suất ăn. Trung tâm sẽ xác nhận lịch phục vụ.</Text>
        </Card>
        {!!notice && (
          <View>
            <Notice text={notice} />
            <Pressable onPress={() => router.push("/my-services")} hitSlop={6} style={{ marginBottom: 12 }}><Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Xem dịch vụ của tôi →</Text></Pressable>
          </View>
        )}
        {!!error && <Notice text={error} tone="error" />}
        {list === null ? <Loading /> : list.length === 0 ? <Empty text="Chưa có dịch vụ bổ sung." /> : list.map((sv) => {
          const [icon, tone] = look(sv);
          return (
            <Card key={sv.addServiceId}>
              <View style={[s.row, { gap: 12, alignItems: "flex-start" }]}>
                <IconTile icon={icon} tone={tone} size={44} iconSize={22} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primaryDark }}>{sv.category}</Text>
                  <Text style={{ fontSize: 15.5, fontWeight: "700", color: colors.text, marginTop: 1 }}>{sv.serviceName}</Text>
                </View>
              </View>
              <Text style={{ fontSize: 13.5, lineHeight: 20, color: "#475569", marginTop: 12 }}>{sv.description}</Text>
              {sv.details.length > 0 && <Text style={{ fontSize: 11.5, fontWeight: "800", color: colors.muted, letterSpacing: 0.5, marginTop: 12 }}>NỘI DUNG HỖ TRỢ</Text>}
              {sv.details.map((d) => (
                <View key={d} style={[s.row, { alignItems: "flex-start", gap: 8, marginTop: 6 }]}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#14b8a6", marginTop: 7 }} />
                  <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 19, color: "#475569" }}>{d}</Text>
                </View>
              ))}
              <View style={{ backgroundColor: "#f8fafc", borderRadius: 12, padding: 11, marginTop: 12 }}>
                <Text style={{ fontSize: 12.5, lineHeight: 18, color: "#475569" }}><Text style={{ fontWeight: "700", color: "#334155" }}>Phù hợp: </Text>{sv.targetAudience}</Text>
                <Text style={{ fontSize: 12.5, lineHeight: 18, color: "#475569", marginTop: 4 }}><Text style={{ fontWeight: "700", color: "#334155" }}>Giá tham khảo: </Text>{sv.priceAmount ? `${money(sv.priceAmount)} / ${sv.priceUnit.replace(/^mỗi /, "")}` : sv.priceNote}</Text>
              </View>
              <Button title={sv.code === "SHUTTLE" ? "Đăng ký xe đưa đón" : "Đăng ký cho người thân"} icon={sv.code === "SHUTTLE" ? "arrow-forward" : "chatbubble-ellipses-outline"} variant={sv.code === "SHUTTLE" ? "primary" : "soft"} onPress={() => open(sv)} style={{ marginTop: 12 }} />
            </Card>
          );
        })}
        <Notice tone="warn" text="Nội dung chăm sóc được thống nhất theo hồ sơ và hướng dẫn gia đình cung cấp; dịch vụ không thay thế chẩn đoán hoặc điều trị của bác sĩ." />
        <Button title="Dịch vụ của tôi" variant="outline" icon="albums-outline" onPress={() => router.push("/my-services")} />
      </ScrollView>

      <Modal visible={!!req} transparent animationType="slide" onRequestClose={() => { if (!saving) setReq(null); }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
          <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10, maxHeight: "90%" }}>
            <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 12 }} />
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 11.5, fontWeight: "800", color: colors.primaryDark, letterSpacing: 0.5 }}>{req?.code === "SHUTTLE" ? "ĐĂNG KÝ XE ĐƯA ĐÓN" : "YÊU CẦU DỊCH VỤ"}</Text>
              <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text, marginTop: 2 }}>{req?.serviceName}</Text>
              <Text style={[s.muted, { marginTop: 8, marginBottom: 12, fontSize: 13.5, lineHeight: 19 }]}>
                {req?.code === "SHUTTLE" ? "Chọn người thân cần đưa đón, sau đó khai báo địa chỉ đón và chiều đưa đón." : "Chọn người thân để lưu dịch vụ đúng hồ sơ. Trung tâm sẽ liên hệ xác nhận kế hoạch và chi phí trước khi phục vụ."}
              </Text>
              {!!reqError && <Notice text={reqError} tone="error" />}
              <Text style={s.label}>Dịch vụ dành cho người thân *</Text>
              <Chips value={elderlyId} onChange={setElderlyId} options={people.map((p) => ({ value: String(p.elderlyId), label: `Cụ ${p.fullName}` }))} />
              {req?.code !== "SHUTTLE" && <Field label="Ghi chú cho trung tâm (không bắt buộc)" value={note} onChangeText={setNote} maxLength={500} multiline placeholder="Ví dụ: thời gian mong muốn hoặc lưu ý chăm sóc…" />}
              <View style={[s.row, { marginTop: 4 }]}>
                <Button title="Hủy" variant="outline" disabled={saving} onPress={() => setReq(null)} style={{ flex: 1 }} />
                <Button title={req?.code === "SHUTTLE" ? "Tiếp tục" : "Gửi yêu cầu"} loading={saving} disabled={!elderlyId} onPress={() => void submit()} style={{ flex: 2 }} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
