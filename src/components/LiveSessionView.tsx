import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Copy,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Keyboard,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  MonitorUp,
  MousePointerClick,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  TvMinimalPlay,
  UserX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatRoomId } from '../hooks/useRemoteSession';
import type {
  AuthMethod,
  ChatMessage,
  ConnectionState,
  CursorRipple,
  HostIdentity,
  MouseButton,
  PeerPresence,
  RemoteCursorState,
  RoomCredentials,
  SavedDevice,
  SessionPermissions,
  SessionRole,
  SystemActionId,
} from '../types';
import { PLATFORM_LABELS, resolveBridgeSummary } from '../utils/platform';

const HERO_IMG = '/src/assets/images/hero_remote_console_1798296371078.jpg';
const TRACKPAD_IMG = '/src/assets/images/graphic_trackpad_control_1798296373176.jpg';
const SECURITY_IMG = '/src/assets/images/graphic_security_vault_1798296371745.jpg';
const AGENT_IMG = '/src/assets/images/graphic_desktop_agent_1798296373161.jpg';

interface LiveSessionViewProps {
  hostIdentity: HostIdentity | null;
  connectionState: ConnectionState;
  role: SessionRole;
  authMethod: AuthMethod | null;
  credentials: RoomCredentials | null;
  peers: PeerPresence[];
  permissions: SessionPermissions;
  errorMessage: string | null;
  latencyMs: number | null;
  busy: boolean;
  cursor: RemoteCursorState;
  ripples: CursorRipple[];
  lastKeyCombo: string | null;
  lastTypedText: string;
  scrollIndicator: { dy: number; ts: number } | null;
  isScreenSharing: boolean;
  remoteScreenActive: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  agentFrameUrl: string | null;
  chatMessages: ChatMessage[];
  savedDevices: SavedDevice[];
  initialRoomId?: string;
  onStartHosting: () => void;
  onJoinController: (roomId: string, secret: string, alias?: string) => void;
  onRotatePin: () => void;
  onToggleControlPermission: () => void;
  onKickPeer: (peerId: string) => void;
  onSendChat: (text: string) => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onMouseMove: (x: number, y: number, force?: boolean) => void;
  onMouseClick: (button: MouseButton, x?: number, y?: number) => void;
  onMouseDoubleClick: (x?: number, y?: number) => void;
  onMouseScroll: (dy: number) => void;
  onKeyPress: (key: string, modifiers?: string[]) => void;
  onSystemAction: (action: SystemActionId) => void;
  onRemoveSavedDevice: (roomId: string) => void;
  onRenameSavedDevice: (roomId: string, alias: string) => void;
  onOpenMouseTab: () => void;
  onOpenSecurityTab: () => void;
  onOpenAgentTab: () => void;
}

