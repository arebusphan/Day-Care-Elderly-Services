import { MeScreen } from "@/components/MeScreen";

export default function FamilyMe() {
  return <MeScreen extra={[
    { label: "Hóa đơn & chi phí", icon: "document-text-outline", href: "/invoices" },
    { label: "Đánh giá dịch vụ", icon: "star-outline", href: "/feedback" },
  ]} />;
}
