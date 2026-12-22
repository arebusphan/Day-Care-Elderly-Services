import { View } from "react-native";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { MeScreen } from "@/components/MeScreen";

export default function FamilyMe() {
  return <View style={{ flex: 1 }}><FamilyTopBar title="Tài khoản" /><MeScreen extra={[
    { label: "Người thân của tôi", icon: "people-outline", href: "/family-elderly", tone: "teal" },
    { label: "Hóa đơn & chi phí", icon: "document-text-outline", href: "/invoices", tone: "blue" },
    { label: "Đánh giá dịch vụ", icon: "star-outline", href: "/feedback", tone: "pink" },
  ]} /></View>;
}
