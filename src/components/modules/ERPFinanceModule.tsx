import React from "react";
import FinanceManagementView from "../FinanceManagementView";
import SecurityView from "../SecurityView";
import { FinanceModule } from "./ERPModuleRegistry";

export type ERPFinanceModuleProps = {
  activeTab: string;
  language: "vi" | "en";
  user: any;
  records: any[];
  users: any[];
  events: any[];
  offices: any[];
};

export function ERPFinanceModule({
  activeTab,
  language,
  user,
  records,
  users,
  events,
  offices,
}: ERPFinanceModuleProps) {
  if (activeTab === "finance") {
    return (
      <FinanceModule
        title={language === "vi" ? "Quản lý tài chính" : "Finance management"}
        subtitle={language === "vi" ? "Revenue · expenses · KPI" : "Revenue · expenses · KPI"}
      >
        <FinanceManagementView language={language} user={user} />
      </FinanceModule>
    );
  }

  if (activeTab === "finance_kpi") {
    return (
      <SecurityView
        language={language}
        records={records}
        users={users}
        events={events}
        user={user}
        offices={offices}
        defaultTab="finance_kpi"
      />
    );
  }

  return null;
}
