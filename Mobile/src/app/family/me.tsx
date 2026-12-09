import { MeScreen } from "@/components/MeScreen";

export default function FamilyMe() {
  return <MeScreen extra={[
    { label: "Dịch vụ của tôi", icon: "albums-outline", href: "/my-services" },
    { label: "Dịch vụ bổ sung", icon: "medkit-outline", href: "/addons" },
    { label: "Hóa đơn & chi phí", icon: "document-text-outline", href: "/invoices" },
    { label: "Đánh giá dịch vụ", icon: "star-outline", href: "/feedback" },
  ]} />;
}
