import React, { useState, useEffect, useRef } from 'react';
import DateInput from "./DateInput";
import { Shield, MessageCircle, FileText, Clock, Send, ChevronRight, Paperclip, Download, Calendar, PenTool, Maximize2, Minimize2, Users } from 'lucide-react';
import { fetchApi } from '../utils/api';
import { motion } from 'motion/react';
import { io, Socket } from '../utils/socket-client';
import ClientManagement from './ClientManagement';
import { useContactSettings } from '../hooks/useContactSettings';
import DocumentSigning from './DocumentSigning';
import { useFullscreen } from '../hooks/useFullscreen';
import { matchesClientRecord } from '../utils/clientRecordLink';
import { getClientCaseSummary, getClientCaseTitle } from '../utils/clientCasePresentation';
import { isExternalAccount, isInternalManagementAccount } from '../utils/accountType';
import { getMappedPathId, toRouteSlug } from '../utils/routes';

interface ClientPortalProps {
  user: any;
  onBack: () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function ClientPortal({ user, onBack }: ClientPortalProps) {
  const { settings: contactSettings } = useContactSettings();

  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'cases' | 'messages' | 'appointments' | 'signing'>(() => getMappedPathId(window.location.pathname, {
    'ho-so': 'cases',
    'tin-nhan': 'messages',
    'lich-hen': 'appointments',
    'ky-so': 'signing',
  }, 'cases') as 'cases' | 'messages' | 'appointments' | 'signing');

  useEffect(() => {
    const applyUrlTab = () => {
      setActiveTab(getMappedPathId(window.location.pathname, {
        'ho-so': 'cases',
        'tin-nhan': 'messages',
        'lich-hen': 'appointments',
        'ky-so': 'signing',
      }, 'cases') as 'cases' | 'messages' | 'appointments' | 'signing');
    };
    applyUrlTab();
    window.addEventListener('popstate', applyUrlTab);
    return () => window.removeEventListener('popstate', applyUrlTab);
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/client-portal' || window.location.pathname.startsWith('/client-portal/')) {
      const tabSlug = { cases: 'ho-so', messages: 'tin-nhan', appointments: 'lich-hen', signing: 'ky-so' }[activeTab];
      window.history.replaceState({}, '', `/client-portal/${tabSlug}`);
    }
  }, [activeTab]);
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showClientManagement, setShowClientManagement] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Appointments state and authenticated API booking flow
  const [appointments, setAppointments] = useState<any[]>([]);
  const [showAddApptForm, setShowAddApptForm] = useState(false);
  const [apptDate, setApptDate] = useState('');
  const [apptTime, setApptTime] = useState('09:00');
  const [apptCategory, setApptCategory] = useState('Tư vấn pháp lý Đất đai');
  const [apptType, setApptType] = useState<'phone' | 'direct' | 'online'>('direct');
  const [apptNotes, setApptNotes] = useState('');
  const [isBookingAppt, setIsBookingAppt] = useState(false);

  const portalId = user?.username || `client_${user?.id}`;

  useEffect(() => {
    const userId = Number(user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0 || !isExternalAccount(user)) return;

    const sendPresenceHeartbeat = async () => {
      try {
        const response = await fetchApi('/api/clients/presence', { method: 'POST' });
        if (!response.ok) {
          throw new Error(`Client presence heartbeat failed: HTTP ${response.status}`);
        }
      } catch (error) {
        console.error('Failed to update client portal presence', error);
      }
    };

    void sendPresenceHeartbeat();
    const intervalId = window.setInterval(() => void sendPresenceHeartbeat(), 20_000);
    return () => window.clearInterval(intervalId);
  }, [user?.id]);

  const casesTabRef = useRef<HTMLDivElement>(null);
  const messagesTabRef = useRef<HTMLDivElement>(null);
  const appointmentsTabRef = useRef<HTMLDivElement>(null);
  const signingTabRef = useRef<HTMLDivElement>(null);

  const { isFullscreen: isCasesFS, toggleFullscreen: toggleCasesFS, virtualClass: casesVC } = useFullscreen(casesTabRef);
  const { isFullscreen: isMessagesFS, toggleFullscreen: toggleMessagesFS, virtualClass: messagesVC } = useFullscreen(messagesTabRef);
  const { isFullscreen: isApptsFS, toggleFullscreen: toggleApptsFS, virtualClass: apptsVC } = useFullscreen(appointmentsTabRef);
  const { isFullscreen: isSigningFS, toggleFullscreen: toggleSigningFS, virtualClass: signingVC } = useFullscreen(signingTabRef);

  useEffect(() => {
    if (!user) return;
    fetchApi('/api/appointments')
      .then((response) => response.json())
      .then((data) => {
        if (Array.isArray(data)) setAppointments(data);
      })
      .catch((error) => console.error('Failed to load appointments', error));
  }, [user]);

  useEffect(() => {
    // Fetch cases
    fetchApi('/api/erp-records')
      .then(res => res.json())
      .then(data => {
        const response = isRecord(data) ? data : undefined;
        const rawRecords = Array.isArray(data)
          ? data
          : Array.isArray(response?.data)
            ? response.data
            : [];
        const records = rawRecords.filter(
          (record): record is Record<string, unknown> => isRecord(record),
        );
        if (records.length > 0 || response?.success) {
          const userCases = isInternalManagementAccount(user)
            ? records
            : records.filter((record) => matchesClientRecord(record, user));
          const deduplicated = Array.from(
            new Map(userCases.map(record => [record.systemId ?? record.id, record])).values(),
          );
          setCases(deduplicated);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    // Fetch messages
    fetchApi(`/api/live-messages/${portalId}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setMessages(data);
      })
      .catch(console.error);

    // Setup Socket
    const newSocket = io({ path: '/socket.io' });
    setSocket(newSocket);

    newSocket.on('connect', () => {
      newSocket.emit('join_visitor', portalId);
    });

    newSocket.on('receive_message', (msg: any) => {
      if (msg.visitorId === portalId) {
        setMessages(prev => [...prev, msg]);
      }
    });

    return () => {
      newSocket.disconnect();
    };
  }, [portalId]);

  useEffect(() => {
    if (activeTab === 'messages' && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !socket) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const uploadRes = await fetchApi('/api/secure-upload', { method: 'POST', body: formData });
      const data = await uploadRes.json();
      if (data.url) {
        socket.emit('send_message', {
          visitorId: portalId,
          senderType: 'visitor',
          content: 'Đã gửi tệp đính kèm: ' + file.name,
          fileUrl: data.url,
          fileName: file.name
        });
      }
    } catch(err) {
      console.error(err);
    }
    if (e.target) e.target.value = '';
  };
  
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !socket) return;

    const msg = {
      visitorId: portalId,
      senderType: 'visitor',
      content: newMessage,
    };
    
    socket.emit('send_message', msg);
    setNewMessage('');
  };

  const getStatusColor = (status: string) => {
    if (status === 'Đang giải quyết' || status === 'Đang xử lý') return 'bg-[#e7f2f1] text-[#01434e]';
    if (status === 'Hoàn thành' || status === 'Đã giải quyết') return 'bg-emerald-50 text-emerald-800';
    if (status === 'Tạm đình chỉ' || status === 'Tạm dừng') return 'bg-amber-50 text-amber-800';
    return 'bg-stone-100 text-stone-700';
  };

  return (
    <div className="client-portal min-h-screen surface-page font-sans text-[#142333]">
      <header className="client-portal-header sticky top-0 z-20 border-b border-[#e7e0d5] bg-[#fffdfb]/95 px-4 backdrop-blur-xl sm:px-6 lg:px-10">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 sm:h-[68px] sm:gap-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
            <img
              src={contactSettings.logo_portal_url || contactSettings.logo_url || "/logo.svg"}
              alt=""
              aria-hidden="true"
              className="h-9 w-auto max-w-[112px] object-contain sm:h-10 sm:max-w-[120px]"
              onError={(e) => {
                const target = e.currentTarget;
                const fallbackLogo = '/brand/anh-duong-mark.svg';
                if (!target.src.endsWith(fallbackLogo)) {
                  target.src = fallbackLogo;
                } else {
                  target.style.display = 'none';
                }
              }}
            />
            <div className="hidden h-7 w-px bg-[#e7e0d5] sm:block" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold leading-6 tracking-[-0.015em] text-[#142333] sm:text-lg">Cổng khách hàng & đối tác</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
            <div className="hidden items-center gap-2 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e7f2f1] text-xs font-bold text-[#01434e]">
                {(user?.name || user?.username || 'K').trim().charAt(0).toLocaleUpperCase('vi-VN')}
              </div>
              <div className="max-w-36">
                <p className="truncate text-xs font-semibold tracking-[-0.01em] text-[#142333]">{user?.name || user?.username || 'Quý khách'}</p>
                <p className="text-[10px] leading-4 text-[#687586]">Tài khoản đã xác thực</p>
              </div>
            </div>
            <button onClick={onBack} className="rounded-lg border border-[#d9e5e3] px-3 py-1.5 text-xs font-semibold tracking-[-0.01em] text-[#01434e] transition-colors hover:bg-[#e7f2f1] sm:px-3.5 sm:py-2">
              <span className="sm:hidden">Thoát</span>
              <span className="hidden sm:inline">Về trang chủ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 sm:pb-12 sm:pt-9 lg:px-10">
        <section className="relative isolate overflow-hidden rounded-[26px] bg-[#073b43] px-5 py-7 text-white shadow-[0_24px_70px_-35px_rgba(7,59,67,0.65)] sm:px-8 sm:py-9 lg:px-10">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-6 -top-20 h-64 w-64 rounded-full border border-[#c89f3c]/25" />
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 h-48 w-48 bg-[radial-gradient(circle_at_center,rgba(200,159,60,0.16),transparent_68%)]" />
          <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#f4d98d]">
                <Shield size={14} /> KHÔNG GIAN LÀM VIỆC BẢO MẬT
              </div>
              <h2 className="font-sans text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
                Xin chào, {user?.name || user?.username || 'Quý khách'}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#d3e2e1] sm:text-base">
                Theo dõi hồ sơ, trao đổi với luật sư và quản lý lịch tư vấn trong một không gian riêng tư.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:min-w-[390px]">
              {[
                { label: 'Hồ sơ', value: cases.length, icon: FileText },
                { label: 'Tin nhắn', value: messages.length, icon: MessageCircle },
                { label: 'Lịch hẹn', value: appointments.length, icon: Calendar },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.07] px-3 py-3.5 backdrop-blur-sm sm:px-4">
                  <Icon size={17} className="mb-3 text-[#e2bd62]" />
                  <p className="text-2xl font-semibold leading-none">{value}</p>
                  <p className="mt-1.5 text-[11px] font-medium text-[#c5d6d5] sm:text-xs">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <nav aria-label="Danh mục cổng khách hàng" className="-mx-4 mb-7 mt-6 overflow-x-auto px-4 sm:mx-0 sm:mt-8 sm:px-0">
          <div className="flex min-w-max gap-2 rounded-2xl border border-[#e7e0d5] bg-[#fffdfb] p-1.5 shadow-[0_8px_24px_-20px_rgba(20,35,51,0.4)] sm:w-fit sm:gap-1">
          <button
            type="button"
            aria-pressed={activeTab === 'cases' && !showClientManagement}
            onClick={() => {
              setShowClientManagement(false);
              setActiveTab('cases');
            }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all sm:px-5 sm:text-sm ${activeTab === 'cases' && !showClientManagement ? 'bg-[#01434e] text-white shadow-sm' : 'text-[#5d6878] hover:bg-[#f3efe8] hover:text-[#142333]'}`}
          >
            <FileText size={17} />
            Hồ sơ vụ việc
          </button>
          {isInternalManagementAccount(user) && (
            <button
              type="button"
              aria-pressed={activeTab === 'cases' && showClientManagement}
              onClick={() => {
                setActiveTab('cases');
                setShowClientManagement(true);
              }}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all sm:px-5 sm:text-sm ${activeTab === 'cases' && showClientManagement ? 'bg-[#01434e] text-white shadow-sm' : 'text-[#5d6878] hover:bg-[#f3efe8] hover:text-[#142333]'}`}
            >
              <Users size={17} />
              Quản lý Khách hàng & Đối tác
            </button>
          )}
          <button
            type="button"
            aria-pressed={activeTab === 'messages'}
            onClick={() => {
              setShowClientManagement(false);
              setActiveTab('messages');
            }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all sm:px-5 sm:text-sm ${activeTab === 'messages' ? 'bg-[#01434e] text-white shadow-sm' : 'text-[#5d6878] hover:bg-[#f3efe8] hover:text-[#142333]'}`}
          >
            <MessageCircle size={17} />
            Tin nhắn
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'appointments'}
            onClick={() => {
              setShowClientManagement(false);
              setActiveTab('appointments');
            }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all sm:px-5 sm:text-sm ${activeTab === 'appointments' ? 'bg-[#01434e] text-white shadow-sm' : 'text-[#5d6878] hover:bg-[#f3efe8] hover:text-[#142333]'}`}
          >
            <Clock size={17} />
            Lịch hẹn tư vấn
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'signing'}
            onClick={() => {
              setShowClientManagement(false);
              setActiveTab('signing');
            }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all sm:px-5 sm:text-sm ${activeTab === 'signing' ? 'bg-[#f5ecd4] text-[#694c0c] shadow-sm' : 'text-[#5d6878] hover:bg-[#f3efe8] hover:text-[#142333]'}`}
          >
            <PenTool size={17} className={activeTab === 'signing' ? 'text-[#75540b]' : 'text-[#75540b]'} />
            Ký hồ sơ số
          </button>
          </div>
        </nav>

        {activeTab === 'cases' && (
          showClientManagement && isInternalManagementAccount(user) ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-[#75540b]">CỔNG KHÁCH HÀNG & ĐỐI TÁC</p>
                  <h3 className="font-sans text-2xl font-semibold tracking-tight text-[#142333]">Quản lý Khách hàng & Đối tác</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowClientManagement(false)}
                  className="rounded-xl border border-[#d9e5e3] bg-[#fffdfb] px-4 py-2.5 text-sm font-semibold text-[#01434e] transition-colors hover:bg-[#e7f2f1]"
                >
                  Xem danh sách hồ sơ
                </button>
              </div>
              <ClientManagement language="vi" isEmbedded />
            </section>
          ) : (
          <div ref={casesTabRef} className={`rounded-2xl ${casesVC}`}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 px-1">
              <div>
                <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-[#75540b]">TỔNG QUAN HỒ SƠ</p>
                <h3 className="flex items-center gap-2 font-sans text-2xl font-semibold tracking-tight text-[#142333] sm:text-[28px]">
                  Hồ sơ vụ việc
                  <span className="rounded-full bg-[#e7f2f1] px-2.5 py-1 font-sans text-xs font-bold text-[#01434e]">{cases.length}</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={toggleCasesFS}
                className="flex items-center gap-1.5 rounded-xl border border-[#d9e5e3] bg-[#fffdfb] px-3 py-2 text-xs font-semibold text-[#40545c] transition-colors hover:bg-[#e7f2f1]"
              >
                {isCasesFS ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span>{isCasesFS ? "Thu nhỏ" : "Toàn màn hình"}</span>
              </button>
            </div>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {loading ? (
              <div className="text-center py-12">
                <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-[#01434e] border-t-transparent"></div>
                <p className="text-slate-500">Đang tải dữ liệu hồ sơ...</p>
              </div>
            ) : cases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d7d0c4] bg-[#fffdfb] px-6 pb-28 pt-14 text-center sm:pb-14">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e7f2f1] text-[#01434e]">
                  <FileText size={25} />
                </div>
                <h3 className="mb-1 text-lg font-semibold text-[#142333]">Chưa có hồ sơ vụ việc</h3>
                <p className="mx-auto max-w-md text-sm leading-6 text-[#687586]">Các hồ sơ được phân quyền cho tài khoản của bạn sẽ hiển thị tại đây để tiện theo dõi tiến độ.</p>
              </div>
            ) : (
              <div className="grid gap-6">
                {cases.map((c, idx) => (
                  <div key={idx} className="overflow-hidden rounded-2xl border border-[#e7e0d5] bg-[#fffdfb] shadow-[0_12px_35px_-28px_rgba(20,35,51,0.5)] transition-shadow hover:shadow-[0_18px_42px_-28px_rgba(20,35,51,0.42)]">
                    <div className="flex flex-col justify-between gap-4 border-b border-[#eee8df] p-5 sm:flex-row sm:items-start sm:p-6">
                      <div>
                        <div className="flex items-center gap-3 mb-2">
                          <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${getStatusColor(c.status)}`}>
                            {c.status || "Đang xử lý"}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-[#687586]">
                            <Clock size={14} /> Cập nhật: {c.updatedAt ? new Date(c.updatedAt).toLocaleDateString('vi-VN') : 'Gần đây'}
                          </span>
                        </div>
                        <h4 className="mb-1 font-sans text-xl font-semibold tracking-tight text-[#142333] sm:text-2xl">{getClientCaseTitle(c)}</h4>
                        <p className="text-sm text-[#687586]">Luật sư phụ trách: <span className="font-semibold text-[#40545c]">{c.lawyer || c.mainAssignee || 'Đang chờ phân công'}</span></p>
                      </div>
                    </div>
                    
                    <div className="flex flex-col items-start justify-between gap-4 bg-[#faf8f4] p-5 sm:flex-row sm:items-center sm:p-6">
                      <div className="w-full max-w-2xl text-sm text-[#52616d]">
                        <p className="line-clamp-2 mb-4">{getClientCaseSummary(c)}</p>
                        
                        {(() => {
                          let clientFiles: any[] = [];
                          if (c.reportHistory && Array.isArray(c.reportHistory)) {
                            c.reportHistory.forEach((report: any) => {
                              if (report.files && Array.isArray(report.files)) {
                                report.files.forEach((f: any) => {
                                  clientFiles.push({...f, reportDocType: report.docType, reportNote: report.note});
                                });
                              } else if (report.fileName) {
                                clientFiles.push({ name: report.fileName, url: report.fileUrl, reportDocType: report.docType, reportNote: report.note });
                              }
                            });
                          }
                          
                          return clientFiles.length > 0 ? (
                            <div className="mt-4 border-t border-[#e7e0d5] pt-4">
                              <h5 className="mb-2 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#40545c]">
                                <Paperclip size={14} /> Tài liệu đính kèm (Báo cáo vụ việc)
                              </h5>
                              <div className="flex flex-col gap-2">
                                {clientFiles.map((att: any, attIdx: number) => (
                                  <div key={attIdx} className="flex flex-col justify-between gap-2 rounded-xl border border-[#e7e0d5] bg-[#fffdfb] p-3 sm:flex-row sm:items-center">
                                    <div className="flex flex-col">
                                      <div className="flex items-center gap-1.5">
                                        <FileText size={14} className="text-[#0d6870]" />
                                        <span className="text-sm font-medium text-slate-800">{att.name || `Tài liệu ${attIdx + 1}`}</span>
                                      </div>
                                      {(att.reportDocType || att.reportNote) ? (
                                        <span className="text-xs text-slate-500 mt-1 pl-5">
                                          {att.reportDocType ? <strong className="font-semibold text-slate-600">{att.reportDocType}: </strong> : ''}
                                          {att.reportNote || 'Báo cáo vụ việc'}
                                        </span>
                                      ) : (
                                        <span className="text-xs text-slate-500 mt-1 pl-5">Báo cáo vụ việc</span>
                                      )}
                                    </div>
                                    <a 
                                      href={att.url || att.fileUrl || "#"} 
                                      target="_blank" 
                                      rel="noreferrer"
                                      onClick={async () => {
                                        try {
                                          const response = await fetchApi('/api/portal-activities/client', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({
                                              documentTitle: att.name || 'Tài liệu báo cáo'
                                            }),
                                          });
                                          if (!response.ok) throw new Error(`Document access logging failed (${response.status}).`);
                                        } catch (err) {
                                          console.error("Failed to log document access:", err);
                                        }
                                      }}
                                      className="inline-flex items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-lg bg-[#e7f2f1] px-3 py-2 text-xs font-semibold text-[#01434e] transition-colors hover:bg-[#d8eae8] sm:self-auto"
                                    >
                                      <Download size={14} /> Tải xuống
                                    </a>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null;
                        })()}
                      </div>
                      <button onClick={() => setActiveTab('messages')} className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#d9e5e3] bg-[#fffdfb] px-4 py-2.5 text-sm font-semibold text-[#01434e] shadow-sm transition-colors hover:bg-[#e7f2f1] sm:self-center">
                        <span>Gửi tin nhắn</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
          </div>
          )
        )}

        {activeTab === 'messages' && (
          <div ref={messagesTabRef} className={`rounded-2xl ${messagesVC}`}>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex h-[min(680px,calc(100dvh-240px))] min-h-[440px] w-full flex-col overflow-hidden rounded-2xl border border-[#e7e0d5] bg-[#fffdfb] shadow-[0_12px_35px_-28px_rgba(20,35,51,0.5)]">
              <div className="flex items-center justify-between border-b border-[#e7e0d5] bg-[#faf8f4] p-4 sm:px-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e7f2f1] font-bold text-[#01434e]">
                    LS
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#142333]">Luật sư phụ trách</h4>
                    <p className="flex items-center gap-1.5 text-xs text-amber-700"><span className="inline-block h-2 w-2 rounded-full bg-amber-500"></span> Chưa hỗ trợ mã hóa đầu cuối</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleMessagesFS}
                  className="flex items-center gap-1.5 rounded-xl border border-[#d9e5e3] px-3 py-2 text-xs font-semibold text-[#40545c] transition-colors hover:bg-[#e7f2f1]"
                >
                  {isMessagesFS ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  <span>{isMessagesFS ? "Thu nhỏ" : "Toàn màn hình"}</span>
                </button>
              </div>

            <div className="flex-1 space-y-6 overflow-y-auto bg-[#faf8f4] p-4 sm:p-6">
              <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                Tin nhắn được xử lý và lưu trên máy chủ của hệ thống; hiện chưa có mã hóa đầu cuối. Không gửi mật khẩu, mã xác thực hoặc tài liệu pháp lý nhạy cảm qua kênh này.
              </div>
              {messages.length === 0 && (
                <div className="text-center text-sm text-slate-500 mt-10">
                  Chưa có tin nhắn. Hãy để lại yêu cầu cho chúng tôi.
                </div>
              )}
              {messages.map((msg, idx) => {
                const isMe = msg.sender_type === 'visitor';
                const timeStr = msg.created_at ? new Date(msg.created_at).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'}) : '';
                return (
                  <div key={idx} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm sm:max-w-[70%] ${isMe ? 'rounded-tr-sm bg-[#01434e] text-white' : 'rounded-tl-sm border border-[#e7e0d5] bg-[#fffdfb] text-[#142333] shadow-sm'}`}>
                      {msg.content}
                    </div>
                    <div className="text-xs text-slate-400 mt-1 px-1">{timeStr}</div>
                  </div>
                )
              })}
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-[#e7e0d5] bg-[#fffdfb] p-4">
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <label className="flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-4 py-3 text-[#5d6878] transition-colors hover:bg-[#f3efe8]">
                  <Paperclip size={20} />
                  <input type="file" className="hidden" onChange={handleFileUpload} />
                </label>
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Nhập nội dung tin nhắn..."
                  className="min-w-0 flex-1 rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-4 py-3 text-sm outline-none transition-all placeholder:text-[#687586] focus:border-[#0d6870] focus:bg-white focus:ring-2 focus:ring-[#01434e]/15"
                />
                <button 
                  type="submit"
                  disabled={!newMessage.trim()}
                  className="flex h-[46px] w-12 items-center justify-center rounded-xl bg-[#01434e] text-white transition-colors hover:bg-[#0d5b66] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={18} />
                </button>
              </form>
            </div>
          </motion.div>
          </div>
        )}

        {activeTab === 'appointments' && (
          <div ref={appointmentsTabRef} className={`rounded-2xl ${apptsVC}`}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 px-1">
              <div>
                <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-[#75540b]">KẾ HOẠCH TƯ VẤN</p>
                <h3 className="flex items-center gap-2 font-sans text-2xl font-semibold tracking-tight text-[#142333] sm:text-[28px]">
                  Lịch hẹn tư vấn
                  <span className="rounded-full bg-[#e7f2f1] px-2.5 py-1 font-sans text-xs font-bold text-[#01434e]">{appointments.length}</span>
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleApptsFS}
                  className="flex items-center gap-1.5 rounded-xl border border-[#d9e5e3] bg-[#fffdfb] px-3 py-2 text-xs font-semibold text-[#40545c] transition-colors hover:bg-[#e7f2f1]"
                >
                  {isApptsFS ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  <span>{isApptsFS ? "Thu nhỏ" : "Toàn màn hình"}</span>
                </button>
                <button
                  onClick={() => setShowAddApptForm(!showAddApptForm)}
                  className="flex items-center gap-2 rounded-xl bg-[#01434e] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d5b66]"
                >
                  Đặt lịch hẹn mới
                </button>
              </div>
            </div>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">

            {showAddApptForm && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }} 
                animate={{ opacity: 1, height: 'auto' }} 
                className="space-y-4 rounded-2xl border border-[#e7e0d5] bg-[#fffdfb] p-5 shadow-sm sm:p-6"
              >
                <h4 className="font-bold text-slate-800 text-sm">Điền thông tin đặt lịch hẹn</h4>
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  if (!apptDate) return;
                  setIsBookingAppt(true);
                  const newApp = {
                    id: `appt-client-${Date.now()}`,
                    clientName: user.name,
                    phone: user.phone || '0903123456',
                    category: apptCategory,
                    dateTime: `${apptDate} ${apptTime}`,
                    assignedStaff: 'Đang phân công',
                    type: apptType,
                    notes: apptNotes,
                    status: 'pending' as const
                  };
                  try {
                    const response = await fetchApi('/api/appointments', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(newApp),
                    });
                    if (!response.ok) throw new Error('Không thể đặt lịch hẹn');
                    const saved = await response.json();
                    setAppointments((previous) => [{ ...newApp, id: saved.id || newApp.id }, ...previous]);
                    setShowAddApptForm(false);
                    setApptNotes('');
                    setApptDate('');
                  } catch (error) {
                    console.error('Failed to create appointment', error);
                  } finally {
                    setIsBookingAppt(false);
                  }
                }} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Ngày hẹn</label>
                      <DateInput
                        required
                        value={apptDate}
                        onChange={(e) => setApptDate(e.target.value)}
                        className="w-full rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-3 py-2.5 text-sm text-[#142333] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01434e]/15"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Giờ hẹn</label>
                      <input 
                        type="time" 
                        required
                        value={apptTime}
                        onChange={(e) => setApptTime(e.target.value)}
                        className="w-full rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-3 py-2.5 text-sm text-[#142333] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01434e]/15"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Chuyên mục cần tư vấn</label>
                      <select 
                        value={apptCategory}
                        onChange={(e) => setApptCategory(e.target.value)}
                        className="w-full rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-3 py-2.5 text-sm text-[#142333] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01434e]/15"
                      >
                        <option value="Tư vấn pháp lý Đất đai">Tư vấn pháp lý Đất đai</option>
                        <option value="Tư vấn pháp lý Hợp đồng">Tư vấn pháp lý Hợp đồng</option>
                        <option value="Doanh nghiệp & Đầu tư">Doanh nghiệp & Đầu tư</option>
                        <option value="Hình sự & Tố tụng">Hình sự & Tố tụng</option>
                        <option value="Hôn nhân & Gia đình">Hôn nhân & Gia đình</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Hình thức tư vấn</label>
                      <select 
                        value={apptType}
                        onChange={(e: any) => setApptType(e.target.value)}
                        className="w-full rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-3 py-2.5 text-sm text-[#142333] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01434e]/15"
                      >
                        <option value="direct">Gặp trực tiếp tại Văn phòng</option>
                        <option value="online">Tư vấn trực tuyến qua Video Meeting</option>
                        <option value="phone">Gọi điện qua tổng đài</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Nội dung tóm tắt vụ việc & Yêu cầu cụ thể</label>
                    <textarea 
                      value={apptNotes}
                      onChange={(e) => setApptNotes(e.target.value)}
                      placeholder="Mô tả tóm tắt sự việc và chuẩn bị các tài liệu gì để Luật sư hỗ trợ tốt nhất..."
                      rows={3}
                      className="w-full rounded-xl border border-[#e7e0d5] bg-[#faf8f4] px-3 py-2.5 text-sm text-[#142333] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01434e]/15"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button 
                      type="button" 
                      onClick={() => setShowAddApptForm(false)}
                      className="cursor-pointer rounded-xl border border-[#e7e0d5] px-4 py-2.5 text-sm font-semibold text-[#5d6878] hover:bg-[#f3efe8]"
                    >
                      Hủy
                    </button>
                    <button 
                      type="submit" 
                      disabled={isBookingAppt}
                      className="cursor-pointer rounded-xl bg-[#01434e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d5b66] disabled:opacity-50"
                    >
                      {isBookingAppt ? "Đang gửi đăng ký..." : "Gửi đăng ký lịch hẹn"}
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {appointments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d7d0c4] bg-[#fffdfb] px-6 pb-28 pt-14 text-center sm:pb-14">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e7f2f1] text-[#01434e]">
                  <Clock size={25} />
                </div>
                <h3 className="mb-1 text-lg font-semibold text-[#142333]">Chưa có lịch hẹn tư vấn</h3>
                <p className="mx-auto max-w-md text-sm leading-6 text-[#687586]">Bạn có thể tạo lịch hẹn mới để gặp gỡ trực tiếp hoặc tư vấn trực tuyến cùng luật sư.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {appointments.map((appt) => {
                  const isPending = appt.status === 'pending';
                  const isCompleted = appt.status === 'completed';
                  const isCancelled = appt.status === 'cancelled';

                  let statusText = 'Đang chờ duyệt';
                  let statusColor = 'border-amber-200 bg-amber-50 text-amber-800';
                  if (isCompleted) {
                    statusText = 'Đã hoàn thành';
                    statusColor = 'border-emerald-200 bg-emerald-50 text-emerald-800';
                  } else if (isCancelled) {
                    statusText = 'Đã hủy';
                    statusColor = 'border-red-200 bg-red-50 text-red-800';
                  }

                  let typeText = 'Gặp trực tiếp';
                  if (appt.type === 'online') typeText = 'Video Meeting';
                  if (appt.type === 'phone') typeText = 'Điện thoại';

                  return (
                    <div key={appt.id} className="flex flex-col justify-between rounded-2xl border border-[#e7e0d5] bg-[#fffdfb] p-5 shadow-[0_12px_35px_-28px_rgba(20,35,51,0.5)] transition-shadow hover:shadow-[0_18px_42px_-28px_rgba(20,35,51,0.42)]">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${statusColor}`}>
                            {statusText}
                          </span>
                          <span className="text-xs font-semibold text-slate-400">
                            ID: {appt.id}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-base font-semibold text-[#142333]">{appt.category}</h4>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#687586]">
                            <Clock size={14} className="text-[#0d6870]" />
                            {appt.dateTime} ({typeText})
                          </p>
                        </div>

                        {appt.notes && (
                          <div className="rounded-xl bg-[#faf8f4] p-3 text-xs italic text-[#52616d]">
                            "{appt.notes}"
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#eee8df] pt-3 text-xs text-[#687586]">
                        <span>Luật sư phụ trách:</span>
                        <span className="font-semibold text-[#40545c]">{appt.assignedStaff || "Đang phân công"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
          </div>
        )}

        {activeTab === 'signing' && (
          <div ref={signingTabRef} className={`rounded-2xl ${signingVC}`}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[#eadfbe] bg-[#fffdf7] p-4 shadow-sm sm:p-5">
              <div>
                <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-[#75540b]">XÁC NHẬN ĐIỆN TỬ</p>
                <h3 className="flex items-center gap-2 font-sans text-xl font-semibold tracking-tight text-[#142333] sm:text-2xl">
                  <PenTool className="text-[#75540b]" size={20} />
                  Không gian ký hồ sơ số
                </h3>
              </div>
              <button
                type="button"
                onClick={toggleSigningFS}
                className="flex items-center gap-1.5 rounded-xl border border-[#eadfbe] bg-white px-3 py-2 text-xs font-semibold text-[#694c0c] transition-colors hover:bg-[#f5ecd4]"
              >
                {isSigningFS ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span>{isSigningFS ? "Thu nhỏ" : "Toàn màn hình"}</span>
              </button>
            </div>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <DocumentSigning user={user} />
            </motion.div>
          </div>
        )}
      </main>
    </div>
  );
}
