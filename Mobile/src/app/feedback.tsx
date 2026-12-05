import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, Badge, Button, Card, colors, Empty, Field, Loading, Notice, s, Section } from "@/components/ui";
import { familyMoreApi } from "@/lib/services2";
import type { FamilyFeedbackPage, FeedbackRecommend } from "@/lib/types2";

type StaffRate = { stars: number; tags: string[] };
const STAR = "#f59e0b";

/** Viên chọn nhỏ (dùng cho điểm, thẻ khen, giới thiệu) */
function Pill({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "#fff" }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: on ? "#fff" : colors.text }}>{label}</Text>
    </Pressable>
  );
}

function Stars({ value, onChange, disabled, size = 26 }: { value: number; onChange: (v: number) => void; disabled?: boolean; size?: number }) {
  return (
    <View style={[s.row, { gap: 4 }]}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={disabled} onPress={() => onChange(n)} hitSlop={4}>
          <Ionicons name={n <= value ? "star" : "star-outline"} size={size} color={n <= value ? STAR : "#cbd5e1"} />
        </Pressable>
      ))}
    </View>
  );
}

/** Gia đình › Đánh giá dịch vụ: 1 phiếu / cụ / tháng, sửa được trong tháng */
export default function Feedback() {
  const params = useLocalSearchParams<{ id?: string }>();
  const [members, setMembers] = useState<{ elderlyId: number; fullName: string }[]>([]);
  const [elderlyId, setElderlyId] = useState<number | null>(params.id ? Number(params.id) : null);
  const [page, setPage] = useState<FamilyFeedbackPage | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [score, setScore] = useState<number | null>(null);
  const [expect, setExpect] = useState<number | null>(null);
  const [recommend, setRecommend] = useState<FeedbackRecommend | null>(null);
  const [best, setBest] = useState("");
  const [improve, setImprove] = useState("");
  const [staff, setStaff] = useState<Record<number, StaffRate>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const scroller = useRef<ScrollViewInstance>(null);
  // Có lỗi / thông báo thì cuộn lên đầu cho người dùng thấy
  useEffect(() => { if (error || notice) scroller.current?.scrollTo({ y: 0, animated: true }); }, [error, notice]);

  useEffect(() => {
    familyMoreApi.overview().then((o) => {
      const list = o.members.map((m) => ({ elderlyId: m.elderlyId, fullName: m.fullName }));
      setMembers(list);
      setElderlyId((cur) => cur ?? list[0]?.elderlyId ?? null);
      if (!list.length) setPage(null);
    }).catch(() => undefined);
  }, []);

  const load = useCallback(async (id: number) => {
    setPage(null); setError(""); setNotice("");
    try {
      const p = await familyMoreApi.feedback(id);
      const f = p.feedback;
      setPage(p);
      setAnswers(f?.answers ?? {});
      setScore(f?.overallScore ?? null);
      setExpect(f?.expectationPercent ?? null);
      setRecommend(f?.recommend ?? null);
      setBest(f?.bestThing ?? ""); setImprove(f?.improveThing ?? "");
      setStaff(Object.fromEntries((f?.staffRatings ?? []).map((r) => [r.staffId, { stars: r.stars, tags: r.tags }])));
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được phiếu đánh giá."); }
  }, []);
  useEffect(() => { if (elderlyId) void load(elderlyId); }, [elderlyId, load]);

  const questions = page?.sections.flatMap((x) => x.questions) ?? [];
  const answered = questions.filter((q) => answers[q.key] !== undefined).length;
  const locked = !page?.editable;

  const submit = async () => {
    if (!page || !elderlyId) return;
    if (answered < questions.length) { setError(`Còn ${questions.length - answered} câu chưa trả lời (chọn sao hoặc "Không áp dụng").`); return; }
    if (score === null) { setError("Chọn điểm chung từ 0 đến 10."); return; }
    if (!recommend) { setError("Cho biết gia đình có giới thiệu trung tâm không."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      await familyMoreApi.saveFeedback({
        elderlyId, answers, overallScore: score, expectationPercent: expect, recommend,
        bestThing: best.trim() || null, improveThing: improve.trim() || null,
        staffRatings: Object.entries(staff).filter(([, r]) => r.stars > 0).map(([id, r]) => ({ staffId: Number(id), stars: r.stars, comment: null, tags: r.tags })),
      });
      const msg = page.feedback ? "Đã cập nhật đánh giá." : "Cảm ơn gia đình đã gửi đánh giá.";
      await load(elderlyId);
      setNotice(msg);
    } catch (err) { setError(err instanceof Error ? err.message : "Không gửi được đánh giá."); }
    finally { setSaving(false); }
  };

  const [y, m] = (page?.month ?? "").split("-");
  return (
    <ScrollView ref={scroller} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {members.length > 1 && (
        <View style={[s.row, { gap: 8, flexWrap: "wrap", marginBottom: 12 }]}>
          {members.map((x) => <Pill key={x.elderlyId} label={`Cụ ${x.fullName}`} on={x.elderlyId === elderlyId} onPress={() => setElderlyId(x.elderlyId)} />)}
        </View>
      )}
      {!!error && <Notice text={error} tone="error" />}
      {!!notice && <Notice text={notice} />}
      {!elderlyId && members.length === 0 ? <Empty text="Chưa có người thân để đánh giá." /> : !page ? (error ? null : <Loading />) : (
        <>
          <Card>
            <View style={[s.row, { gap: 12 }]}>
              <Avatar name={page.elderlyName} size={50} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>Cụ {page.elderlyName}</Text>
                <Text style={[s.muted, { marginTop: 3 }]}>Tháng {m}/{y} · Đã đến {page.daysAttended} ngày</Text>
              </View>
              <Badge text={page.feedback ? "Đã gửi" : "Chưa đánh giá"} tone={page.feedback ? "green" : "orange"} />
            </View>
            <View style={{ marginTop: 12, backgroundColor: colors.primaryTint, borderRadius: 12, padding: 10 }}>
              <Text style={{ fontSize: 12.5, color: colors.primaryDark }}>Mỗi tháng 1 phiếu, sửa được trong tháng. Đã trả lời {answered}/{questions.length} câu.</Text>
            </View>
          </Card>
          {locked && <Notice tone="warn" text="Phiếu tháng cũ chỉ xem, không sửa được." />}

          {page.sections.map((sec) => (
            <Card key={sec.key}>
              <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15 }}>{sec.key}. {sec.title}</Text>
              {!!sec.hint && <Text style={[s.muted, { marginTop: 2 }]}>{sec.hint}</Text>}
              {sec.questions.map((q, i) => (
                <View key={q.key} style={{ paddingVertical: 12, borderBottomWidth: i === sec.questions.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }}>
                  <Text style={{ fontSize: 13.5, color: colors.text, marginBottom: 8 }}>{q.text}</Text>
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <Stars value={answers[q.key] ?? 0} disabled={locked} onChange={(v) => setAnswers((cur) => ({ ...cur, [q.key]: v }))} />
                    <Pill label="Không áp dụng" on={answers[q.key] === 0} disabled={locked} onPress={() => setAnswers((cur) => ({ ...cur, [q.key]: 0 }))} />
                  </View>
                </View>
              ))}
            </Card>
          ))}

          <Card>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15, marginBottom: 10 }}>Điểm chung (0–10)</Text>
            <View style={[s.row, { flexWrap: "wrap", gap: 8 }]}>
              {Array.from({ length: 11 }, (_, n) => (
                <Pressable key={n} disabled={locked} onPress={() => setScore(n)} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: score === n ? colors.primary : colors.border, backgroundColor: score === n ? colors.primary : "#fff" }}>
                  <Text style={{ fontWeight: "700", color: score === n ? "#fff" : colors.text }}>{n}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14, marginTop: 16, marginBottom: 10 }}>Dịch vụ đáp ứng mong đợi</Text>
            <View style={[s.row, { flexWrap: "wrap", gap: 8 }]}>
              {[25, 50, 75, 100].map((v) => <Pill key={v} label={`${v}%`} on={expect === v} disabled={locked} onPress={() => setExpect(expect === v ? null : v)} />)}
            </View>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14, marginTop: 16, marginBottom: 10 }}>Gia đình có giới thiệu trung tâm cho người quen?</Text>
            <View style={[s.row, { gap: 8 }]}>
              {([["Yes", "Có"], ["Maybe", "Có thể"], ["No", "Không"]] as const).map(([v, l]) => <Pill key={v} label={l} on={recommend === v} disabled={locked} onPress={() => setRecommend(v)} />)}
            </View>
          </Card>

          <Card>
            <Field label="Điều gia đình hài lòng nhất" value={best} onChangeText={setBest} editable={!locked} multiline placeholder="VD: nhân viên ân cần" />
            <Field label="Điều cần cải thiện" value={improve} onChangeText={setImprove} editable={!locked} multiline placeholder="VD: bữa trưa hơi mặn" />
          </Card>

          {page.staffCandidates.length > 0 && (
            <>
              <Section title="Chấm nhân viên (không bắt buộc)" />
              {page.staffCandidates.map((c) => {
                const r = staff[c.staffId] ?? { stars: 0, tags: [] };
                const set = (v: StaffRate) => setStaff((cur) => ({ ...cur, [c.staffId]: v }));
                return (
                  <Card key={c.staffId}>
                    <View style={[s.row, { gap: 12 }]}>
                      <Avatar name={c.fullName} size={42} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: "700", color: colors.text }}>{c.fullName}</Text>
                        <Text style={s.muted}>{c.position || "Nhân viên chăm sóc"}</Text>
                      </View>
                    </View>
                    <View style={{ marginTop: 10 }}><Stars value={r.stars} size={24} disabled={locked} onChange={(v) => set({ ...r, stars: v })} /></View>
                    {r.stars > 0 && (
                      <View style={[s.row, { flexWrap: "wrap", gap: 8, marginTop: 10 }]}>
                        {page.staffTags.map((t) => {
                          const on = r.tags.includes(t);
                          return <Pill key={t} label={t} on={on} disabled={locked} onPress={() => set({ ...r, tags: on ? r.tags.filter((x) => x !== t) : [...r.tags, t] })} />;
                        })}
                      </View>
                    )}
                  </Card>
                );
              })}
            </>
          )}

          {!locked && <Button title={page.feedback ? "Cập nhật đánh giá" : "Gửi đánh giá"} icon="send" loading={saving} onPress={() => void submit()} style={{ paddingVertical: 14, marginTop: 4 }} />}
        </>
      )}
    </ScrollView>
  );
}
