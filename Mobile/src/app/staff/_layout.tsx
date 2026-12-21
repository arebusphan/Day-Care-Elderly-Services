import { ChatBubble } from "@/components/ChatBubble";
import { RoleTabs } from "@/components/TabsLayout";

export default function StaffTabs() {
  return (
    <RoleTabs
      role="staff"
      overlay={<ChatBubble />}
      tabs={[
        { name: "elderly", title: "Cụ hôm nay", icon: "people-outline" },
        { name: "medication", title: "Thuốc", icon: "medkit-outline", headerTitle: "Kế hoạch thuốc" },
        { name: "me", title: "Tôi", icon: "person-circle-outline", headerTitle: "Tài khoản" },
      ]}
    />
  );
}
