import React, { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track as LiveKitTrack } from "livekit-client";
import type { Participant, Track } from "livekit-client";

export type MeetingParticipant = {
  identity: string;
  name: string;
  isLocal: boolean;
  isMicMuted: boolean;
  isCameraOn: boolean;
  videoTrack?: Track;
  audioTrack?: Track;
};

export function selectVideoPublication<T extends { source: LiveKitTrack.Source }>(publications: T[]): T | undefined {
  return publications.find((publication) => publication.source === LiveKitTrack.Source.ScreenShare)
    || publications.find((publication) => publication.source === LiveKitTrack.Source.Camera);
}

export function isCameraEnabled<T extends { source: LiveKitTrack.Source; track?: unknown; isMuted?: boolean }>(publications: T[]): boolean {
  const camera = publications.find((publication) => publication.source === LiveKitTrack.Source.Camera);
  return Boolean(camera?.track && !camera.isMuted);
}

export function getVideoObjectFit(source: LiveKitTrack.Source): "object-contain" | "object-cover" {
  return source === LiveKitTrack.Source.ScreenShare ? "object-contain" : "object-cover";
}

type LiveKitParticipantGridProps = {
  url: string;
  token: string;
  onRoomReady: (room: Room | null) => void;
  onParticipantsChange: (participants: MeetingParticipant[]) => void;
  onMessage: (message: { sender: string; text: string; time: string }) => void;
};

function getParticipants(room: Room): MeetingParticipant[] {
  const participants: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
  return participants.map((participant) => {
    const publications = Array.from(participant.trackPublications.values());
    const videoPublication = selectVideoPublication(publications);
    const audioPublication = publications.find((publication) => publication.source === LiveKitTrack.Source.Microphone);
    return {
      identity: participant.identity,
      name: participant.name || participant.identity,
      isLocal: participant.isLocal,
      isMicMuted: !audioPublication?.track || audioPublication.track.isMuted,
      isCameraOn: isCameraEnabled(publications),
      videoTrack: videoPublication?.track,
      audioTrack: participant.isLocal ? undefined : audioPublication?.track
    };
  });
}

function ParticipantTile({ participant }: { participant: MeetingParticipant }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoObjectFit = participant.videoTrack
    ? getVideoObjectFit(participant.videoTrack.source)
    : "object-cover";

  useEffect(() => {
    const element = videoRef.current;
    const track = participant.videoTrack;
    if (!element || !track) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [participant.videoTrack]);

  useEffect(() => {
    const element = audioRef.current;
    const track = participant.audioTrack;
    if (!element || !track) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [participant.audioTrack]);

  return (
    <div className="relative min-h-40 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
      {participant.videoTrack ? (
        <video ref={videoRef} autoPlay playsInline muted={participant.isLocal} className={`h-full min-h-40 w-full ${videoObjectFit}`} />
      ) : (
        <div className="flex h-full min-h-40 items-center justify-center text-3xl font-semibold text-slate-300">
          {(participant.name.trim()[0] || "?").toUpperCase()}
        </div>
      )}
      <audio ref={audioRef} autoPlay />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-slate-100">
        <span className="min-w-0 truncate">{participant.name}{participant.isLocal ? " (Bạn)" : ""}</span>
        <span className={participant.isMicMuted ? "text-rose-300" : "text-emerald-300"} aria-label={participant.isMicMuted ? "Micro tắt" : "Micro bật"}>
          {participant.isMicMuted ? "Mic tắt" : "Mic bật"}
        </span>
      </div>
    </div>
  );
}

export default function LiveKitParticipantGrid({ url, token, onRoomReady, onParticipantsChange, onMessage }: LiveKitParticipantGridProps) {
  const [participants, setParticipants] = useState<MeetingParticipant[]>([]);
  const [status, setStatus] = useState("Đang kết nối phòng họp...");
  const [mediaError, setMediaError] = useState("");
  const callbacks = useRef({ onRoomReady, onParticipantsChange, onMessage });
  callbacks.current = { onRoomReady, onParticipantsChange, onMessage };

  useEffect(() => {
    let active = true;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    const syncParticipants = () => {
      if (!active) return;
      const nextParticipants = getParticipants(room);
      setParticipants(nextParticipants);
      callbacks.current.onParticipantsChange(nextParticipants);
    };
    const handleData = (payload: Uint8Array, participant?: Participant, _kind?: unknown, topic?: string) => {
      if (!active || topic !== "legal-meeting-chat") return;
      try {
        const message = JSON.parse(new TextDecoder().decode(payload));
        if (typeof message.text !== "string" || !message.text.trim()) return;
        callbacks.current.onMessage({
          sender: participant?.name || participant?.identity || "Người tham gia",
          text: message.text.slice(0, 4000),
          time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
        });
      } catch {
        setMediaError("Không thể đọc tin nhắn cuộc họp.");
      }
    };

    room.on(RoomEvent.ParticipantConnected, syncParticipants);
    room.on(RoomEvent.ParticipantDisconnected, syncParticipants);
    room.on(RoomEvent.TrackSubscribed, syncParticipants);
    room.on(RoomEvent.TrackUnsubscribed, syncParticipants);
    room.on(RoomEvent.LocalTrackPublished, syncParticipants);
    room.on(RoomEvent.LocalTrackUnpublished, syncParticipants);
    room.on(RoomEvent.TrackMuted, syncParticipants);
    room.on(RoomEvent.TrackUnmuted, syncParticipants);
    room.on(RoomEvent.DataReceived, handleData);
    room.on(RoomEvent.Disconnected, () => {
      if (active) setStatus("Đã ngắt kết nối phòng họp.");
    });

    void room.connect(url, token).then(async () => {
      if (!active) return room.disconnect();
      callbacks.current.onRoomReady(room);
      setStatus("Đã kết nối LiveKit");
      syncParticipants();
      try {
        await room.localParticipant.enableCameraAndMicrophone();
      } catch {
        if (active) setMediaError("Đã vào phòng nhưng chưa bật được camera/micro. Kiểm tra quyền trình duyệt và bật thiết bị từ thanh công cụ.");
      }
      syncParticipants();
    }).catch((error: unknown) => {
      if (!active) return;
      callbacks.current.onRoomReady(null);
      setStatus("Không kết nối được phòng họp.");
      setMediaError(error instanceof Error ? error.message : "Không thể kết nối dịch vụ họp.");
    });

    return () => {
      active = false;
      callbacks.current.onRoomReady(null);
      room.removeAllListeners();
      void room.disconnect(true);
    };
  }, [url, token]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] text-slate-400" role="status" aria-live="polite">
        <span>{status}</span>
        <span>{participants.length} người tham gia</span>
      </div>
      {mediaError && <p className="rounded-lg border border-amber-800/60 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200">{mediaError}</p>}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-2">
        {participants.map((participant) => <ParticipantTile key={participant.identity} participant={participant} />)}
        {participants.length === 0 && <div className="flex min-h-40 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-xs text-slate-400">Đang chờ người tham gia...</div>}
      </div>
    </div>
  );
}