import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function DashboardModule({ title = "Dashboard", subtitle, actions, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle} actions={actions} className="overflow-clip">{children}</ModuleShell>;
}
