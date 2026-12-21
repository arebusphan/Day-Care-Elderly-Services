import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Avatar, Badge, Button, Card, colors, Empty, KeyValue, Loading, Notice, s } from "@/components/ui";
import { conditionLabels } from "@/lib/labels";
import { staffApi } from "@/lib/services";
import { staffMoreApi } from "@/lib/services2";
import type { ElderlyInGroup } from "@/lib/types";

const genderLabel: Record<string, string> = { Male: "Nam", Female: "Nữ" };
const stripe = (color: string) => ({ padding: 12, marginBottom: 8, borderLeftWidth: 4, borderLeftColor: color });
const title = (text: string, color: string = colors.text) => <Text style={{ fontWeight: "700", fontSize: 14, color, marginBottom: 4 }}>{text}</Text>;
const ageOf = (dob: string) => {
  const d = new Date(dob), now = new Date();
  const passed = now.getMonth() > d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() >= d.getDate());
  return now.getFullYear() - d.getFullYear() - (passed ? 0 : 1);
};

/** Staff › Hồ sơ 1 cụ trong nhóm (chỉ xem): lưu ý y tế, ghi chú chăm sóc, liên hệ khẩn cấp */
export default function StaffElderProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const elderlyId = Number(id);
  const [person, setPerson] = useState<ElderlyInGroup | null>(null);
  const [allergies, setAllergies] = useState<string | null>(null);
  const [conditions, setConditions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    staffApi.myGroup()
      .then((g) => setPerson(g.elderlyList.find((e) => e.elderlyId === elderlyId) ?? null))
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được hồ sơ."))
      .finally(() => setLoading(false));
    staffMoreApi.overview().then((o) => setAllergies(o.members.find((m) => m.elderlyId === elderlyId)?.allergies ?? null)).catch(() => undefined);
    staffApi.schedule(elderlyId).then((d) => setConditions(d.chronicConditions)).catch(() => undefined);
  }, [elderlyId]);

  if (loading) return <Loading />;
  if (!person) return <View style={{ padding: 12 }}>{error ? <Notice text={error} tone="error" /> : <Empty text="Cụ không thuộc nhóm của bạn hôm nay." />}</View>;
  const phone = person.emergencyContactPhone;
  return (
    <ScrollView contentContainerStyle={{ padding: 12 }}>
      <Card style={{ padding: 14, marginBottom: 8 }}>
        <View style={[s.row, { gap: 12 }]}>
          <Avatar name={person.fullName} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>Cụ {person.fullName}</Text>
            <Text style={[s.muted, { marginBottom: 6 }]}>
              {[person.gender ? genderLabel[person.gender] ?? person.gender : null, person.dateOfBirth ? `${ageOf(person.dateOfBirth)} tuổi` : null].filter(Boolean).join(" · ") || "Chưa có ngày sinh"}
            </Text>
            <View style={s.row}><Badge text={person.mobilityStatus === "Support" ? "Cần hỗ trợ" : "Tự đi lại"} tone={person.mobilityStatus === "Support" ? "orange" : "green"} /></View>
          </View>
        </View>
      </Card>
      <Card style={stripe(colors.danger)}>
        {title("Cần lưu ý", colors.danger)}
        <KeyValue label="Dị ứng" value={allergies || "Chưa ghi nhận"} />
        <KeyValue label="Bệnh nền" value={conditions.map((c) => conditionLabels[c] ?? c).join(", ") || "Chưa ghi nhận"} last />
      </Card>
      <Card style={stripe(colors.blue)}>
        {title("Ghi chú chăm sóc")}
        <Text style={{ color: colors.text, fontSize: 13.5 }}>{person.careNotes || "Chưa có ghi chú."}</Text>
      </Card>
      <Card style={stripe(colors.ok)}>
        {title("Liên hệ khẩn cấp")}
        <KeyValue label="Người thân" value={person.emergencyContactName || "—"} />
        <KeyValue label="Số điện thoại" value={phone || "—"} last />
        {!!phone && <Button title="Gọi" icon="call-outline" onPress={() => void Linking.openURL(`tel:${phone}`)} style={{ marginTop: 8 }} />}
      </Card>
    </ScrollView>
  );
}
