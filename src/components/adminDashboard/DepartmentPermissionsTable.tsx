interface PermissionDefinition {
  key: string;
  label: string;
  desc: string;
}

interface DepartmentPermission {
  label: string;
  permissions: Record<string, boolean>;
}

interface DepartmentPermissionsTableProps {
  permissions: PermissionDefinition[];
  departments: Record<string, DepartmentPermission>;
  onDepartmentsChange: (departments: Record<string, DepartmentPermission>) => void;
}

export default function DepartmentPermissionsTable({
  permissions,
  departments,
  onDepartmentsChange,
}: DepartmentPermissionsTableProps) {
  return (
    <table className="w-full text-left border-collapse">
      <thead>
        <tr className="bg-slate-100 text-slate-700 uppercase text-xs font-bold border-b border-gray-200">
          <th className="p-4 min-w-[200px] bg-slate-100 sticky left-0 z-10 border-r border-gray-200">Phòng ban / Bộ phận</th>
          {permissions.map((permission) => (
            <th key={permission.key} className="p-4 text-center min-w-[130px] border-r border-gray-200" title={permission.desc}>
              <div className="flex flex-col items-center gap-0.5">
                <span className="whitespace-nowrap">{permission.label}</span>
                <span className="text-[10px] text-gray-400 normal-case font-normal max-w-[110px] line-clamp-1">{permission.desc}</span>
              </div>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100 text-sm">
        {Object.keys(departments).map((departmentKey) => {
          const department = departments[departmentKey];
          return (
            <tr key={departmentKey} className="hover:bg-slate-50 transition-colors">
              <td className="p-4 font-semibold text-slate-800 bg-white sticky left-0 z-10 border-r border-gray-200 shadow-[2px_0_5px_rgba(0,0,0,0.02)]">
                <div className="flex flex-col">
                  <span>{department.label}</span>
                  <span className="text-xs text-gray-400 font-normal">@{departmentKey}</span>
                </div>
              </td>
              {permissions.map((permission) => {
                const hasAccess = department.permissions[permission.key];
                const isManagement = departmentKey === 'ban_giam_doc';
                return (
                  <td key={permission.key} className="p-4 text-center border-r border-gray-200">
                    <label className="inline-flex items-center justify-center cursor-pointer p-2 rounded-lg hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={hasAccess}
                        disabled={isManagement}
                        onChange={(event) => {
                          onDepartmentsChange({
                            ...departments,
                            [departmentKey]: {
                              ...department,
                              permissions: {
                                ...department.permissions,
                                [permission.key]: event.target.checked,
                              },
                            },
                          });
                        }}
                        className={`rounded border-gray-300 text-[var(--color-primary)] focus:ring-[var(--color-primary)] h-5 w-5 ${isManagement ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      />
                    </label>
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}