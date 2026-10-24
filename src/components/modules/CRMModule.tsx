import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function CRMModule({ title = "CRM", subtitle, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle}>{children}</ModuleShell>;
}
