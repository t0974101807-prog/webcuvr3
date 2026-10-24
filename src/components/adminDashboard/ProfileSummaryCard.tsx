import type React from 'react';
import { Briefcase, CalendarDays, CreditCard, Image as ImageIcon, Mail, UserCircle } from 'lucide-react';

interface ProfileSummaryCardProps {
  user: any;
  roleLabel: string;
  isUploadingAvatar: boolean;
  avatarInputRef: React.RefObject<HTMLInputElement>;
  onAvatarUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onShowEmployeeCard: () => void;
  onShowBusinessCard: () => void;
}

export default function ProfileSummaryCard({
  user,
  roleLabel,
  isUploadingAvatar,
  avatarInputRef,
  onAvatarUpload,
  onShowEmployeeCard,
  onShowBusinessCard,
}: ProfileSummaryCardProps) {
  return (
    <div className="lg:col-span-1 space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 flex flex-col items-center border-b border-slate-100 relative group">
          <div className="w-24 h-24 rounded-full bg-slate-200 border-4 border-white shadow-md flex items-center justify-center overflow-hidden mb-4 relative">
            {user?.avatar ? <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" /> : <UserCircle size={48} className="text-slate-400" />}
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer flex-col gap-1" onClick={() => avatarInputRef.current?.click()}>
              <ImageIcon size={20} className="text-white" />
              <span className="text-white text-[10px] font-medium">{isUploadingAvatar ? 'Đang tải...' : 'Đổi ảnh'}</span>
            </div>
            <input type="file" ref={avatarInputRef} className="hidden" accept="image/*" onChange={onAvatarUpload} />
          </div>
          <h3 className="text-xl font-bold text-slate-800 text-center">{user?.name}</h3>
          <span className="mt-2 px-3 py-1 bg-[var(--color-primary)]/10 text-[var(--color-primary)] rounded-lg text-xs font-semibold">{roleLabel}</span>
          <p className="text-slate-500 text-sm mt-1.5">{user?.staff_code || `NV${user?.id?.toString().padStart(4, '0')}`}</p>
          {user && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={onShowEmployeeCard} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary-light)]"><CreditCard size={16} /> Thẻ nhân viên</button>
              <button type="button" onClick={onShowBusinessCard} className="inline-flex items-center gap-2 rounded-md border border-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)] transition-colors hover:bg-slate-50"><CreditCard size={16} /> Danh thiếp</button>
            </div>
          )}
        </div>
        <div className="p-0">
          <div className="py-4 px-6 border-b border-slate-100 grid grid-cols-[20px_1fr] items-center gap-3 text-sm">
            <Briefcase size={16} className="text-slate-400 justify-self-center" />
            <div><p className="text-slate-500 text-[11px] uppercase tracking-wider font-semibold mb-0.5">Phòng ban</p><p className="text-slate-800 font-medium">{user?.branch || 'Hà Nội'}</p></div>
          </div>
          <div className="py-4 px-6 border-b border-slate-100 grid grid-cols-[20px_1fr] items-center gap-3 text-sm">
            <Mail size={16} className="text-slate-400 justify-self-center" />
            <div><p className="text-slate-500 text-[11px] uppercase tracking-wider font-semibold mb-0.5">Tên đăng nhập / Email</p><p className="text-slate-800 font-medium whitespace-pre-wrap word-break min-w-0" style={{ wordBreak: 'break-all' }}>{user?.username}</p></div>
          </div>
          <div className="py-4 px-6 grid grid-cols-[20px_1fr] items-center gap-3 text-sm">
            <CalendarDays size={16} className="text-slate-400 justify-self-center" />
            <div><p className="text-slate-500 text-[11px] uppercase tracking-wider font-semibold mb-0.5">Ngày gia nhập</p><p className="text-slate-800 font-medium">{user?.start_date ? new Date(user.start_date).toLocaleDateString('vi-VN') : 'Không cung cấp'}</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}