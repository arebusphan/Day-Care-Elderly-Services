import { useCallback, useEffect, useState } from "react";
import { Alert, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text } from "@/components/AppText";
import { Badge, Button, Card, colors, Empty, Field, Loading, Notice, s } from "@/components/ui";
import { api } from "@/lib/api";
import { useLiveRefresh } from "@/lib/useLiveRefresh";

type Elder = { elderlyId: number; name: string; type: "Normal" | "Support"; toName?: string | null };
type Absent = { staffId: number; fullName: string; reason: string | null; waiting: Elder[]; covered: Elder[] };
type Staff = { staffId: number; fullName: string; normal: number; support: number };
type Cover = {
  canCoordinate: boolean; canTake: boolean; myUserId: number; isStaff: boolean; iAmOff: boolean;
  maxNormal: number; maxSupport: number; absent: Absent[] | null; staff: Staff[] | null;
};

const confirm = (text: string, run: () => void) => {
  if (Platform.OS === "web") { if (window.confirm(text)) run(); return; }
  Alert.alert("Xác nhận", text, [{ text: "Hủy", style: "cancel" }, { text: "Đồng ý", onPress: run }]);
};

const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

function Check({ on, label, off, onPress }: { on: boolean; label: string; off?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: off }} disabled={off} onPress={onPress}
      style={[s.row, { gap: 8, paddingVertical: 6, opacity: off ? 0.4 : 1 }]}>
      <Ionicons name={on ? "checkbox" : "square-outline"} size={20} color={colors.primary} />
      <Text style={{ color: colors.text, flex: 1 }}>{label}</Text>
    </Pressable>
  );
}

