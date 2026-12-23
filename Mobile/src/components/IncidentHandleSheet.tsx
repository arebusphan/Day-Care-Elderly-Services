import Ionicons from "@expo/vector-icons/Ionicons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Button, Chips, colors, Field, Notice, s } from "@/components/ui";
import { api } from "@/lib/api";
import type { Incident } from "@/lib/types";

const DECISIONS = [
  { value: "Monitor", label: "Theo dõi tại trung tâm" },
  { value: "FirstAid", label: "Sơ cứu & xử trí y tế" },
  { value: "TransferHospital", label: "Chuyển viện cấp cứu" },
  { value: "ConsultFamily", label: "Liên hệ gia đình phối hợp" },
];

/** Chọn hướng xử lý và thêm ảnh cho 1 sự cố (chuyển viện phải chọn bác sĩ duyệt, giống web) */
export function IncidentHandleSheet({ incident, onClose, onSaved }: { incident: Incident | null; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const [decision, setDecision] = useState("");
  const [notes, setNotes] = useState("");
  const [hospital, setHospital] = useState("");
  const [doctor, setDoctor] = useState("");
  const [doctors, setDoctors] = useState<{ userId: number; fullName: string; isDoctor: boolean }[]>([]);
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!incident) return;
    setDecision(incident.medicalDecision ?? "");
    setNotes(incident.decisionNotes ?? "");
    setHospital(incident.hospitalName ?? "");
    setDoctor(""); setPhotos([]); setError(""); setSaving(false);
  }, [incident]);
  useEffect(() => {
    if (decision !== "TransferHospital" || doctors.length) return;
    api.get<{ userId: number; fullName: string; isDoctor: boolean }[]>("/api/incident-reports/medical-staff")
      .then((l) => setDoctors(l.filter((x) => x.isDoctor)))
      .catch(() => setError("Không tải được danh sách bác sĩ."));
  }, [decision, doctors.length]);

  const pick = async (camera: boolean) => {
    setError("");
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { setError("Chưa cho phép dùng camera."); return; }
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, allowsMultipleSelection: true });
    if (!result.canceled) setPhotos((cur) => [...cur, ...result.assets].slice(0, 5));
  };

  const save = async () => {
    if (!incident) return;
    const changed = !!decision && (decision !== (incident.medicalDecision ?? "") || notes.trim() !== (incident.decisionNotes ?? "") || hospital.trim() !== (incident.hospitalName ?? "") || !!doctor);
    if (!changed && !photos.length) { setError("Chọn hướng xử lý hoặc thêm ảnh."); return; }
    if (changed && decision === "TransferHospital" && !doctor) { setError("Chọn bác sĩ duyệt chuyển viện."); return; }
    setSaving(true); setError("");
    try {
      if (changed) {
        await api.patch(`/api/incident-reports/${incident.incidentId}/medical-decision`, {
          medicalDecision: decision,
          decisionNotes: notes.trim() || undefined,
          decisionBy: decision === "TransferHospital" ? Number(doctor) : undefined,
          hospitalName: decision === "TransferHospital" ? hospital.trim() : undefined,
        });
      }
      if (photos.length) await api.upload(`/api/incident-reports/${incident.incidentId}/photos`, "files", photos);
      await onSaved("Đã lưu xử lý sự cố.");
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Không lưu được."); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={!!incident} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
        <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "88%" }}>
          <View style={[s.row, { justifyContent: "space-between", marginBottom: 12 }]}>
            <Text style={{ fontSize: 17, fontWeight: "800", color: colors.text }}>Hướng xử lý</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}><Text style={{ color: colors.muted, fontWeight: "700" }}>Đóng</Text></Pressable>
          </View>
          {!!error && <Notice text={error} tone="error" />}
          <ScrollView keyboardShouldPersistTaps="handled">
            {DECISIONS.map((d) => {
              const on = decision === d.value;
              return (
                <Pressable key={d.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setDecision(d.value)}
                  style={{ borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "#fff", borderRadius: 12, padding: 11, marginBottom: 7 }}>
                  <Text style={{ color: on ? "#fff" : colors.text, fontWeight: "600", fontSize: 13.5 }}>{d.label}</Text>
                </Pressable>
              );
            })}
            {decision === "TransferHospital" && (
              <>
                <Text style={s.label}>Bác sĩ trưởng duyệt chuyển viện</Text>
                <Chips value={doctor} onChange={setDoctor} options={doctors.map((d) => ({ value: String(d.userId), label: d.fullName }))} />
                <Field label="Tên bệnh viện" value={hospital} onChangeText={setHospital} />
              </>
            )}
            <Field label="Ghi chú" value={notes} onChangeText={setNotes} multiline />
            <Text style={s.label}>Ảnh</Text>
            <View style={[s.row, { flexWrap: "wrap", gap: 8, marginBottom: 12 }]}>
              {[true, false].map((camera) => (
                <Pressable key={String(camera)} accessibilityRole="button" accessibilityLabel={camera ? "Chụp ảnh" : "Chọn ảnh"} onPress={() => void pick(camera)}
                  style={{ width: 64, height: 64, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={camera ? "camera-outline" : "image-outline"} size={24} color={colors.muted} />
                </Pressable>
              ))}
              {photos.map((p, i) => (
                <Pressable key={p.uri + i} accessibilityLabel="Bỏ ảnh" onPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))}>
                  <Image source={{ uri: p.uri }} style={{ width: 64, height: 64, borderRadius: 12 }} />
                  <Ionicons name="close-circle" size={20} color={colors.danger} style={{ position: "absolute", top: -6, right: -6 }} />
                </Pressable>
              ))}
            </View>
            <Button title="Lưu" onPress={() => void save()} loading={saving} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
