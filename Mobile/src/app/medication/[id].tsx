import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Badge, Button, Card, colors, Empty, Field, Loading, Notice, s } from "@/components/ui";
import { api } from "@/lib/api";
import { staffMoreApi } from "@/lib/services2";
import type { MedicationPlan } from "@/lib/types2";

type Form = { id: number | null; name: string; dosage: string; instructions: string; times: string };
const emptyForm = (): Form => ({ id: null, name: "", dosage: "", instructions: "", times: "08:00" });
const parseTimes = (v: string) => v.split(/[,\s]+/).map((t) => t.trim()).filter(Boolean);
const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** Staff › Kế hoạch thuốc của 1 cụ: tạo liều hôm nay; danh sách vẫn hiện kế hoạch cũ */
export default function MedicationPlans() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const elderlyId = Number(id);
  const [plans, setPlans] = useState<MedicationPlan[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [canManage, setCanManage] = useState(false);
  useEffect(() => {
    api.get<{ canManageMedicationPlans: boolean }>("/api/staff/permissions")
      .then((p) => setCanManage(p.canManageMedicationPlans))
      .catch(() => setCanManage(false));
  }, []);

  const load = useCallback(async () => {
    try { setPlans(await staffMoreApi.plans(elderlyId)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được kế hoạch thuốc."); setPlans([]); }
  }, [elderlyId]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!form) return;
    const times = parseTimes(form.times);
    if (!form.name.trim() || !form.dosage.trim()) { setError("Nhập tên thuốc và liều dùng."); return; }
    if (times.length === 0 || !times.every(validTime)) { setError("Giờ uống dạng HH:mm, cách nhau dấu phẩy (vd 08:00, 20:00)."); return; }
    setSaving(true); setError(""); setNotice("");
    const body = {
      medicationName: form.name.trim(),
      dosage: form.dosage.trim(),
      instructions: form.instructions.trim() || undefined,
      scheduleTimes: times,
    };
    try {
      if (form.id === null) await staffMoreApi.createPlan(elderlyId, body);
      else await staffMoreApi.updatePlan(form.id, body);
      setNotice(form.id === null ? "Đã thêm kế hoạch thuốc cho hôm nay." : "Đã cập nhật kế hoạch thuốc.");
      setForm(null); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Không lưu được."); }
    finally { setSaving(false); }
  };

  const formCard = (f: NonNullable<typeof form>) => (
          <Card style={f.id === null ? { borderStyle: "dashed", borderWidth: 1.5, borderColor: "#5eead4" } : { borderColor: "#5eead4" }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 10 }}>{f.id === null ? "Thêm kế hoạch thuốc (hôm nay)" : "Sửa kế hoạch thuốc"}</Text>
            <Field label="Tên thuốc" value={f.name} onChangeText={(v) => setForm({ ...f, name: v })} />
            <Field label="Liều dùng (vd 1 viên)" value={f.dosage} onChangeText={(v) => setForm({ ...f, dosage: v })} />
            <Field label="Hướng dẫn (vd uống sau ăn)" value={f.instructions} onChangeText={(v) => setForm({ ...f, instructions: v })} />
            <Field label="Giờ uống (cách nhau dấu phẩy)" value={f.times} onChangeText={(v) => setForm({ ...f, times: v })} placeholder="08:00, 20:00" />
            <View style={s.row}>
              <Button title="Hủy" variant="outline" onPress={() => setForm(null)} style={{ flex: 1 }} />
              <Button title="Lưu" onPress={() => void save()} loading={saving} style={{ flex: 2 }} />
            </View>
          </Card>
  );

  return (
    <>
    
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {!!error && <Notice text={error} tone="error" />}
        {!!notice && <Notice text={notice} />}
        {plans === null ? <Loading /> : plans.length === 0 ? <Empty text="Chưa có kế hoạch thuốc." /> : plans.map((p) => form?.id === p.medicationPlanId ? <View key={p.medicationPlanId}>{formCard(form)}</View> : (
          <Card key={p.medicationPlanId}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={{ fontWeight: "700", fontSize: 15.5, color: colors.text, flex: 1 }}>{p.medicationName}</Text>
              <Badge text={p.startDate} tone="gray" />
            </View>
            <Text style={[s.muted, { marginTop: 2 }]}>{p.dosage}{p.instructions ? ` · ${p.instructions}` : ""}</Text>
            <View style={[s.row, { gap: 6, marginTop: 8, flexWrap: "wrap" }]}>
              {p.scheduleTimes.map((x) => (
                <View key={x} style={[s.row, { gap: 4, backgroundColor: colors.primarySoft, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }]}>
                  <Ionicons name="time-outline" size={12} color={colors.primaryDark} />
                  <Text style={{ color: colors.primaryDark, fontSize: 12, fontWeight: "700" }}>{x}</Text>
                </View>
              ))}
            </View>
            <View style={[s.row, { gap: 4, marginTop: 8 }]}>
              <Ionicons name="calendar-outline" size={13} color={colors.muted} />
              <Text style={[s.muted, { fontSize: 12.5 }]}>{p.startDate} · {p.pendingDoseCount} liều chờ</Text>
            </View>
            {canManage && <View style={[s.row, { marginTop: 12, gap: 8 }]}>
              <Button small variant="outline" icon="create-outline" style={{ flex: 1 }} title="Sửa" onPress={() => { setNotice(""); setForm({ id: p.medicationPlanId, name: p.medicationName, dosage: p.dosage, instructions: p.instructions ?? "", times: p.scheduleTimes.join(", ") }); }} />
            </View>}
          </Card>
        ))}
        {!canManage ? <Text style={[s.muted, { textAlign: "center", marginTop: 8 }]}>Bác sĩ trưởng là người lập và sửa kế hoạch thuốc.</Text> : form?.id === null ? formCard(form) : (
          <Pressable onPress={() => { setNotice(""); setForm(emptyForm()); }}>
            <View style={[s.card, s.row, { justifyContent: "center", gap: 6, borderStyle: "dashed", borderWidth: 1.5, borderColor: "#5eead4", backgroundColor: colors.primaryTint, paddingVertical: 16 }]}>
              <Ionicons name="add" size={20} color={colors.primaryDark} />
              <Text style={{ fontWeight: "700", color: colors.primaryDark }}>Thêm kế hoạch thuốc</Text>
            </View>
          </Pressable>
        )}
      </ScrollView>
    </>
  );
}
