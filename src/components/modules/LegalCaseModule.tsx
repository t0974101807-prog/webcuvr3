import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function LegalCaseModule({ title = "Legal Case", subtitle, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle}>{children}</ModuleShell>;
}
