import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { Text } from "./AppText";
import { Sheet } from "./Sheet";
import { Badge, Button, Card, Chips, colors, Empty, Field, KeyValue, Loading, Notice, s, Section } from "./ui";
import { timeLabel } from "@/lib/api";
import { familyMoreApi } from "@/lib/services2";
import { familyExtraApi } from "@/lib/services3";
import {
  handoverDirectionLabels, handoverStatus, shuttleDirectionLabels, shuttleStatus,
  type HomeHandover, type ShuttleDirection, type ShuttleRegistration,
} from "@/lib/types3";

/**
 * Gia đình › Đưa đón của 1 người thân (giống web FamilyAttendanceView + FamilyShuttlePanel):
 * - xác nhận / báo sai lượt bàn giao tại nhà hôm nay (BR-HO-02..05)
 * - đăng ký / hủy dịch vụ xe đưa đón
 */
export function ShuttleTab({ elderlyId, onMessage }: { elderlyId: number; onMessage: (text: string, tone: "ok" | "error") => void }) {
  const [handovers, setHandovers] = useState<HomeHandover[] | null>(null);
  const [regs, setRegs] = useState<ShuttleRegistration[]>([]);
  const [address, setAddress] = useState("");
  const [form, setForm] = useState<null | { address: string; direction: ShuttleDirection; wheelchair: boolean; assist: boolean; notes: string }>(null);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<null | { kind: "dispute"; h: HomeHandover } | { kind: "cancel"; r: ShuttleRegistration }>(null);

  const load = useCallback(async () => {
    try {
      const [h, r, p] = await Promise.all([
        familyExtraApi.handovers(), familyExtraApi.shuttle(), familyMoreApi.profile(elderlyId).catch(() => null),
      ]);
      setHandovers(h.filter((x) => x.elderlyId === elderlyId));
      setRegs(r.filter((x) => x.elderlyId === elderlyId));
      setAddress(p?.address ?? "");
    } catch (err) { onMessage(err instanceof Error ? err.message : "Không tải được thông tin đưa đón.", "error"); setHandovers([]); }
  }, [elderlyId, onMessage]);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["attendance"], load);

  const confirm = async (h: HomeHandover) => {
    setSaving(true);
    try { await familyExtraApi.confirmHandover(h.handoverId, true); onMessage(h.direction === "Pickup" ? "Đã xác nhận giao cụ cho xe." : "Đã xác nhận nhận cụ về nhà.", "ok"); await load(); }
    catch (err) { onMessage(err instanceof Error ? err.message : "Không gửi được phản hồi.", "error"); }
    finally { setSaving(false); }
  };
  const submit = async () => {
    if (!form) return;
    if (form.address.trim().length < 5) { onMessage("Vui lòng nhập địa chỉ đón / trả (ít nhất 5 ký tự).", "error"); return; }
    setSaving(true);
    try {
      await familyExtraApi.registerShuttle({ elderlyId, pickupAddress: form.address.trim(), direction: form.direction, hasWheelchair: form.wheelchair, needsBoardingAssistance: form.assist, notes: form.notes.trim() || undefined });
      onMessage("Đã gửi đăng ký đưa đón. Trung tâm sẽ duyệt và báo lại.", "ok"); setForm(null); await load();
    } catch (err) { onMessage(err instanceof Error ? err.message : "Không gửi được đăng ký.", "error"); }
    finally { setSaving(false); }
  };

  if (handovers === null) return <Loading />;
  const current = regs.find((r) => r.status === "Pending" || r.status === "Approved") ?? null;
  const past = regs.filter((r) => r !== current).slice(0, 3);
  return (
    <>
      <Section title="Bàn giao hôm nay" />
      {handovers.length === 0 ? <Empty text="Hôm nay chưa có lượt đón / trả tại nhà." /> : handovers.map((h) => {
        const [label, tone] = handoverStatus[h.confirmStatus];
        const pickup = h.direction === "Pickup";
        const canConfirm = h.confirmStatus === "Pending";
        const canDispute = canConfirm || h.confirmStatus === "AutoConfirmed";
        return (
          <Card key={h.handoverId} style={{ borderColor: canConfirm ? "#fcd34d" : colors.line }}>
            <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap", gap: 6 }]}>
              <View style={[s.row, { gap: 6 }]}>
                <Ionicons name={pickup ? "bus-outline" : "home-outline"} size={18} color={colors.primaryDark} />
                <Text style={{ fontWeight: "700", color: colors.text }}>{handoverDirectionLabels[h.direction]} lúc {timeLabel(h.handedAt)}</Text>
              </View>
              <Badge text={label} tone={tone} />
            </View>
            <Text style={[s.muted, { marginTop: 6 }]}>Nhân viên: {h.handledByName}{h.notes ? ` · ${h.notes}` : ""}</Text>
            {canConfirm && <Text style={{ color: "#b45309", fontSize: 12.5, marginTop: 4 }}>Vui lòng phản hồi trước {timeLabel(h.confirmDeadline)}, sau đó hệ thống tự xác nhận.</Text>}
            {!!h.disputeReason && <Text style={{ color: colors.danger, fontSize: 12.5, marginTop: 4 }}>Lý do báo sai: {h.disputeReason}</Text>}
            {canDispute && (
              <View style={[s.row, { gap: 8, marginTop: 10 }]}>
                {canConfirm && <Button small title={pickup ? "Đã giao cụ" : "Đã nhận cụ"} icon="checkmark" loading={saving} onPress={() => void confirm(h)} style={{ flex: 2 }} />}
                <Button small variant="dangerOutline" title="Báo sai" onPress={() => setSheet({ kind: "dispute", h })} style={{ flex: 1 }} />
              </View>
            )}
          </Card>
        );
      })}

      <Section title="Dịch vụ xe đưa đón" />
      {current ? (
        <Card>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>{shuttleDirectionLabels[current.direction]}</Text>
            <Badge text={shuttleStatus[current.status][0]} tone={shuttleStatus[current.status][1]} />
          </View>
          <View style={{ marginTop: 8 }}>
            <KeyValue label="Địa chỉ" value={current.pickupAddress} />
            <KeyValue label="Xe lăn" value={current.hasWheelchair ? "Có" : "Không"} />
            <KeyValue label="Cần hỗ trợ lên xe" value={current.needsBoardingAssistance ? "Có" : "Không"} last={!current.notes && !current.reviewNote} />
            {!!current.notes && <KeyValue label="Ghi chú" value={current.notes} last={!current.reviewNote} />}
            {!!current.reviewNote && <KeyValue label="Trung tâm" value={current.reviewNote} last />}
          </View>
          <Button small variant="dangerOutline" title="Hủy đưa đón" icon="close" style={{ marginTop: 10 }} onPress={() => setSheet({ kind: "cancel", r: current })} />
        </Card>
      ) : form ? (
        <Card>
          <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15, marginBottom: 12 }}>Đăng ký xe đưa đón</Text>
          <Field label="Địa chỉ đón / trả" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} multiline />
          <Text style={s.label}>Chiều</Text>
          <Chips value={form.direction} onChange={(v) => setForm({ ...form, direction: v })} options={(Object.keys(shuttleDirectionLabels) as ShuttleDirection[]).map((d) => ({ value: d, label: shuttleDirectionLabels[d] }))} />
          {([["wheelchair", "Cụ dùng xe lăn"], ["assist", "Cần hỗ trợ lên / xuống xe"]] as const).map(([k, label]) => (
            <View key={k} style={[s.row, { justifyContent: "space-between", marginBottom: 8 }]}>
              <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }}>{label}</Text>
              <Switch value={form[k]} onValueChange={(v) => setForm({ ...form, [k]: v })} trackColor={{ true: colors.primary, false: "#cbd5e1" }} thumbColor="#fff" />
            </View>
          ))}
          <Field label="Ghi chú (không bắt buộc)" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} placeholder="VD: nhà trong hẻm, gọi trước 10 phút" />
          <View style={[s.row, { gap: 10 }]}>
            <Button title="Hủy" variant="outline" onPress={() => setForm(null)} style={{ flex: 1 }} />
            <Button title="Gửi đăng ký" onPress={() => void submit()} loading={saving} style={{ flex: 2 }} />
          </View>
        </Card>
      ) : (
        <>
          <Notice tone="info" icon="bus-outline" text="Trung tâm đón cụ tại nhà buổi sáng và trả về buổi chiều. Gia đình xác nhận mỗi lượt bàn giao trong app." />
          <Button title="Đăng ký xe đưa đón" icon="add" variant="soft" style={{ paddingVertical: 13 }}
            onPress={() => setForm({ address, direction: "Both", wheelchair: false, assist: false, notes: "" })} />
        </>
      )}
      {past.length > 0 && (
        <Card style={{ paddingVertical: 4, marginTop: 12 }}>
          {past.map((r, i) => (
            <Pressable key={r.registrationId} disabled style={[s.row, { gap: 10, paddingVertical: 10, borderBottomWidth: i === past.length - 1 ? 0 : 1, borderColor: "#f1f5f9" }]}>
              <Text style={{ flex: 1, color: colors.text, fontSize: 13 }}>{shuttleDirectionLabels[r.direction]}{r.reviewNote ? ` · ${r.reviewNote}` : ""}</Text>
              <Badge text={shuttleStatus[r.status][0]} tone={shuttleStatus[r.status][1]} />
            </Pressable>
          ))}
        </Card>
      )}

      <Sheet visible={!!sheet}
        title={sheet?.kind === "dispute" ? "Báo sai lượt bàn giao" : "Hủy dịch vụ đưa đón?"}
        message={sheet?.kind === "dispute" ? `${handoverDirectionLabels[sheet.h.direction]} lúc ${timeLabel(sheet.h.handedAt)} · ${sheet.h.handledByName}` : "Có thể đăng ký lại sau nếu cần."}
        inputLabel={sheet?.kind === "dispute" ? "Lý do" : undefined}
        inputPlaceholder="VD: chưa thấy cụ về đến nhà, sai giờ…"
        confirmText={sheet?.kind === "dispute" ? "Gửi báo sai" : "Hủy đưa đón"} danger
        onCancel={() => setSheet(null)}
        onConfirm={async (text) => {
          if (!sheet) return;
          if (sheet.kind === "dispute") await familyExtraApi.confirmHandover(sheet.h.handoverId, false, text);
          else await familyExtraApi.cancelShuttle(sheet.r.registrationId);
          onMessage(sheet.kind === "dispute" ? "Đã gửi báo sai. Trung tâm sẽ kiểm tra và liên hệ." : "Đã hủy dịch vụ đưa đón.", "ok");
          setSheet(null); await load();
        }} />
    </>
  );
}
