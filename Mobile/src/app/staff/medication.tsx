import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { ColorFilter } from "@/components/ColorFilter";
import { Avatar, Badge, Button, Card, colors, Empty, Loading, Notice, s, Section } from "@/components/ui";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { HeroBand } from "@/components/HeroBand";
import { timeLabel } from "@/lib/api";
import { staffApi } from "@/lib/services";
import { staffMoreApi } from "@/lib/services2";
import type { Dose, ElderlyInGroup } from "@/lib/types";

type Filter = "all" | "late" | "waiting" | "done";
const isLate = (d: Dose) => d.status === "Pending" && new Date(d.scheduledAt).getTime() < Date.now();
const kindOf = (d: Dose): Exclude<Filter, "all"> => d.status !== "Pending" ? "done" : isLate(d) ? "late" : "waiting";
const ORDER = { late: 0, waiting: 1, done: 2 } as const;
const doseTone = (d: Dose) => d.status === "Given" ? "green" : d.status === "Pending" ? (isLate(d) ? "red" : "orange") : "gray";
const doseText = (d: Dose) => isLate(d) ? "Quá giờ" : d.statusLabel || d.status;

/** Staff › Thuốc (bản Figma): liều hôm nay lọc theo trạng thái (quá giờ lên đầu), nút Cho uống, lối vào kế hoạch thuốc */
export default function StaffMedication() {
  const [people, setPeople] = useState<ElderlyInGroup[] | null>(null);
  const [doses, setDoses] = useState<Dose[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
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
  useLiveRefresh(["health"], load);

  const give = async (d: Dose) => {
    setBusy(d.medicationRecordId); setError(""); setNotice("");
    try { await staffApi.updateDose(d.medicationRecordId, "Given"); setNotice(`Đã ghi: ${d.medicationName} đã uống.`); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không ghi được liều thuốc."); }
    finally { setBusy(null); }
  };
  const nameOf = new Map((people ?? []).map((p) => [p.elderlyId, p.fullName]));
  const mine = doses.filter((d) => nameOf.has(d.elderlyId)).sort((a, b) => ORDER[kindOf(a)] - ORDER[kindOf(b)] || a.scheduledAt.localeCompare(b.scheduledAt));
  const count = (k: Exclude<Filter, "all">) => mine.filter((d) => kindOf(d) === k).length;
  const shown = filter === "all" ? mine : mine.filter((d) => kindOf(d) === filter);
  const given = mine.filter((d) => d.status === "Given").length;
  const plan = (p: ElderlyInGroup) => router.push({ pathname: "/medication/[id]", params: { id: String(p.elderlyId), name: p.fullName } });
  return (
    <>
    <FamilyTopBar title="Thuốc hôm nay" />
    <HeroBand title="Thuốc hôm nay" sub={mine.length ? `${given}/${mine.length} liều đã uống` : undefined} />
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 88 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      <ColorFilter value={filter} onChange={setFilter} items={[
        { value: "all", label: "Tất cả", color: colors.primaryDark, soft: colors.primarySoft },
        { value: "late", label: `Quá giờ ${count("late")}`, color: colors.danger, soft: colors.dangerSoft },
        { value: "waiting", label: `Chờ ${count("waiting")}`, color: colors.warn, soft: colors.warnSoft },
        { value: "done", label: `Xong ${count("done")}`, color: colors.ok, soft: colors.okSoft },
      ]} />
      {!!error && <Notice text={error} tone="error" />}
      {!!notice && <Notice text={notice} />}
      {people === null ? <Loading /> : people.length === 0 ? <Empty text="Hôm nay chưa có phân công." /> : (
        <>
          {shown.length === 0 ? <Empty text="Không có liều nào." /> : shown.map((d) => (
            <Card key={d.medicationRecordId} style={{ padding: 10, marginBottom: 8, borderRadius: 16, ...(d.status !== "Pending" ? { opacity: 0.7 } : {}) }}>
              <View style={[s.row, { gap: 10 }]}>
                <View style={{ width: 50, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: isLate(d) ? colors.dangerSoft : colors.primarySoft }}>
                  <Text style={{ fontWeight: "700", fontSize: 12.5, color: isLate(d) ? colors.danger : colors.primaryDark }}>{timeLabel(d.scheduledAt)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", fontSize: 13.5, color: colors.text }}>{d.medicationName}</Text>
                  <Text style={[s.muted, { fontSize: 12.5 }]}>Cụ {nameOf.get(d.elderlyId)} · {d.dosage}{d.instructions ? ` · ${d.instructions}` : ""}</Text>
                </View>
                {d.status === "Pending" && !closed.has(d.elderlyId)
                  ? <Button small title="Cho uống" variant={isLate(d) ? "danger" : "primary"} loading={busy === d.medicationRecordId} onPress={() => void give(d)} style={{ paddingHorizontal: 11 }} />
                  : <Badge text={doseText(d)} tone={doseTone(d)} />}
              </View>
            </Card>
          ))}
          <Section title="Kế hoạch thuốc" />
          {people.map((p) => (
            <Pressable key={p.elderlyId} onPress={() => plan(p)}>
              <Card style={{ padding: 10, marginBottom: 8 }}>
                <View style={[s.row, { gap: 10 }]}>
                  <Avatar name={p.fullName} size={30} />
                  <Text style={{ flex: 1, fontWeight: "600", fontSize: 14, color: colors.text }} numberOfLines={1}>Cụ {p.fullName}</Text>
                  <Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 13 }}>Xem ›</Text>
                </View>
              </Card>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
    </>
  );
}
