import { View } from "react-native";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { MeScreen } from "@/components/MeScreen";

export default function StaffMe() {
  return (
    <View style={{ flex: 1 }}>
      <FamilyTopBar title="Tài khoản" />
      <MeScreen extra={[
        { label: "Lịch & đơn nghỉ", icon: "calendar-outline", href: "/schedule" },
        { label: "Vật tư y tế", icon: "medkit-outline", href: "/supplies" },
      ]} />
    </View>
  );
}
