import React from 'react';
import DateInput from "../DateInput";
import {
  ChevronDown,
  CreditCard,
  Edit2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Type,
} from 'lucide-react';

import DatePickerInput from '../DatePickerInput';
import PasswordStrengthMeter from '../PasswordStrengthMeter';
import RolePermissionsMatrix from '../RolePermissionsMatrix';
import { translateRole } from '../ERP';
import { isAdminAccount } from '../../utils/personnelFilters';
import { numberToWords } from '../../utils/numberToWords';
import DepartmentPermissionsTable from './DepartmentPermissionsTable';
import { DEFAULT_DEPARTMENT_PERMISSIONS, PERMISSION_KEYS } from './departmentPermissions';
import { getFilteredPracticeAreas, PRACTICE_AREAS, ROLE_NAMES } from './personnelConfig';
import { fetchApi } from '../../utils/api';

export interface UsersManagementUser {
  id: number;
  username: string;
  name: string;
  role: string;
  title?: string;
  staff_code?: string;
  branch?: string;
  start_date?: string;
  contract_type?: string;
  contract_sign_date?: string;
  salary?: string;
  bonus?: string;
  manager_id?: string;
  password?: string;
  avatar?: string;
  phone?: string;
  email?: string;
  dob?: string;
  gender?: string;
  address?: string;
  case_id?: string;
  practice_areas?: string;
}

const SYSTEM_TITLES = [
  'Giám đốc',
  'Phó giám đốc',
  'Trưởng phòng',
  'Quản lý',
  'Quản trị viên',
  'Kiểm soát viên',
  'Kiểm soát chất lượng',
  'Kế toán',
  'Hành chính nhân sự',
  'Luật sư',
  'Chuyên viên pháp lý',
  'Trợ lý pháp lý',
  'Biên tập viên',
  'Luật sư Tập sự',
  'Thực tập sinh',
  'Nhân viên tư vấn',
  'IT - Quản trị hồ sơ',
  'Người dùng',
];

interface UsersManagementTabProps {
  users: UsersManagementUser[];
  editingUser: UsersManagementUser | null;
  usersSubTab: 'list' | 'vertical' | 'horizontal';
  setUsersSubTab: (tab: 'list' | 'vertical' | 'horizontal') => void;
  isAdding: boolean;
  setIsAdding: React.Dispatch<React.SetStateAction<boolean>>;
  setEditingUser: React.Dispatch<React.SetStateAction<UsersManagementUser | null>>;
  createOnlyUserAccounts: boolean;
  canManageUsers: boolean;
  offices: any[];
  language: string;
  showPracticeDropdown: boolean;
  setShowPracticeDropdown: React.Dispatch<React.SetStateAction<boolean>>;
  departmentPermissions: any;
  setDepartmentPermissions: React.Dispatch<React.SetStateAction<any>>;
  handleSaveUser: (e: React.FormEvent) => Promise<void> | void;
  handleEmployeeAvatarUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void> | void;
  isUploadingEmployeeAvatar: boolean;
  handleDeleteUser: (id: number) => Promise<void> | void;
  handleResetUserAccount: (id: number) => Promise<void> | void;
  setBusinessCardUser: (user: UsersManagementUser | null) => void;
  setEmployeeCardUser: (user: UsersManagementUser | null) => void;
  generateStaffCode: (title: string, userIndex: number) => string;
}

