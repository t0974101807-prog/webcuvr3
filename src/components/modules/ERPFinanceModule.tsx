import React from "react";
import FinanceManagementView from "../FinanceManagementView";
import SecurityView from "../SecurityView";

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
    return <FinanceManagementView language={language} user={user} />;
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
