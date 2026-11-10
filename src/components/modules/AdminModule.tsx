import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function AdminModule({ title = "Administration", subtitle, actions, children }: ModuleShellProps) {
  return <ModuleShell title={title} subtitle={subtitle} actions={actions}>{children}</ModuleShell>;
}
