import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function DashboardModule({ title = "Dashboard", subtitle, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle} className="overflow-hidden">{children}</ModuleShell>;
}
