import TeamMemberCard from './TeamMemberCard';

interface TeamMemberGridProps {
  members: any[];
  canEdit: boolean;
  onEdit: (member: any) => void;
  onDelete: (id: number) => void;
}

export default function TeamMemberGrid({ members, canEdit, onEdit, onDelete }: TeamMemberGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {members.map((member) => (
        <TeamMemberCard
          key={member.id}
          member={member}
          canEdit={canEdit}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
