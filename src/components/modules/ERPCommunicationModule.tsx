import type { ReactNode } from "react";
import { CallCenterAnalytics, KenhChatView } from "../erp/ERPModuleRegistry";
import { ConsultationModule } from "./ConsultationModule";

type ERPCommunicationTab = "call_center_analytics" | "kenh_chat";

export type ERPCommunicationModuleProps = {
  activeTab: ERPCommunicationTab;
  language: "vi" | "en";
  user: any;
  users: any[];
  actions?: ReactNode;
};

export function ERPCommunicationModule({ activeTab, language, user, users, actions }: ERPCommunicationModuleProps) {
  if (activeTab === "call_center_analytics") {
    return (
      <ConsultationModule
        title={language === "vi" ? "Phân tích call center" : "Call center analytics"}
        subtitle={language === "vi" ? "Cuộc gọi · kênh · chất lượng" : "Calls · channels · quality"}
        actions={actions}
      >
        <CallCenterAnalytics user={user} />
      </ConsultationModule>
    );
  }

  return (
    <ConsultationModule
      title={language === "vi" ? "Kênh chat" : "Chat channel"}
      subtitle={language === "vi" ? "Hỏi đáp · giao tiếp nội bộ" : "Q&A · internal communication"}
      actions={actions}
    >
      <KenhChatView language={language} user={user} users={users} />
    </ConsultationModule>
  );
}
