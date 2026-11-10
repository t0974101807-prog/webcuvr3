import React from "react";
import { ModuleShell, type ModuleShellProps } from "./ModuleShell";

export function ConsultationModule({ title = "Consultation Center", subtitle, actions, children }: ModuleShellProps) {
  return (
    <ModuleShell title={title} subtitle={subtitle} actions={actions}>
      <div className="px-4 sm:px-5 lg:px-6">{children}</div>
    </ModuleShell>
  );
}
