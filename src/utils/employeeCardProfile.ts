export interface EmployeeCardProfileFields {
  name: string;
  staff_code?: string;
  title?: string;
  branch?: string;
  phone?: string;
  email?: string;
  start_date?: string;
  practice_areas?: string;
  avatar?: string;
}

export function buildEmployeeCardUpdatePayload(profile: EmployeeCardProfileFields) {
  return {
    name: profile.name,
    staff_code: profile.staff_code ?? "",
    title: profile.title ?? "",
    branch: profile.branch ?? "",
    phone: profile.phone ?? "",
    email: profile.email ?? "",
    start_date: profile.start_date ?? "",
    practice_areas: profile.practice_areas ?? "",
    avatar: profile.avatar ?? ""
  };
}
