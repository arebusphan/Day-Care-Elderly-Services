import { MeScreen } from "@/components/MeScreen";

export default function StaffMe() {
  return <MeScreen extra={[
    { label: "Lịch & đơn nghỉ", icon: "calendar-outline", href: "/schedule" },
    { label: "Vật tư y tế", icon: "medkit-outline", href: "/supplies" },
  ]} />;
}
