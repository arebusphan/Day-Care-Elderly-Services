import { useState } from "react";
import { Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, View } from "react-native";
import { Text } from "@/components/AppText";
import { IncidentHandleSheet } from "@/components/IncidentHandleSheet";
import { Badge, Button, Card, Chips, colors, Empty, Field, Notice, s } from "@/components/ui";
import { dmLabel, timeLabel, today } from "@/lib/api";
import { incidentStatusLabels, incidentTypeLabels, severityLabels } from "@/lib/labels";
import type { Incident } from "@/lib/types";

const TYPES = [
  { value: "OTHER", label: "Sự cố khác" }, { value: "FALL", label: "Ngã" },
  { value: "STROKE", label: "Nghi đột quỵ (khẩn)" }, { value: "LOST", label: "Mất dấu (khẩn)" },
];

/** Tab Sự cố: chỉ hiện phiếu chưa xong và của hôm nay (phiếu cũ đã xử lý nằm trong "Xem lịch sử"), chưa xong lên đầu; báo sự cố mới bằng hộp bật từ dưới. Care log đã chốt thì không báo thêm. */
export function IncidentsTab({ incidents, name, closed, onReport, onAccept, onResolve, onSaved }: {
  incidents: Incident[]; name: string; closed: boolean;
  onReport: (type: string, text: string) => Promise<void>;
  onAccept: (incident: Incident) => void; onResolve: (incident: Incident) => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [handling, setHandling] = useState<Incident | null>(null);
  const [type, setType] = useState("OTHER");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState(false);
  const done = (i: Incident) => i.status === "Resolved";
  const list = [...incidents].sort((a, b) => Number(done(a)) - Number(done(b)) || b.occurredAt.localeCompare(a.occurredAt));
  const old = list.filter((i) => done(i) && (i.resolvedAt ?? i.occurredAt).slice(0, 10) !== today());
  const shown = history ? list : list.filter((i) => !old.includes(i));

  const send = async () => {
    if (!text.trim()) { setError("Nhập mô tả sự cố."); return; }
    setSaving(true); setError("");
    try { await onReport(type, text.trim()); setText(""); setType("OTHER"); setOpen(false); }
    catch (err) { setError(err instanceof Error ? err.message : "Không gửi được báo cáo."); }
    finally { setSaving(false); }
  };

  return (
    <>
      {!closed && <Button title="Báo sự cố mới" icon="add" variant="dangerOutline" onPress={() => { setError(""); setOpen(true); }} style={{ marginBottom: 10 }} />}
      {shown.length === 0 ? <Empty text="Không có sự cố cần xử lý." /> : shown.map((inc) => (
        <Card key={inc.incidentId} style={{ padding: 12, marginBottom: 8, borderLeftWidth: 4, borderLeftColor: done(inc) ? colors.faint : colors.danger, opacity: done(inc) ? 0.65 : 1 }}>
          <View style={[s.row, { justifyContent: "space-between", gap: 8 }]}>
            <Text style={{ fontWeight: "700", color: colors.text, flex: 1 }}>{incidentTypeLabels[inc.incidentType] ?? inc.incidentType}</Text>
            <Badge text={incidentStatusLabels[inc.status] ?? inc.status} tone={done(inc) ? "green" : inc.status === "InProgress" ? "orange" : "red"} />
          </View>
          <Text style={s.muted}>Mức {(severityLabels[inc.severity] ?? inc.severity).toLowerCase()} · {timeLabel(inc.occurredAt)} {dmLabel(inc.occurredAt)}</Text>
          <Text style={{ marginTop: 4, color: colors.text, fontSize: 13.5 }}>{inc.description}</Text>
          {!!inc.medicalDecisionLabel && <Text style={[s.muted, { marginTop: 4 }]}>Hướng xử lý: {inc.medicalDecisionLabel}{inc.hospitalName ? ` · ${inc.hospitalName}` : ""}</Text>}
          {!!inc.photoUrls?.length && (
            <View style={[s.row, { flexWrap: "wrap", gap: 6, marginTop: 6 }]}>
              {inc.photoUrls.map((url) => (
                <Pressable key={url} accessibilityLabel="Xem ảnh" onPress={() => void Linking.openURL(url)}>
                  <Image source={{ uri: url }} style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: "#e2e8f0" }} />
                </Pressable>
              ))}
            </View>
          )}
          {!!inc.resolutionNotes && <Text style={[s.muted, { marginTop: 4 }]}>Kết quả: {inc.resolutionNotes}</Text>}
          {!done(inc) && (
            <View style={[s.row, { marginTop: 8, gap: 8 }]}>
              {inc.status === "Open" && <Button small title="Nhận xử lý" variant="outline" onPress={() => onAccept(inc)} />}
              <Button small title="Xử lý" variant="soft" onPress={() => setHandling(inc)} />
              <Button small title="Đã xử lý" onPress={() => onResolve(inc)} />
            </View>
          )}
        </Card>
      ))}
      {old.length > 0 && <Button small variant="outline" icon="time-outline" title={history ? "Ẩn lịch sử" : `Xem lịch sử (${old.length})`} onPress={() => setHistory((v) => !v)} />}
      <IncidentHandleSheet incident={handling} onClose={() => setHandling(null)} onSaved={onSaved} />
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
          <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 }}>
            <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: colors.text, flex: 1 }} numberOfLines={1}>Báo sự cố · cụ {name}</Text>
              <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={8}><Text style={{ color: colors.muted, fontWeight: "700" }}>Đóng</Text></Pressable>
            </View>
            {!!error && <Notice text={error} tone="error" />}
            <Chips value={type} onChange={setType} options={TYPES} />
            <Field label="Mô tả" value={text} onChangeText={setText} multiline />
            <Button title="Gửi báo cáo" variant="danger" icon="warning-outline" onPress={() => void send()} loading={saving} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
