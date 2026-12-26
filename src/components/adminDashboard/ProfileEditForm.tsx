import { AlignLeft, CalendarDays, CheckCircle2, Lock, Mail, Phone, Save, Shield, Trash2, User, Users } from 'lucide-react';
import DatePickerInput from '../DatePickerInput';
import PasswordStrengthMeter from '../PasswordStrengthMeter';

interface ProfileFormData {
  name: string;
  password: string;
  phone: string;
  email: string;
  dob: string;
  gender: string;
  address: string;
}

interface ProfileEditFormProps {
  username: string;
  profileForm: ProfileFormData;
  setProfileForm: (form: ProfileFormData) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onDeleteAccount?: () => void | Promise<void>;
}

export default function ProfileEditForm({ username, profileForm, setProfileForm, onSubmit, onDeleteAccount }: ProfileEditFormProps) {
  const updateField = <K extends keyof ProfileFormData>(field: K, value: ProfileFormData[K]) => {
    setProfileForm({ ...profileForm, [field]: value });
  };

  return (
    <form onSubmit={onSubmit} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
      <div className="p-6 border-b border-slate-200"><h4 className="text-lg font-bold text-slate-800">Chỉnh sửa thông tin</h4></div>
      <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><User size={16} className="text-slate-400" />Họ và tên</label>
            <input type="text" required value={profileForm.name} onChange={(event) => updateField('name', event.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><Mail size={16} className="text-slate-400" />Tên đăng nhập</label>
            <input type="text" disabled value={username} className="w-full px-4 py-2 border border-slate-200 bg-slate-50 rounded-lg text-slate-500 cursor-not-allowed font-medium" />
            <p className="text-xs text-slate-400 mt-1">Không thể thay đổi tên đăng nhập</p>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h5 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2"><User size={16} className="text-[var(--color-primary)]" />Thông tin liên hệ & cá nhân</h5>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><Phone size={16} className="text-slate-400" />Số điện thoại</label>
              <input type="tel" value={profileForm.phone} onChange={(event) => updateField('phone', event.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800" placeholder="Ví dụ: 0912345678" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><Mail size={16} className="text-slate-400" />Email liên hệ</label>
              <input type="email" value={profileForm.email} onChange={(event) => updateField('email', event.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800" placeholder="Ví dụ: email@domain.com" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><CalendarDays size={16} className="text-slate-400" />Ngày sinh</label>
              <DatePickerInput value={profileForm.dob} onChange={(value: string) => updateField('dob', value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><Users size={16} className="text-slate-400" />Giới tính</label>
              <select value={profileForm.gender} onChange={(event) => updateField('gender', event.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800 bg-white">
                <option value="male">Nam</option><option value="female">Nữ</option><option value="other">Khác / Không tiết lộ</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2"><AlignLeft size={16} className="text-slate-400" />Địa chỉ</label>
            <input type="text" value={profileForm.address} onChange={(event) => updateField('address', event.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800" placeholder="Địa chỉ liên hệ" />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h5 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2"><Shield size={16} className="text-[var(--color-primary)]" />Đổi mật khẩu</h5>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Mật khẩu mới</label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 text-slate-400" size={18} />
                <input type="password" value={profileForm.password} onChange={(event) => updateField('password', event.target.value)} className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-slate-800" placeholder="Để trống nếu không đổi" />
              </div>
              {profileForm.password && <PasswordStrengthMeter password={profileForm.password} />}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Trạng thái bảo mật</label>
              <div className="w-full px-4 py-2 border border-emerald-200 bg-emerald-50 rounded-lg text-emerald-700 font-medium flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-500" />Đang được bảo vệ</div>
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 p-6 sm:flex-row sm:items-center sm:justify-between">
        {onDeleteAccount ? (
          <button type="button" onClick={() => void onDeleteAccount()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50">
            <Trash2 size={17} /> Xóa tài khoản
          </button>
        ) : <span />}
        <button type="submit" className="flex items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-6 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-[#0c3645]"><Save size={18} /> Cập nhật thông tin</button>
      </div>
    </form>
  );
}