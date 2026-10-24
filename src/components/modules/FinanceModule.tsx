import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function FinanceModule({ title = "Finance", subtitle, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle}>{children}</ModuleShell>;
}
