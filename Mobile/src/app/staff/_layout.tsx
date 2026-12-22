import { ChatBubble } from "@/components/ChatBubble";
import { RoleTabs } from "@/components/TabsLayout";

export default function StaffTabs() {
  return (
    <RoleTabs
      role="staff"
      hideBar
      overlay={<ChatBubble bottom={16} />}
      tabs={[
        { name: "elderly", title: "Cụ hôm nay", icon: "people-outline", headerShown: false },
        { name: "medication", title: "Thuốc", icon: "medkit-outline", headerShown: false },
        { name: "me", title: "Tôi", icon: "person-circle-outline", headerShown: false },
      ]}
    />
  );
}
