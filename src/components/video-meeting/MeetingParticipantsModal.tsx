import React from "react";
import { Mic, MicOff, Users, X } from "lucide-react";
import type { MeetingParticipant } from "../../modules/VideoMeeting/LiveKitParticipantGrid";

interface MeetingParticipantsModalProps {
  open: boolean;
  participants: MeetingParticipant[];
  onClose: () => void;
}

export default function MeetingParticipantsModal({ open, participants, onClose }: MeetingParticipantsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl p-5 max-w-md w-full space-y-4">
        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
          <h4 className="font-bold text-sm text-white flex items-center gap-2"><Users size={16} className="text-indigo-400" />Danh sách Thành viên Cuộc họp ({participants.length})</h4>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={16} /></button>
        </div>
        <div className="space-y-2 text-xs">
          {participants.map((participant) => (
            <div key={participant.identity} className="p-2 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center text-slate-100 font-bold">
                  {(participant.name.trim()[0] || "?").toUpperCase()}
                </div>
                <div>
                  <span className="font-bold text-white block">{participant.name}</span>
                  <span className="text-[10px] text-slate-400">{participant.isLocal ? "Bạn" : "Người tham gia"}</span>
                </div>
              </div>
              {participant.isMicMuted ? <MicOff size={14} className="text-rose-400" /> : <Mic size={14} className="text-emerald-400" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
