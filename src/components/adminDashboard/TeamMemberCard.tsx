import { Edit2, Trash2 } from 'lucide-react';

interface TeamMemberCardProps {
  member: {
    id: number;
    name: string;
    title: string;
    image: string;
    email?: string;
    description?: string;
    specialties?: string;
  };
  canEdit: boolean;
  onEdit: (member: TeamMemberCardProps['member']) => void;
  onDelete: (id: number) => void;
}

export default function TeamMemberCard({ member, canEdit, onEdit, onDelete }: TeamMemberCardProps) {
  const specialties = member.specialties
    ? member.specialties.split(',').map((specialty) => specialty.trim()).filter(Boolean)
    : [];

  return (
    <div
      className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between"
      id={`member-admin-card-${member.id}`}
    >
      <div>
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden border border-gray-150 shrink-0">
            <img src={member.image} alt={member.name} className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <h4 className="font-serif font-bold text-lg text-slate-900 truncate leading-snug">{member.name}</h4>
            <p className="text-[10px] font-bold text-[#0e3b32] uppercase tracking-wider mt-1 truncate">{member.title}</p>
            {member.email && <span className="text-xs text-slate-400 mt-1 block truncate font-medium">{member.email}</span>}
          </div>
        </div>
        {member.description && <p className="text-slate-500 italic text-xs leading-relaxed mt-4 line-clamp-2">&ldquo;{member.description}&rdquo;</p>}
        {specialties.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-4">
            {specialties.map((specialty, index) => (
              <span key={index} className="bg-slate-50 border border-slate-100 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded">{specialty}</span>
            ))}
          </div>
        )}
      </div>
      {canEdit && (
        <div className="border-t border-gray-100 pt-4 mt-5 flex items-center justify-between gap-3">
          <button onClick={() => onEdit(member)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors">
            <Edit2 size={13} /> HIỆU CHỈNH
          </button>
          <button onClick={() => onDelete(member.id)} className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors" title="Xóa thành viên">
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </div>
  );
}