import React from "react";
import ActivityLogsView from "../ActivityLogsView";
import { IotSmartGateway } from "../IotSmartGateway";
import LanTopologyView from "../LanTopologyView";
import MailCenterView from "../MailCenterView";
import MemoryMonitorView from "../MemoryMonitorView";
import SecurityView from "../SecurityView";

type AdminTab = "iot_gateway" | "company_settings" | "activity_logs" | "security" | "memory_monitor" | "lan_topology";

export type ERPAdminModuleProps = {
  activeTab: AdminTab;
  language: "vi" | "en";
  user: any;
  records: any[];
  users: any[];
  events: any[];
  offices: any[];
  canManageAccounts: boolean;
};

export function ERPAdminModule({
  activeTab,
  language,
  user,
  records,
  users,
  events,
  offices,
  canManageAccounts,
}: ERPAdminModuleProps) {
  if (activeTab === "iot_gateway") return <IotSmartGateway language={language} />;
  if (activeTab === "company_settings") {
    return <MailCenterView canManageAccounts={canManageAccounts} />;
  }
  if (activeTab === "activity_logs") {
    return <ActivityLogsView user={user} language={language} isEmbedded={true} />;
  }
  if (activeTab === "security") {
    return (
      <SecurityView
        language={language}
        records={records}
        users={users}
        events={events}
        user={user}
        offices={offices}
        defaultTab="monitor"
      />
    );
  }
  if (activeTab === "memory_monitor") return <MemoryMonitorView language={language} />;
  if (activeTab === "lan_topology") return <LanTopologyView language={language} />;
  return null;
}
