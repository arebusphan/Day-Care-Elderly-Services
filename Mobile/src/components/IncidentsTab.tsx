import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from "react-native";
import { Text } from "@/components/AppText";
import { Badge, Button, Card, Chips, colors, Empty, Field, Notice, s } from "@/components/ui";
import { dmLabel, timeLabel } from "@/lib/api";
import { incidentStatusLabels, incidentTypeLabels, severityLabels } from "@/lib/labels";
import type { Incident } from "@/lib/types";

const TYPES = [
  { value: "OTHER", label: "Sự cố khác" }, { value: "FALL", label: "Ngã" },
  { value: "STROKE", label: "Nghi đột quỵ (khẩn)" }, { value: "LOST", label: "Mất dấu (khẩn)" },
];

/** Tab Sự cố: chưa xong lên đầu; báo sự cố mới bằng hộp bật từ dưới. Care log đã chốt thì không báo thêm. */
export function IncidentsTab({ incidents, name, closed, onReport, onAccept, onResolve }: {
  incidents: Incident[]; name: string; closed: boolean;
  onReport: (type: string, text: string) => Promise<void>;
  onAccept: (incident: Incident) => void; onResolve: (incident: Incident) => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("OTHER");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const done = (i: Incident) => i.status === "Resolved";
  const list = [...incidents].sort((a, b) => Number(done(a)) - Number(done(b)) || b.occurredAt.localeCompare(a.occurredAt));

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
      {list.length === 0 ? <Empty text="Không có sự cố nào." /> : list.map((inc) => (
        <Card key={inc.incidentId} style={{ padding: 12, marginBottom: 8, borderLeftWidth: 4, borderLeftColor: done(inc) ? colors.faint : colors.danger, opacity: done(inc) ? 0.65 : 1 }}>
          <View style={[s.row, { justifyContent: "space-between", gap: 8 }]}>
            <Text style={{ fontWeight: "700", color: colors.text, flex: 1 }}>{incidentTypeLabels[inc.incidentType] ?? inc.incidentType}</Text>
            <Badge text={incidentStatusLabels[inc.status] ?? inc.status} tone={done(inc) ? "green" : inc.status === "InProgress" ? "orange" : "red"} />
          </View>
          <Text style={s.muted}>Mức {(severityLabels[inc.severity] ?? inc.severity).toLowerCase()} · {timeLabel(inc.occurredAt)} {dmLabel(inc.occurredAt)}</Text>
          <Text style={{ marginTop: 4, color: colors.text, fontSize: 13.5 }}>{inc.description}</Text>
          {!!inc.resolutionNotes && <Text style={[s.muted, { marginTop: 4 }]}>Kết quả: {inc.resolutionNotes}</Text>}
          {!done(inc) && (
            <View style={[s.row, { marginTop: 8, gap: 8 }]}>
              {inc.status === "Open" && <Button small title="Nhận xử lý" variant="outline" onPress={() => onAccept(inc)} />}
              <Button small title="Đã xử lý" onPress={() => onResolve(inc)} />
            </View>
          )}
        </Card>
      ))}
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
