import { ChatBubble } from "@/components/ChatBubble";
import { RoleTabs } from "@/components/TabsLayout";

export default function FamilyTabs() {
  return (
    <RoleTabs
      role="family"
      hideBar
      overlay={<ChatBubble href="/family-messages" bottom={24} />}
      tabs={[
        { name: "index", title: "Tổng quan", icon: "home-outline", headerShown: false },
        { name: "packages", title: "Dịch vụ", icon: "pricetags-outline", headerShown: false },
        { name: "me", title: "Tôi", icon: "person-circle-outline", headerShown: false },
      ]}
    />
  );
}
