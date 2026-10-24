import { lazy, Suspense } from "react";
import { HRModule } from "./ERPModuleRegistry";
import SecurityView from "../SecurityView";

const LazyPayrollView = lazy(() => import("../../modules/payroll/PayrollView"));

export type ERPHRModuleProps = {
  activeTab: string;
  language: "vi" | "en";
  user: any;
  records: any[];
  users: any[];
  events: any[];
  offices: any[];
  myPermissions?: any;
};

export function ERPHRModule({
  activeTab,
  language,
  user,
  records,
  users,
  events,
  offices,
  myPermissions,
}: ERPHRModuleProps) {
  if (activeTab === "payroll") {
    return (
      <HRModule
        title={language === "vi" ? "Nhân sự & lương" : "HR & payroll"}
        subtitle={language === "vi" ? "Attendance · payroll · reviews" : "Attendance · payroll · reviews"}
      >
        <Suspense fallback={<div className="p-6 text-sm text-slate-500">Đang tải bảng lương...</div>}>
          <LazyPayrollView language={language} user={user} myPermissions={myPermissions} />
        </Suspense>
      </HRModule>
    );
  }

  const securityTab = activeTab === "employees"
    ? "hr_dashboard"
    : activeTab === "hr_overview"
      ? "lawfirm_overview"
      : activeTab === "hr_profiles"
        ? "hr_dashboard"
        : null;

  if (securityTab) {
    return (
      <SecurityView
        language={language}
        records={records}
        users={users}
        events={events}
        user={user}
        offices={offices}
        defaultTab={securityTab}
      />
    );
  }

  return null;
}
