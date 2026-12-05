import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Avatar, Badge, Button, Card, colors, Empty, Loading, Notice, s, Segments } from "@/components/ui";
import { timeLabel } from "@/lib/api";
import { staffApi } from "@/lib/services";
import { staffMoreApi } from "@/lib/services2";
import type { Dose, ElderlyInGroup } from "@/lib/types";

type Part = "morning" | "noon" | "afternoon";
const partOf = (iso: string): Part => { const h = new Date(iso).getHours(); return h < 11 ? "morning" : h < 14 ? "noon" : "afternoon"; };
const doseTone = (d: Dose) => d.status === "Given" ? "green" : d.status === "Pending" ? (new Date(d.scheduledAt).getTime() < Date.now() ? "red" : "orange") : "gray";
const doseText = (d: Dose) => d.status === "Pending" && new Date(d.scheduledAt).getTime() < Date.now() ? "Quá giờ" : d.statusLabel || d.status;

/** Staff › Thuốc (bản Figma): liều hôm nay theo buổi, nút Cho uống (đỏ khi quá giờ), lối vào kế hoạch thuốc */
export default function StaffMedication() {
  const [people, setPeople] = useState<ElderlyInGroup[] | null>(null);
  const [doses, setDoses] = useState<Dose[]>([]);
  const [part, setPart] = useState<Part>(partOf(new Date().toISOString()));
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try {
      const [g, d] = await Promise.all([staffApi.myGroup(), staffApi.doses().catch(() => [] as Dose[])]);
      setPeople(g.elderlyList); setDoses(d); setError("");
      staffMoreApi.overview().then((o) => setClosed(new Set(o.members.filter((m) => m.closed).map((m) => m.elderlyId)))).catch(() => undefined);
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được danh sách cụ."); setPeople([]); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const give = async (d: Dose) => {
    setBusy(d.medicationRecordId); setError(""); setNotice("");
    try { await staffApi.updateDose(d.medicationRecordId, "Given"); setNotice(`Đã ghi: ${d.medicationName} đã uống.`); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không ghi được liều thuốc."); }
    finally { setBusy(null); }
  };
  const inPart = (p: ElderlyInGroup) => doses.filter((d) => d.elderlyId === p.elderlyId && partOf(d.scheduledAt) === part);
  const sorted = [...(people ?? [])].sort((a, b) => Number(inPart(b).length > 0) - Number(inPart(a).length > 0));
  const plan = (p: ElderlyInGroup) => router.push({ pathname: "/medication/[id]", params: { id: String(p.elderlyId), name: p.fullName } });
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      <Segments value={part} onChange={setPart} items={[{ value: "morning", label: "Sáng" }, { value: "noon", label: "Trưa" }, { value: "afternoon", label: "Chiều" }]} />
      <View style={{ height: 12 }} />
      {!!error && <Notice text={error} tone="error" />}
      {!!notice && <Notice text={notice} />}
      {people === null ? <Loading /> : people.length === 0 ? <Empty text="Hôm nay chưa có phân công." /> : sorted.map((p) => {
        const mine = inPart(p).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
        return (
          <Card key={p.elderlyId}>
            <Pressable onPress={() => plan(p)} style={[s.row, { gap: 10 }]}>
              <Avatar name={p.fullName} size={34} />
              <Text style={{ flex: 1, fontWeight: "700", fontSize: 15, color: colors.text }} numberOfLines={1}>Cụ {p.fullName}</Text>
              <Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>Kế hoạch ›</Text>
            </Pressable>
            {mine.length === 0 ? <Text style={[s.muted, { marginTop: 8 }]}>Không có liều trong buổi này.</Text> : mine.map((d) => (
              <View key={d.medicationRecordId} style={[s.row, { gap: 10, backgroundColor: "#f8fafc", borderRadius: 12, padding: 10, marginTop: 8 }]}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="medkit-outline" size={17} color={colors.primaryDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", fontSize: 13.5, color: colors.text }}>{timeLabel(d.scheduledAt)} · {d.medicationName}</Text>
                  <Text style={[s.muted, { fontSize: 12.5 }]}>{d.dosage}{d.instructions ? ` · ${d.instructions}` : ""}</Text>
                </View>
                {d.status === "Pending" && !closed.has(p.elderlyId)
                  ? <Button small title="Cho uống" variant={new Date(d.scheduledAt).getTime() < Date.now() ? "danger" : "primary"} loading={busy === d.medicationRecordId} onPress={() => void give(d)} style={{ paddingHorizontal: 11 }} />
                  : <Badge text={doseText(d)} tone={doseTone(d)} />}
              </View>
            ))}
          </Card>
        );
      })}
    </ScrollView>
  );
}