export default function UsersManagementTab({
  users,
  editingUser,
  usersSubTab,
  setUsersSubTab,
  isAdding,
  setIsAdding,
  setEditingUser,
  createOnlyUserAccounts,
  canManageUsers,
  offices,
  language,
  showPracticeDropdown,
  setShowPracticeDropdown,
  departmentPermissions,
  setDepartmentPermissions,
  handleSaveUser,
  handleEmployeeAvatarUpload,
  isUploadingEmployeeAvatar,
  handleDeleteUser,
  handleResetUserAccount,
  setBusinessCardUser,
  setEmployeeCardUser,
  generateStaffCode,
}: UsersManagementTabProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="text-xl font-bold text-[var(--color-text-dark)]">
            {createOnlyUserAccounts ? 'Tạo tài khoản nhân viên' : 'Quản lý tài khoản & Phân quyền'}
          </h3>
          <p className="text-sm text-gray-500">
            {createOnlyUserAccounts
              ? 'Tạo tài khoản nội bộ cho nhân viên theo chức danh được phép.'
              : 'Quản lý thông tin tài khoản nhân sự và điều chỉnh quyền truy cập phòng ban'}
          </p>
        </div>
        {!isAdding && !editingUser && canManageUsers && (
          <div className="flex gap-2">
            {usersSubTab === 'list' && (
              <button
                onClick={() => {
                  setEditingUser({ id: 0, username: '', name: '', role: 'user', password: '', practice_areas: '' });
                  setIsAdding(true);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold cursor-pointer shadow-sm"
              >
                <Plus size={18} /> Thêm mới
              </button>
            )}
          </div>
        )}
      </div>

      {!isAdding && !editingUser && canManageUsers && (
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setUsersSubTab('list')}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors cursor-pointer ${
              usersSubTab === 'list'
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Danh sách tài khoản
          </button>
          <button
            onClick={() => setUsersSubTab('vertical')}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors cursor-pointer ${
              usersSubTab === 'vertical'
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Phân quyền dọc · Chức danh
          </button>
          <button
            onClick={() => setUsersSubTab('horizontal')}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors cursor-pointer ${
              usersSubTab === 'horizontal'
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Phân quyền ngang · Phòng ban
          </button>
        </div>
      )}

      {(isAdding || editingUser) ? (
        <form onSubmit={handleSaveUser} className="bg-white p-6 rounded-lg shadow-md space-y-4">
          <h4 className="font-bold text-lg mb-4">
            {createOnlyUserAccounts ? 'Tạo tài khoản nhân viên mới' : isAdding ? 'Thêm người dùng mới' : 'Chỉnh sửa người dùng'}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tên đăng nhập</label>
              <div className="relative">
                <Type className="absolute left-3 top-3 text-gray-400" size={18} />
                <input
                  type="text"
                  required
                  value={editingUser?.username || ''}
                  onChange={(e) => setEditingUser((current) => current ? { ...current, username: e.target.value } : current)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Họ và tên</label>
              <div className="relative">
                <Type className="absolute left-3 top-3 text-gray-400" size={18} />
                <input
                  type="text"
                  required
                  value={editingUser?.name || ''}
                  onChange={(e) => setEditingUser((current) => current ? { ...current, name: e.target.value } : current)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                />
              </div>
            </div>
            <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h5 className="mb-3 text-sm font-bold text-[var(--color-primary)]">Thông tin hồ sơ nhân viên & thẻ</h5>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white text-2xl font-bold text-[var(--color-primary)]">
                    {editingUser?.avatar ? (
                      <img src={editingUser.avatar} alt="Ảnh nhân viên" className="h-full w-full object-cover" />
                    ) : (
                      (editingUser?.name || editingUser?.username || 'N').trim().charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">Ảnh đại diện trên thẻ</label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleEmployeeAvatarUpload}
                      disabled={isUploadingEmployeeAvatar}
                      className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[var(--color-primary)] file:px-3 file:py-2 file:font-semibold file:text-white hover:file:bg-[var(--color-primary-light)] disabled:opacity-60"
                    />
                    <p className="mt-1 text-xs text-slate-500">PNG, JPG hoặc WEBP · tối đa 5 MB {isUploadingEmployeeAvatar ? '· Đang tải ảnh...' : ''}</p>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Điện thoại</label>
                  <input
                    type="tel"
                    value={editingUser?.phone || ''}
                    onChange={(e) => setEditingUser((current) => current ? { ...current, phone: e.target.value } : current)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Email công việc</label>
                  <input
                    type="email"
                    value={editingUser?.email || ''}
                    onChange={(e) => setEditingUser((current) => current ? { ...current, email: e.target.value } : current)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Ngày sinh</label>
                  <DateInput
                    value={editingUser?.dob || ''}
                    onChange={(e) => setEditingUser((current) => current ? { ...current, dob: e.target.value } : current)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Giới tính</label>
                  <select
                    value={editingUser?.gender || ''}
                    onChange={(e) => setEditingUser((current) => current ? { ...current, gender: e.target.value } : current)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  >
                    <option value="">Chưa cập nhật</option>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                    <option value="other">Khác / Không tiết lộ</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Địa chỉ hồ sơ</label>
                  <input
                    type="text"
                    value={editingUser?.address || ''}
                    onChange={(e) => setEditingUser((current) => current ? { ...current, address: e.target.value } : current)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mật khẩu {editingUser?.id ? '(Để trống nếu không đổi)' : ''}</label>
              <div className="relative">
                <Type className="absolute left-3 top-3 text-gray-400" size={18} />
                <input
                  type="password"
                  required={!editingUser?.id}
                  value={editingUser?.password || ''}
                  onChange={(e) => setEditingUser((current) => current ? { ...current, password: e.target.value } : current)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                />
              </div>
              {editingUser?.password && <PasswordStrengthMeter password={editingUser.password} />}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Vai trò</label>
              <select
                value={editingUser?.role || 'user'}
                onChange={(e) => {
                  const newRole = e.target.value;
                  const filtered = getFilteredPracticeAreas(newRole, editingUser?.title || '');
                  let newAreas = editingUser?.practice_areas || '';
                  if (!newAreas && filtered.length > 0 && !['admin', 'director', 'deputyDirector', 'deputy_director'].includes(newRole)) {
                    newAreas = filtered[0].key;
                  }
                  setEditingUser((current) => current ? { ...current, role: newRole, practice_areas: newAreas } : current);
                }}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
              >
                {!createOnlyUserAccounts && <option value="admin">Admin (Quản trị viên)</option>}
                {!createOnlyUserAccounts && <option value="director">Director (Giám đốc)</option>}
                {!createOnlyUserAccounts && <option value="deputyDirector">Deputy Director (Phó giám đốc)</option>}
                {!createOnlyUserAccounts && <option value="head_of_department">Head of Department (Trưởng phòng)</option>}
                {!createOnlyUserAccounts && <option value="manager">Manager (Quản lý)</option>}
                {!createOnlyUserAccounts && <option value="prosecutor">Quality Controller (Kiểm soát chất lượng)</option>}
                {!createOnlyUserAccounts && <option value="controller">Controller (Kiểm soát viên)</option>}
                <option value="lawyer">Lawyer (Luật sư)</option>
                <option value="specialist">Specialist (Chuyên viên pháp lý)</option>
                <option value="legal_associate">Legal Associate (Trợ lý pháp lý)</option>
                {!createOnlyUserAccounts && <option value="accountant">Accountant (Kế toán)</option>}
                {!createOnlyUserAccounts && <option value="hr_admin">HR Administrator (Hành chính nhân sự)</option>}
                {!createOnlyUserAccounts && <option value="editor">Editor (Biên tập viên)</option>}
                <option value="trainee_lawyer">Trainee Lawyer (Luật sư Tập sự)</option>
                <option value="legal_intern">Legal Intern (Thực tập sinh)</option>
                <option value="consultant">Consultant (Nhân viên tư vấn)</option>
                {!createOnlyUserAccounts && <option value="uploader">Uploader (IT - Quản trị hồ sơ)</option>}
                <option value="user">User (Người dùng)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Chức danh</label>
              <select
                value={editingUser?.title || ''}
                onChange={(e) => {
                  const newTitle = e.target.value;
                  setEditingUser((prev) => {
                    if (!prev) return prev;
                    const nextId = prev.id || (users.length > 0 ? Math.max(...users.map((u) => u.id)) + 1 : 1);
                    const filtered = getFilteredPracticeAreas(prev.role || 'user', newTitle);
                    let newAreas = prev.practice_areas || '';
                    if (!newAreas && filtered.length > 0 && !['admin', 'director', 'deputyDirector', 'deputy_director'].includes(prev.role || '')) {
                      newAreas = filtered[0].key;
                    }

                    return {
                      ...prev,
                      title: newTitle,
                      practice_areas: newAreas,
                      staff_code: prev.id && prev.staff_code ? prev.staff_code : generateStaffCode(newTitle, nextId),
                    };
                  });
                }}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
              >
                <option value="">Chọn chức danh</option>
                {SYSTEM_TITLES.map((title, index) => (
                  <option key={index} value={title}>{title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mã nhân sự</label>
              <input
                type="text"
                value={editingUser?.staff_code || ''}
                onChange={(e) => setEditingUser((prev) => prev ? { ...prev, staff_code: e.target.value } : prev)}
                placeholder="(Sẽ tạo tự động theo chức danh)"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
            </div>
            {canManageUsers && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bảng lương</label>
                <input
                  type="text"
                  value={editingUser?.salary ? Number(String(editingUser.salary).replace(/[^0-9]/g, '')).toLocaleString('en-US') : ''}
                  onChange={(e) => setEditingUser((current) => current ? { ...current, salary: e.target.value.replace(/[^0-9]/g, '') } : current)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none font-mono"
                  placeholder="VD: 10,000,000"
                />
                {(editingUser?.salary && Number(String(editingUser.salary).replace(/[^0-9]/g, '')) > 0) ? (
                  <p className="text-xs text-gray-500 mt-1 italic">
                    Bằng chữ: {numberToWords(Number(String(editingUser.salary).replace(/[^0-9]/g, '')))}
                  </p>
                ) : null}
              </div>
            )}
            {canManageUsers && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phần thưởng (Bonus)</label>
                <input
                  type="text"
                  value={editingUser?.bonus ? Number(String(editingUser.bonus).replace(/[^0-9]/g, '')).toLocaleString('en-US') : ''}
                  onChange={(e) => setEditingUser((current) => current ? { ...current, bonus: e.target.value.replace(/[^0-9]/g, '') } : current)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none font-mono"
                  placeholder="VD: 2,000,000"
                />
                {(editingUser?.bonus && Number(String(editingUser.bonus).replace(/[^0-9]/g, '')) > 0) ? (
                  <p className="text-xs text-gray-500 mt-1 italic">
                    Bằng chữ: {numberToWords(Number(String(editingUser.bonus).replace(/[^0-9]/g, '')))}
                  </p>
                ) : null}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Chi nhánh</label>
              <select
                value={editingUser?.branch || ''}
                onChange={(e) => setEditingUser((current) => current ? { ...current, branch: e.target.value } : current)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
              >
                <option value="">-- Chọn chi nhánh --</option>
                {offices && offices.length > 0 ? (
                  offices.map((off: any) => (
                    <option key={off.id} value={off.name}>{off.name}</option>
                  ))
                ) : (
                  <>
                    <option value="Chi nhánh Hà Nội">Chi nhánh Hà Nội</option>
                    <option value="Chi nhánh Đà Nẵng">Chi nhánh Đà Nẵng</option>
                    <option value="Trụ sở chính TP. Hồ Chí Minh">Trụ sở chính TP. Hồ Chí Minh</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Ngày vào làm</label>
              <DatePickerInput
                value={editingUser?.start_date || ''}
                onChange={(val: string) => setEditingUser((current) => current ? { ...current, start_date: val } : current)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Loại HĐLĐ</label>
              <select
                value={editingUser?.contract_type || ''}
                onChange={(e) => setEditingUser((current) => current ? { ...current, contract_type: e.target.value } : current)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none bg-white font-medium text-slate-800"
              >
                <option value="">-- Chọn loại hợp đồng --</option>
                <option value="Chính thức">Chính thức</option>
                <option value="Thử việc">Thử việc</option>
                <option value="Cộng tác viên">Cộng tác viên</option>
                <option value="Thời vụ">Thời vụ</option>
                <option value="Khác">Khác</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Ngày ký HĐLĐ</label>
              <DatePickerInput
                value={editingUser?.contract_sign_date || ''}
                onChange={(val: string) => setEditingUser((current) => current ? { ...current, contract_sign_date: val } : current)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Người quản lý trực tiếp</label>
              <select
                value={editingUser?.manager_id || ''}
                onChange={(e) => setEditingUser((current) => current ? { ...current, manager_id: e.target.value } : current)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none bg-white text-slate-800 font-medium"
              >
                <option value="">-- Không có (Hoặc tự quản lý) --</option>
                {users
                  .filter((u) => u.id !== editingUser?.id && u.role !== 'admin' && u.username !== 'admin' && ['director', 'deputy_director', 'deputyDirector', 'head_of_department', 'manager', 'controller'].includes(u.role))
                  .map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.title || u.role})</option>
                  ))}
              </select>
            </div>

            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-1">Phòng, Ban / Lĩnh vực chuyên môn</label>
              <button
                type="button"
                onClick={() => setShowPracticeDropdown((value) => !value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none bg-white text-slate-800 font-medium text-left flex justify-between items-center cursor-pointer min-h-[42px]"
              >
                <span className="truncate">
                  {editingUser?.practice_areas ? (
                    editingUser.practice_areas.split(',').filter(Boolean).map((key: string) => {
                      const areaObj = PRACTICE_AREAS.find((pa) => pa.key === key);
                      return areaObj ? areaObj.label : key;
                    }).join(', ')
                  ) : '-- Chọn phòng ban / lĩnh vực chuyên môn --'}
                </span>
                <ChevronDown size={18} className={`text-gray-500 transition-transform ${showPracticeDropdown ? 'rotate-180' : ''}`} />
              </button>
              {showPracticeDropdown && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowPracticeDropdown(false)} />
                  <div className="absolute right-0 left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-50 max-h-80 overflow-y-auto p-3 space-y-3">
                    {(() => {
                      const filtered = getFilteredPracticeAreas(editingUser?.role || 'user', editingUser?.title || '');
                      const currentKeys = editingUser?.practice_areas ? editingUser.practice_areas.split(',').filter(Boolean) : [];
                      const displayedAreas = PRACTICE_AREAS.filter((area) =>
                        filtered.some((fa) => fa.key === area.key) || currentKeys.includes(area.key)
                      );
                      return displayedAreas.map((area) => {
                        const currentAreas = editingUser?.practice_areas ? editingUser.practice_areas.split(',').filter(Boolean) : [];
                        const isChecked = currentAreas.includes(area.key);
                        return (
                          <label key={area.key} className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors border border-transparent hover:border-slate-100">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                let newAreas: string[];
                                if (e.target.checked) {
                                  newAreas = [...currentAreas, area.key];
                                } else {
                                  newAreas = currentAreas.filter((k) => k !== area.key);
                                }
                                setEditingUser((current) => current ? { ...current, practice_areas: newAreas.join(',') } : current);
                              }}
                              className="mt-1 rounded border-gray-300 text-[var(--color-primary)] focus:ring-[var(--color-primary)] h-4 w-4 shrink-0"
                            />
                            <div className="flex flex-col">
                              <span className="font-semibold text-slate-800 text-sm">{area.label}</span>
                            </div>
                          </label>
                        );
                      });
                    })()}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={() => {
                setEditingUser(null);
                setIsAdding(false);
              }}
              className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors"
            >
              <Save size={18} /> Lưu thay đổi
            </button>
          </div>
        </form>
      ) : usersSubTab === 'vertical' ? (
        <RolePermissionsMatrix />
      ) : usersSubTab === 'horizontal' ? (
        <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <h4 className="font-bold text-lg text-slate-800">Ma trận phân quyền theo Phòng ban</h4>
              <p className="text-sm text-slate-500">Cấu hình các module chức năng được phép truy cập cho từng phòng ban chuyên môn và vận hành.</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  if (!window.confirm('Bạn có chắc chắn muốn khôi phục ma trận quyền về mặc định không?')) return;
                  try {
                    const response = await fetchApi('/api/department-permissions', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ permissions: DEFAULT_DEPARTMENT_PERMISSIONS }),
                    });
                    const payload = await response.json().catch(() => null);
                    if (!response.ok || !payload?.success) throw new Error(payload?.error || 'Không thể khôi phục ma trận phân quyền.');
                    setDepartmentPermissions(payload.permissions);
                    localStorage.setItem('dept_permissions', JSON.stringify(payload.permissions));
                  } catch (error: any) {
                    alert(error?.message || 'Không thể khôi phục ma trận phân quyền.');
                  }
                }}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium cursor-pointer"
              >
                Khôi phục mặc định
              </button>
              <button
                onClick={async () => {
                  try {
                    const response = await fetchApi('/api/department-permissions', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ permissions: departmentPermissions }),
                    });
                    const payload = await response.json().catch(() => null);
                    if (!response.ok || !payload?.success) throw new Error(payload?.error || 'Không thể lưu ma trận phân quyền phòng ban.');
                    localStorage.setItem('dept_permissions', JSON.stringify(payload.permissions));
                    setDepartmentPermissions(payload.permissions);
                    alert('Đã lưu cấu hình ma trận phân quyền phòng ban thành công!');
                  } catch (error: any) {
                    alert(error?.message || 'Không thể lưu ma trận phân quyền phòng ban.');
                  }
                }}
                className="px-4 py-2 text-sm bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors font-semibold cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <Save size={16} /> Lưu ma trận
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg text-sm text-slate-600">
            <div className="flex items-start gap-2">
              <div className="w-4 h-4 rounded bg-emerald-500 shrink-0 mt-0.5 flex items-center justify-center text-white text-[10px]">✓</div>
              <div>
                <span className="font-semibold text-slate-700">Có quyền truy cập:</span> Nhân sự thuộc phòng ban này sẽ được tự động kích hoạt module tương ứng trên ERP.
              </div>
            </div>
            <div className="flex items-start gap-2">
              <div className="w-4 h-4 rounded border border-gray-300 bg-white shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-700">Không có quyền:</span> Module sẽ bị ẩn hoặc chặn quyền truy cập đối với các tài khoản thông thường.
              </div>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-blue-500 shrink-0 font-bold">★</span>
              <div>
                <span className="font-semibold text-slate-700">Quản trị viên & Ban Giám đốc:</span> Mặc định luôn có toàn quyền truy cập bất kể cấu hình ma trận.
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-lg shadow-sm">
            <DepartmentPermissionsTable
              permissions={PERMISSION_KEYS}
              departments={departmentPermissions}
              onDepartmentsChange={setDepartmentPermissions}
            />
          </div>

          <p className="text-xs text-gray-400 italic text-right mt-2">
            * Cấu hình ma trận được lưu trên backend; các phân hệ ERP tiếp tục sử dụng dữ liệu hồ sơ và quyền theo vai trò hiện có.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...users]
            .filter((u) => (u.role || '').toLowerCase() !== 'client')
            .sort((a, b) => (isAdminAccount(a) ? -1 : 0) - (isAdminAccount(b) ? -1 : 0))
            .map((u) => (
              <div key={u.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className={`px-2 py-1 rounded-lg text-xs font-bold ${u.role === 'pending' || !u.role ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' : 'bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1'}`}>
                      {u.role === 'pending' || !u.role ? (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 inline-block animate-pulse"></span> Pending
                        </>
                      ) : (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span> Live
                        </>
                      )}
                    </span>
                    <span className={`px-2 py-1 rounded-lg text-xs font-bold ${u.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                      {u.role === 'admin' ? 'ADMIN' : 'USER'}
                    </span>
                    {u.title && (
                      <span className="px-2 py-1 rounded-lg text-xs font-bold bg-gray-100 text-gray-700">
                        {translateRole(u.title, language)}
                      </span>
                    )}
                    {!u.title && u.role && (
                      <span className="px-2 py-1 rounded-lg text-xs font-bold bg-gray-100 text-gray-700">
                        {translateRole(ROLE_NAMES[u.role] || u.role, language)}
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-[var(--color-text-dark)] mb-1">{u.name}</h4>
                  <p className="text-sm text-gray-600">@{u.username}</p>
                  {u.practice_areas && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {u.practice_areas.split(',').filter(Boolean).map((areaKey: string) => {
                        const areaObj = PRACTICE_AREAS.find((pa) => pa.key === areaKey);
                        return areaObj ? (
                          <span key={areaKey} className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-semibold" title={areaObj.desc}>
                            {areaObj.label}
                          </span>
                        ) : null;
                      })}
                    </div>
                  )}

                  {canManageUsers && (u.salary || u.bonus) && (
                    <div className="mt-3 p-3 bg-gray-50 rounded-lg text-sm border border-gray-100">
                      {u.salary && (
                        <div className="flex justify-between mb-1">
                          <span className="text-gray-600">Lương:</span>
                          <span className="font-semibold text-[var(--color-text-dark)]">
                            {Number(String(u.salary).replace(/[^0-9]/g, '')).toLocaleString('en-US')} VNĐ
                          </span>
                        </div>
                      )}
                      {u.bonus && (
                        <div className="flex justify-between">
                          <span className="text-gray-600">Thưởng:</span>
                          <span className="font-semibold text-green-600">
                            {Number(String(u.bonus).replace(/[^0-9]/g, '')).toLocaleString('en-US')} VNĐ
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
                  <button
                    onClick={() => setBusinessCardUser(u)}
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    title="Tạo danh thiếp cá nhân"
                  >
                    <CreditCard size={17} /> <span className="hidden sm:inline">Danh thiếp</span>
                  </button>
                  <button
                    onClick={() => setEmployeeCardUser(u)}
                    className="inline-flex items-center gap-2 rounded-md border border-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-slate-50"
                    title="Tạo file mềm hoặc in thẻ nhân viên"
                  >
                    <CreditCard size={17} /> <span className="hidden sm:inline">Thẻ nhân viên</span>
                  </button>
                  {!isAdminAccount(u) && (
                    <button
                      onClick={() => handleResetUserAccount(u.id)}
                      className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                      title="Khôi phục tài khoản (Reset mật khẩu & Thiết bị)"
                    >
                      <RefreshCw size={18} />
                    </button>
                  )}
                  <button
                    onClick={() => setEditingUser({ ...u, password: '' })}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Edit2 size={18} />
                  </button>
                  {!isAdminAccount(u) && (
                    <button
                      onClick={() => handleDeleteUser(u.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
