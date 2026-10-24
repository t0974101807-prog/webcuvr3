import React from "react";
import ConsultationCenter from "../ConsultationCenter";
import SupervisionDashboard from "../SupervisionDashboard";

type LegalPracticeTab = "consultation_center" | "supervision";

export type ERPLegalPracticeModuleProps = {
  activeTab: LegalPracticeTab;
  language: "vi" | "en";
  user: any;
  records: any[];
  events: any[];
  users: any[];
  updateRecords: (records: any[], selected?: any) => void;
  setEvents: React.Dispatch<React.SetStateAction<any[]>>;
  setViewingRecord: (record: any) => void;
  onNavigateToRecord: (record: any) => void;
  setActiveTab: (tab: string) => void;
  onStartMeeting: (dossierId: any, clientName: string) => void;
};

export function ERPLegalPracticeModule({
  activeTab,
  language,
  user,
  records,
  events,
  users,
  updateRecords,
  setEvents,
  setViewingRecord,
  onNavigateToRecord,
  setActiveTab,
  onStartMeeting,
}: ERPLegalPracticeModuleProps) {
  if (activeTab === "consultation_center") {
    return (
      <ConsultationCenter
        language={language}
        user={user}
        records={records}
        events={events}
        setEvents={setEvents}
        updateRecords={updateRecords}
        onStartMeeting={(dossierId, clientName) => onStartMeeting(dossierId, clientName ?? "")}
        onNavigateToRecord={(recordId) => {
          const found = records.find((record) => record.id === recordId);
          if (found) onNavigateToRecord(found);
        }}
      />
    );
  }

  if (activeTab === "supervision") {
    return (
      <SupervisionDashboard
        language={language}
        user={user}
        records={records}
        updateRecords={updateRecords}
        users={users}
        setViewingRecord={setViewingRecord}
        setActiveTab={setActiveTab}
      />
    );
  }

  return null;
}
