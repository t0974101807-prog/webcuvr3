import React from "react";
import SystemOverviewDashboard from "./SystemOverviewDashboard";
import { GlobalSearch } from "../GlobalSearch";
import { SyncStatusDashboard } from "../SyncStatusDashboard";
import QRProfileManager from "../QRProfileManager";
import DocumentScanner from "../DocumentScanner";
import LegalDocumentsManager from "../LegalDocumentsManager";
import ToolsPage from "../ToolsPage";
import CustomCalendar from "../CustomCalendar";
import { AITrainingStudio } from "../AITrainingStudio";
import { DataAnalysisTool, DocumentRegistryModule } from "./ERPModuleRegistry";
import { fetchApi } from "../../utils/api";
import type { DashboardFinanceSummary, DashboardRecordSummary } from "../../modules/system/dashboardStats";

export type ERPOverviewModulesProps = {
  activeTab: string;
  language: "vi" | "en";
  user: any;
  users: any[];
  records: any[];
  isLoadingRecords: boolean;
  recordsLoadError: string | null;
  dashboardRecords: any[];
  dashboardCounts: { records: number; clients: number; personnel: number; auditLogs: number; recordStats?: DashboardRecordSummary; financialStats?: DashboardFinanceSummary } | null;
  events: any[];
  notifications: any[];
  myPermissions: Record<string, boolean> | null;
  setActiveTab: (tab: string) => void;
  customSetEvents: (value: any) => void;
  setHeaderInfo: (value: any) => void;
  updateRecords: (records: any[], selected?: any) => void;
  fetchDashboardRecords: () => Promise<void> | void;
};

export function ERPOverviewModules({
  activeTab,
  language,
  user,
  users,
  records,
  isLoadingRecords,
  recordsLoadError,
  dashboardRecords,
  dashboardCounts,
  events,
  notifications,
  myPermissions,
  setActiveTab,
  customSetEvents,
  setHeaderInfo,
  updateRecords,
  fetchDashboardRecords,
}: ERPOverviewModulesProps) {
  return (
    <>
      {activeTab === "dashboard" && (
        <SystemOverviewDashboard
          language={language}
          records={dashboardRecords}
          dashboardCounts={dashboardCounts}
          users={users}
          events={events}
          notifications={notifications}
          onRefresh={fetchDashboardRecords}
          onNavigate={(target) => {
            const targetTab = target === "hr_overview"
              ? "hr_overview"
              : target === "hr_profiles"
                ? "hr_profiles"
                : target === "finance_kpi"
                  ? "finance_kpi"
                  : target === "api"
                    ? "executive_center"
                    : target;
            setActiveTab(targetTab);
          }}
        />
      )}

      {activeTab === "global_search" && <GlobalSearch language={language} user={user} />}

      {activeTab === "sync_management" && <SyncStatusDashboard language={language} user={user} />}

      {activeTab === "qr_profiles" && (
        <QRProfileManager
          records={records}
          isLoadingRecords={isLoadingRecords}
          recordsLoadError={recordsLoadError}
          updateRecords={updateRecords}
          user={user}
          myPermissions={myPermissions}
        />
      )}

      {activeTab === "document_scanner" && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <DocumentScanner />
        </div>
      )}

      {activeTab === "legal_docs" && (
        <LegalDocumentsManager user={user} myPermissions={myPermissions} />
      )}

      {activeTab === "document_registry" && (
        <DocumentRegistryModule user={user} myPermissions={myPermissions} users={users} records={records} />
      )}

      {activeTab === "data_analysis" && (
        <DataAnalysisTool />
      )}

      {activeTab === "legal_tools" && (
        <ToolsPage isERP={true} user={user} />
      )}

      {activeTab === "calendar" && (
        <CustomCalendar
          language={language}
          user={user}
          myPermissions={myPermissions}
          users={users}
          records={records}
          events={events}
          setEvents={customSetEvents}
        />
      )}

      {activeTab === "ai_training" && (
        <AITrainingStudio
          language={language}
          fetchApi={fetchApi}
        />
      )}
    </>
  );
}