export function LiveSessionView({
  hostIdentity,
  connectionState,
  role,
  authMethod,
  credentials,
  peers,
  permissions,
  errorMessage,
  latencyMs,
  busy,
  cursor,
  ripples,
  lastKeyCombo,
  lastTypedText,
  scrollIndicator,
  isScreenSharing,
  remoteScreenActive,
  localStream,
  remoteStream,
  agentFrameUrl,
  chatMessages,
  savedDevices,
  initialRoomId = '',
  onStartHosting,
  onJoinController,
  onRotatePin,
  onToggleControlPermission,
  onKickPeer,
  onSendChat,
  onStartScreenShare,
  onStopScreenShare,
  onMouseMove,
  onMouseClick,
  onMouseDoubleClick,
  onMouseScroll,
  onKeyPress,
  onSystemAction,
  onRemoveSavedDevice,
  onRenameSavedDevice,
  onOpenMouseTab,
  onOpenSecurityTab,
  onOpenAgentTab,
}: LiveSessionViewProps) {
  const [roomInput, setRoomInput] = useState(initialRoomId);
  const [secretInput, setSecretInput] = useState('');
  const [aliasInput, setAliasInput] = useState('');
  const [showPin, setShowPin] = useState(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [editingAlias, setEditingAlias] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialRoomId && !roomInput) {
      setRoomInput(initialRoomId);
    }
  }, [initialRoomId, roomInput]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const activeStream = role === 'host' ? localStream : remoteStream;
    if (videoEl.srcObject !== activeStream) {
      videoEl.srcObject = activeStream;
    }
  }, [localStream, remoteStream, role]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // ignore
    }
  };

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const getNormalizedCoords = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0.5, y: 0.5 };
    const rect = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const canControl = role === 'controller' && permissions.allowMouseKeyboard;

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canControl) return;
    const { x, y } = getNormalizedCoords(e.clientX, e.clientY);
    onMouseMove(x, y);
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canControl) return;
    stageRef.current?.focus();
    const { x, y } = getNormalizedCoords(e.clientX, e.clientY);
    onMouseClick('left', x, y);
  };

  const handleStageContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canControl) return;
    e.preventDefault();
    const { x, y } = getNormalizedCoords(e.clientX, e.clientY);
    onMouseClick('right', x, y);
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canControl) return;
    const { x, y } = getNormalizedCoords(e.clientX, e.clientY);
    onMouseDoubleClick(x, y);
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!canControl) return;
    onMouseScroll(e.deltaY > 0 ? -3 : 3);
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canControl) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    const modifiers: string[] = [];
    if (e.ctrlKey) modifiers.push('Control');
    if (e.altKey) modifiers.push('Alt');
    if (e.shiftKey) modifiers.push('Shift');
    if (e.metaKey) modifiers.push('Meta');
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    onKeyPress(e.key, modifiers);
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinController(roomInput, secretInput, aliasInput);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    onSendChat(chatDraft);
    setChatDraft('');
  };

  const controllerShareUrl = credentials
    ? `${window.location.origin}/?mode=controller&room=${credentials.roomId}`
    : '';

  const hasVideoStream =
    (role === 'host' && Boolean(localStream)) ||
    (role === 'controller' && Boolean(remoteStream) && permissions.allowScreenView);

  if (connectionState !== 'connected') {
    const featureCards = [
      {
        title: 'موس و ترک‌پد دقیق',
        desc: 'کنترل لمسی با حساسیت تنظیم‌پذیر، قفل درگ و نوار اسکرول عمودی',
        img: TRACKPAD_IMG,
        action: onOpenMouseTab,
        actionLabel: 'ورود به ترک‌پد',
      },
      {
        title: 'امنیت و رمز ثابت',
        desc: 'هش نمک‌دار روی سرور، مجوزهای لحظه‌ای و تاریخچه تلاش‌های ورود',
        img: SECURITY_IMG,
        action: onOpenSecurityTab,
        actionLabel: 'تنظیمات امنیتی',
      },
      {
        title: 'عامل دسکتاپ واقعی',
        desc: 'اجرای سبک روی ویندوز، مک و لینوکس برای کنترل مستقیم سیستم‌عامل',
        img: AGENT_IMG,
        action: onOpenAgentTab,
        actionLabel: 'دانلود عامل',
      },
    ];

    return (
      <div className="space-y-8">
        {/* Cinematic Graphic Hero */}
        <section className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800/90 bg-slate-950 min-h-[260px] sm:min-h-[300px] flex items-end shadow-xl shadow-slate-950/15 dark:shadow-black/40">
          <img
            src={HERO_IMG}
            alt="محیط کاری مدرن مدیریت سیستم از راه دور"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-slate-950/95 via-slate-950/75 to-slate-950/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />

          <div className="relative z-10 p-6 sm:p-9 lg:p-10 max-w-2xl space-y-4">
            <h1
              className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
              style={{ textWrap: 'balance' }}
            >
              کنترل حرفه‌ای سیستم، صفحه نمایش، موس و کیبورد از راه دور
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              اتصال امن با شناسه دائمی ۹ رقمی و رمز ثابت بدون حضور کاربر، اشتراک‌گذاری
              زنده WebRTC و پنل مدیریت یکپارچه.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartHosting}
                disabled={busy || connectionState === 'connecting'}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl shadow-lg shadow-blue-600/30 transition-all whitespace-nowrap disabled:opacity-60"
              >
                {busy ? 'در حال آماده‌سازی...' : 'شروع میزبانی این سیستم'}
              </button>
              <button
                type="button"
                onClick={onOpenSecurityTab}
                className="px-5 py-2.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 rounded-xl transition-colors whitespace-nowrap"
              >
                تعریف رمز ثابت
              </button>
            </div>
          </div>
        </section>

        {errorMessage && (
          <div className="px-4 py-3 text-sm text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded-xl">
            {errorMessage}
          </div>
        )}

        {/* Primary 2-Column Connect & Host Studio Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Controller Connect Panel */}
          <form
            onSubmit={handleConnectSubmit}
            className="flex flex-col justify-between bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-6 sm:p-7 space-y-6 shadow-sm"
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    اتصال به سیستم مقصد
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    ورود با رمز عبور ثابت یا کد امنیتی یک‌بارمصرف (PIN)
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <MousePointerClick className="w-5 h-5" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="room-id-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    شناسه نشست یا دستگاه (۶ تا ۹ رقم)
                  </label>
                  <input
                    id="room-id-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="482 910 374"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-base font-mono tabular-nums ltr-dir text-center bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="pin-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    رمز ثابت یا PIN موقت
                  </label>
                  <input
                    id="pin-input"
                    type="password"
                    maxLength={128}
                    placeholder="••••••••"
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-base font-mono ltr-dir text-center bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="alias-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  نام دلخواه سیستم (برای دفترچه دستگاه‌ها)
                </label>
                <input
                  id="alias-input"
                  type="text"
                  maxLength={40}
                  placeholder="مثلاً: سیستم مدیر یا سرور حسابداری"
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={connectionState === 'connecting' || busy}
              className="w-full py-3 px-5 text-sm font-semibold text-white bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 rounded-xl shadow-md shadow-blue-600/20 transition-all whitespace-nowrap"
            >
              {connectionState === 'connecting'
                ? 'در حال احراز هویت و اتصال...'
                : 'اتصال به سیستم مقصد'}
            </button>
          </form>

          {/* Persistent Host Device Panel */}
          <div className="flex flex-col justify-between bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-6 sm:p-7 space-y-6 shadow-sm">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    شناسه دائمی این دستگاه
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {hostIdentity?.alias || 'رایانه من'}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <MonitorUp className="w-5 h-5" />
                </div>
              </div>

              <div className="relative p-5 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden space-y-3">
                <div
                  className="pointer-events-none absolute -top-12 -left-12 w-40 h-40 rounded-full opacity-25 blur-2xl"
                  style={{ background: 'radial-gradient(circle, #3B82F6, transparent 70%)' }}
                />
                <div className="relative flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-400">
                    شناسه دائمی ۹ رقمی
                  </span>
                  {hostIdentity && (
                    <button
                      type="button"
                      onClick={() => copyText(hostIdentity.deviceId, 'hostId')}
                      className="flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300"
                    >
                      {copiedField === 'hostId' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedField === 'hostId' ? 'کپی شد' : 'کپی'}
                    </button>
                  )}
                </div>
                <div className="relative text-3xl sm:text-[34px] font-bold font-mono tabular-nums ltr-dir text-center text-white tracking-wider py-1">
                  {hostIdentity ? formatRoomId(hostIdentity.deviceId) : '··· ··· ···'}
                </div>
                <div className="relative flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
                  <span>
                    رمز ثابت:{' '}
                    <strong
                      className={
                        hostIdentity?.hasFixedPassword && hostIdentity?.unattendedEnabled
                          ? 'text-emerald-400'
                          : 'text-slate-200'
                      }
                    >
                      {hostIdentity?.hasFixedPassword
                        ? hostIdentity.unattendedEnabled
                          ? 'فعال'
                          : 'موقتاً غیرفعال'
                        : 'تعریف نشده'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    PIN موقت:{' '}
                    <strong className="text-slate-200">
                      {hostIdentity?.allowTempPin !== false ? 'مجاز' : 'مسدود'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onStartHosting}
                disabled={busy || connectionState === 'connecting'}
                className="py-3 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
              >
                {busy ? 'در حال آماده‌سازی...' : 'شروع میزبانی'}
              </button>
              <button
                type="button"
                onClick={onOpenSecurityTab}
                className="flex items-center justify-center gap-1.5 py-3 px-4 text-sm font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200/80 dark:border-blue-500/30 rounded-xl transition-colors whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                {hostIdentity?.hasFixedPassword ? 'مدیریت رمز ثابت' : 'تعریف رمز ثابت'}
              </button>
            </div>
          </div>
        </div>

        {/* Graphic Feature Showcase Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {featureCards.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={card.action}
              className="group graphic-card relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800/90 bg-slate-950 aspect-[4/3] text-right shadow-md"
            >
              <img
                src={card.img}
                alt={card.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 space-y-1.5">
                <h3 className="text-base font-bold text-white">{card.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{card.desc}</p>
                <div className="pt-1 flex items-center gap-1 text-xs font-semibold text-blue-300 group-hover:text-blue-200">
                  <span>{card.actionLabel}</span>
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
                </div>
              </div>
            </button>
          ))}
        </section>

        {/* Saved Devices Address Book */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              دفترچه سیستم‌های ذخیره‌شده
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {savedDevices.length} دستگاه
            </span>
          </div>

          {savedDevices.length === 0 ? (
            <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              هنوز سیستمی ذخیره نشده است. پس از اولین اتصال موفق، نام و شناسه دستگاه
              برای اتصال سریع بعدی اینجا ثبت می‌شود.
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 text-right font-medium">نام سیستم</th>
                    <th className="py-3 px-4 text-right font-medium">شناسه دستگاه</th>
                    <th className="py-3 px-4 text-right font-medium">آخرین اتصال</th>
                    <th className="py-3 px-5 text-left font-medium">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {savedDevices.map((device) => (
                    <tr
                      key={device.roomId}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">
                        {editingDeviceId === device.roomId ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              onRenameSavedDevice(device.roomId, editingAlias);
                              setEditingDeviceId(null);
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              autoFocus
                              maxLength={40}
                              value={editingAlias}
                              onChange={(e) => setEditingAlias(e.target.value)}
                              className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-blue-500 rounded-md"
                            />
                            <button
                              type="submit"
                              className="text-xs text-blue-500 font-semibold"
                            >
                              ثبت
                            </button>
                          </form>
                        ) : (
                          device.alias
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums ltr-dir text-right text-slate-600 dark:text-slate-300">
                        {formatRoomId(device.roomId)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(device.lastConnectedAt).toLocaleDateString('fa-IR')}
                      </td>
                      <td className="py-3 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRoomInput(device.roomId);
                              setAliasInput(device.alias);
                              document.getElementById('pin-input')?.focus();
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/15 rounded-lg transition-colors whitespace-nowrap"
                          >
                            انتخاب
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeviceId(device.roomId);
                              setEditingAlias(device.alias);
                            }}
                            aria-label={`ویرایش نام ${device.alias}`}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveSavedDevice(device.roomId)}
                            aria-label={`حذف ${device.alias}`}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  // Connected View (Host OR Controller)
  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">نقش:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {role === 'host' ? 'سیستم میزبان' : 'کنترل‌گر'}
            </span>
            {role === 'controller' && authMethod && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ({authMethod === 'fixed' ? 'رمز ثابت' : 'PIN موقت'})
              </span>
            )}
          </div>

          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">شناسه:</span>
            <span className="font-mono font-semibold tabular-nums ltr-dir text-slate-900 dark:text-white">
              {credentials ? formatRoomId(credentials.roomId) : '—'}
            </span>
            {credentials && (
              <button
                type="button"
                onClick={() => copyText(credentials.roomId, 'room')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
                title="کپی شناسه"
              >
                {copiedField === 'room' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {role === 'host' && credentials && (
            <>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  PIN موقت:
                </span>
                <span className="font-mono font-semibold tabular-nums ltr-dir text-slate-900 dark:text-white">
                  {showPin ? credentials.pin : '••••'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
                  title="نمایش/مخفی کردن"
                >
                  {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onRotatePin}
                  disabled={busy}
                  className="p-1 text-slate-400 hover:text-blue-400 rounded"
                  title="تولید رمز موقت جدید"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {latencyMs !== null && (
            <>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums ltr-dir">
                {latencyMs} ms
              </span>
            </>
          )}

          {(() => {
            const bridge = resolveBridgeSummary(peers);
            if (!bridge.label) return null;
            return (
              <>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {bridge.isAndroidHost ? (
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{bridge.label}</span>
                </span>
              </>
            );
          })()}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'host' && (
            <>
              <button
                type="button"
                onClick={onToggleControlPermission}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                  permissions.allowMouseKeyboard
                    ? 'text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    : 'text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40'
                }`}
              >
                {permissions.allowMouseKeyboard ? 'کنترل فعال' : 'فقط مشاهده'}
              </button>
              <button
                type="button"
                onClick={() => copyText(controllerShareUrl, 'link')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {copiedField === 'link' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedField === 'link' ? 'کپی شد' : 'لینک کنترل‌گر'}
              </button>
              <button
                type="button"
                onClick={isScreenSharing ? onStopScreenShare : onStartScreenShare}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  isScreenSharing
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md shadow-blue-600/20'
                }`}
              >
                <TvMinimalPlay className="w-3.5 h-3.5" />
                {isScreenSharing ? 'توقف اشتراک' : 'اشتراک صفحه'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            تمام‌صفحه
          </button>
        </div>
      </div>

      {role === 'controller' && !permissions.allowMouseKeyboard && (
        <div className="px-4 py-2.5 text-xs sm:text-sm bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200 rounded-xl">
          حالت فقط مشاهده (View-Only) توسط میزبان فعال شده است؛ کنترل موس و کیبورد
          موقتاً غیرفعال است.
        </div>
      )}

      {/* Live Remote Viewport Stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        onMouseMove={handleStageMouseMove}
        onClick={handleStageClick}
        onContextMenu={handleStageContextMenu}
        onDoubleClick={handleStageDoubleClick}
        onWheel={handleStageWheel}
        onKeyDown={handleStageKeyDown}
        className={`relative w-full aspect-[16/9] min-h-[340px] max-h-[68vh] bg-[#050811] border border-slate-800 rounded-2xl overflow-hidden select-none outline-none shadow-2xl shadow-black/40 focus-visible:ring-2 focus-visible:ring-blue-500 ${
          canControl ? 'cursor-crosshair' : 'cursor-default'
        }`}
      >
        {!hasVideoStream && !agentFrameUrl && (
          <div
            className="absolute inset-0 opacity-30 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(59,130,246,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.16) 1px, transparent 1px)',
              backgroundSize: '44px 44px',
            }}
          />
        )}

        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-contain bg-slate-950 ${
            hasVideoStream ? 'block' : 'hidden'
          }`}
        />

        {!hasVideoStream && agentFrameUrl && permissions.allowScreenView && (
          <img
            src={agentFrameUrl}
            alt="تصویر زنده سیستم میزبان"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-contain bg-slate-950"
          />
        )}

        {!hasVideoStream && (!agentFrameUrl || !permissions.allowScreenView) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
            <div className="max-w-md space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-blue-400">
                <Monitor className="w-7 h-7" />
              </div>
              <p className="text-base font-semibold text-white">
                {!permissions.allowScreenView
                  ? 'مشاهده تصویر صفحه نمایش توسط میزبان محدود شده است'
                  : role === 'host'
                    ? 'بوم کنترل زنده میزبان آماده است'
                    : 'سطح کنترل زنده آماده دریافت ورودی است'}
              </p>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                {role === 'host'
                  ? 'برای ارسال تصویر صفحه نمایش، دکمه «اشتراک صفحه» را بزنید. حرکات موس، کلیک‌ها و کلیدهای ارسالی از کنترل‌گر روی همین بوم نمایش داده می‌شوند.'
                  : 'موس را حرکت دهید، کلیک کنید، اسکرول کنید یا تایپ کنید.'}
              </p>
            </div>
          </div>
        )}

        {ripples.map((r) => (
          <span
            key={r.id}
            style={{
              left: `${r.x * 100}%`,
              top: `${r.y * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className={`absolute pointer-events-none w-11 h-11 rounded-full border-2 animate-ping ${
              r.button === 'right'
                ? 'border-amber-400'
                : r.button === 'double'
                  ? 'border-emerald-400'
                  : 'border-blue-400'
            }`}
          />
        ))}

        <div
          style={{
            left: `${cursor.x * 100}%`,
            top: `${cursor.y * 100}%`,
          }}
          className="absolute pointer-events-none transition-transform duration-75"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="-translate-x-0.5 -translate-y-0.5 drop-shadow-[0_0_6px_rgba(59,130,246,0.7)]"
          >
            <path
              d="M4 3L11.5 20L14.2 13.2L21 10.5L4 3Z"
              fill={cursor.downButton ? '#3B82F6' : '#FFFFFF'}
              stroke="#0F172A"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="absolute bottom-0 inset-x-0 px-5 py-3 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pointer-events-none">
          <div className="flex items-center gap-3 font-mono tabular-nums ltr-dir">
            <span>
              X {Math.round(cursor.x * 100)}% · Y {Math.round(cursor.y * 100)}%
            </span>
            {lastKeyCombo && (
              <span className="text-blue-300">Key: {lastKeyCombo}</span>
            )}
            {scrollIndicator && Date.now() - scrollIndicator.ts < 1200 && (
              <span className="text-amber-300">
                Scroll {scrollIndicator.dy > 0 ? '↑' : '↓'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <span>{cursor.lastAction}</span>
            {remoteScreenActive && role === 'controller' && permissions.allowScreenView && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400">تصویر زنده متصل</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-5 space-y-3">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Keyboard className="w-4 h-4 text-blue-500" />
            میانبرهای سریع
          </span>

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Alt+Tab', action: () => onKeyPress('Tab', ['Alt']) },
              { label: 'Win+D', action: () => onKeyPress('d', ['Meta']) },
              { label: 'Ctrl+C', action: () => onKeyPress('c', ['Control']) },
              { label: 'Ctrl+V', action: () => onKeyPress('v', ['Control']) },
              { label: 'Task Mgr', action: () => onSystemAction('task_manager') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={!canControl}
                onClick={item.action}
                className="keycap-surface px-3 py-1.5 text-xs font-mono ltr-dir font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-lg whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              disabled={role !== 'controller' || !permissions.allowSystemActions}
              onClick={() => onSystemAction('lock')}
              className="keycap-surface flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-lg whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              قفل
            </button>
          </div>

          {/* Quick Android Navigation Keys (shown when host is Android or always accessible for ADB bridge) */}
          {resolveBridgeSummary(peers).isAndroidHost && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold ml-1 flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5" />
                کلیدهای اندروید:
              </span>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('android_back')}
                className="keycap-surface flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-lg"
              >
                <ArrowRight className="w-3 h-3" />
                بازگشت
              </button>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('android_home')}
                className="keycap-surface flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-lg"
              >
                <Home className="w-3 h-3" />
                خانه
              </button>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('android_recents')}
                className="keycap-surface flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-lg"
              >
                <Square className="w-3 h-3" />
                اخیر
              </button>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('android_notifications')}
                className="keycap-surface flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-lg"
              >
                <Bell className="w-3 h-3" />
                اعلان‌ها
              </button>
            </div>
          )}

          {lastTypedText && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                آخرین متن همگام‌شده:
              </p>
              <p className="text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#080D18] rounded-lg px-3 py-2 break-words">
                {lastTypedText}
              </p>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              اعضای متصل
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {peers.length}
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {peers.map((peer) => (
              <div
                key={peer.peerId}
                className="py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-800 dark:text-slate-100 truncate">
                    {peer.label}
                  </div>
                  <div className="text-slate-400 dark:text-slate-500">
                    {peer.role === 'host'
                      ? peer.isAgent
                        ? 'عامل میزبان'
                        : 'میزبان'
                      : peer.authMethod === 'fixed'
                        ? 'کنترل‌گر · رمز ثابت'
                        : 'کنترل‌گر · PIN موقت'}
                    {peer.platform ? ` · ${PLATFORM_LABELS[peer.platform]}` : ''}
                  </div>
                </div>
                {role === 'host' && peer.role === 'controller' && (
                  <button
                    type="button"
                    onClick={() => onKickPeer(peer.peerId)}
                    title="قطع دسترسی این کنترل‌گر"
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg shrink-0"
                  >
                    <UserX className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-5 flex flex-col justify-between space-y-3">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-blue-500" />
            گفتگوی زنده نشست
          </span>

          <div className="flex-1 min-h-[110px] max-h-[160px] overflow-y-auto space-y-2 pr-1">
            {chatMessages.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 pt-4 text-center">
                هنوز پیامی ارسال نشده است.
              </p>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`text-xs rounded-xl px-3 py-2 ${
                    msg.fromRole === role
                      ? 'bg-gradient-to-l from-blue-600 to-indigo-600 text-white mr-6'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 ml-6'
                  }`}
                >
                  <div className="break-words">{msg.text}</div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={500}
              disabled={!permissions.allowChat}
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder={
                permissions.allowChat ? 'ارسال پیام...' : 'چت غیرفعال است'
              }
              className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!permissions.allowChat || !chatDraft.trim()}
              aria-label="ارسال پیام"
              className="p-2.5 bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-45 text-white rounded-xl transition-all shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