/** Staff › Nghỉ đột xuất: tự báo nghỉ; Điều dưỡng trưởng nhận / giao cụ */
export default function StaffCover() {
  const [data, setData] = useState<Cover | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [receiver, setReceiver] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try { setData(await api.get<Cover>("/api/staff-cover")); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["attendance"], load);

  const post = async (path: string, body: unknown, ok: string, done?: () => void) => {
    setBusy(true); setError(""); setNotice("");
    try { await api.post(path, body); setNotice(ok); done?.(); await load(); }
    catch (err) {
      const text = err instanceof Error ? err.message : "Không thực hiện được.";
      await load();
      setError(text);
    } finally { setBusy(false); }
  };

  const toggle = (ids: number[]) =>
    setPicked((old) => ids.every((id) => old.includes(id)) ? old.filter((id) => !ids.includes(id)) : [...new Set([...old, ...ids])]);
  const assign = (toStaffId: number) => void post("/api/staff-cover/assign",
    { elderlyIds: picked, toStaffId }, "Đã giao cụ.",
    () => { setPicked([]); setReceiver(null); setQuery(""); });

  if (!data) return <View style={{ padding: 16 }}>{error ? <Notice text={error} tone="error" /> : <Loading />}</View>;
  // Mỗi lần giao chỉ một loại nhóm: cụ Normal cho người Normal, cụ Support cho người Support
  const pickedType = (data.absent ?? []).flatMap((a) => a.waiting).find((e) => picked.includes(e.elderlyId))?.type;
  const candidates = !pickedType ? [] : (data.staff ?? []).filter((p) => pickedType === "Normal"
    ? p.support === 0 && p.normal + picked.length <= data.maxNormal
    : p.normal === 0 && p.support + picked.length <= data.maxSupport);
  const maxOfType = pickedType === "Support" ? data.maxSupport : data.maxNormal;
  const canReceive = (id: number | null) => candidates.some((p) => p.staffId === id);
  const shown = candidates.filter((p) => plain(p.fullName).includes(plain(query.trim())));

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      {!!notice && <Notice text={notice} />}

      {data.isStaff && (
        <Card>
          <Text style={{ fontWeight: "700", fontSize: 15.5, color: colors.text, marginBottom: 8 }}>Báo nghỉ đột xuất hôm nay</Text>
          {data.iAmOff ? <Text style={s.muted}>Bạn đang được ghi nhận nghỉ hôm nay.</Text> : (
            <>
              <Field label="Lý do nghỉ" value={reason} onChangeText={setReason} />
              <Button title="Báo nghỉ" variant="dangerOutline" disabled={busy || !reason.trim()}
                onPress={() => confirm("Báo nghỉ ngay hôm nay? Bạn sẽ không ghi nhật ký được nữa.",
                  () => void post("/api/staff-cover/absent", { reason }, "Đã báo nghỉ.", () => setReason("")))} />
            </>
          )}
        </Card>
      )}

      {data.canCoordinate && (
        <>
          <Text style={{ fontWeight: "700", fontSize: 15.5, color: colors.text, marginVertical: 8 }}>Cụ cần phân công</Text>
          <Text style={[s.muted, { marginBottom: 8 }]}>Normal tối đa {data.maxNormal}, Support tối đa {data.maxSupport}. Không giao khác loại hoặc quá số này.</Text>
          {(data.absent ?? []).length === 0 && <Empty text="Không có ai nghỉ cần phân công lại." />}
          {(data.absent ?? []).map((a) => (
            <Card key={a.staffId}>
              <Text style={{ fontWeight: "700", color: colors.text }}>{a.fullName}</Text>
              <Text style={[s.muted, { marginBottom: 6 }]}>{a.reason}</Text>
              {(["Normal", "Support"] as const).map((type) => {
                const group = a.waiting.filter((e) => e.type === type);
                const locked = !!pickedType && pickedType !== type;
                return group.length === 0 ? null : (
                  <View key={type}>
                    <Check off={locked} label={`Chọn cả nhóm ${type} (${group.length} cụ chờ)`}
                      on={group.every((e) => picked.includes(e.elderlyId))} onPress={() => toggle(group.map((e) => e.elderlyId))} />
                    <View style={{ paddingLeft: 20 }}>
                      {group.map((e) => <Check key={e.elderlyId} off={locked} label={e.name} on={picked.includes(e.elderlyId)} onPress={() => toggle([e.elderlyId])} />)}
                    </View>
                  </View>
                );
              })}
              {a.covered.map((e) => <Text key={e.elderlyId} style={[s.muted, { paddingVertical: 2 }]}>{e.name} → {e.toName}</Text>)}
              <Button small variant="outline" title="Đi làm lại · trả cụ" style={{ marginTop: 8 }} disabled={busy}
                onPress={() => confirm(`${a.fullName} đi làm lại và nhận lại cụ?`,
                  () => void post("/api/staff-cover/return", { staffId: a.staffId }, "Đã trả cụ."))} />
            </Card>
          ))}

          {picked.length > 0 && (
            <Card>
              <Text style={{ fontWeight: "700", color: colors.text, marginBottom: 8 }}>Đã chọn {picked.length} cụ {pickedType}</Text>
              {data.canTake && (canReceive(data.myUserId)
                ? <Button title="Tôi nhận" disabled={busy} onPress={() => assign(data.myUserId)} style={{ marginBottom: 10 }} />
                : <Notice text="Bạn không nhận được: đang chăm nhóm khác loại hoặc đã đủ chỗ." tone="warn" />)}
              <Field label={`Hoặc giao cho (${candidates.length} người đi làm hôm nay nhận được)`} placeholder="Tìm nhân viên theo tên" value={query} onChangeText={setQuery} />
              {shown.length === 0 && <Text style={s.muted}>Không có nhân viên phù hợp.</Text>}
              {shown.slice(0, 6).map((p) => (
                <Pressable key={p.staffId} accessibilityRole="radio" accessibilityState={{ checked: receiver === p.staffId }}
                  onPress={() => setReceiver(p.staffId)} style={[s.row, { gap: 8, paddingVertical: 6 }]}>
                  <Ionicons name={receiver === p.staffId ? "radio-button-on" : "radio-button-off"} size={20} color={colors.primary} />
                  <Text style={{ flex: 1, color: colors.text }}>{p.fullName}</Text>
                  <Badge text={`đang chăm ${pickedType === "Support" ? p.support : p.normal}/${maxOfType} cụ`} tone="green" />
                </Pressable>
              ))}
              {shown.length > 6 && <Text style={s.muted}>Còn {shown.length - 6} người, gõ tên để tìm.</Text>}
              <Button title="Giao" variant="outline" disabled={busy || !canReceive(receiver)} onPress={() => assign(receiver!)} style={{ marginTop: 8 }} />
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}
