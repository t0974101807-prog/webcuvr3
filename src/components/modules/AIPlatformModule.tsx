import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function AIPlatformModule({ title = "AI Platform", subtitle, actions, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle} actions={actions}>{children}</ModuleShell>;
}
