import {
  Activity,
  Check,
  ClipboardCopy,
  Copy,
  Cpu,
  HardDrive,
  Lock,
  Moon,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AgentTelemetry,
  HostInfo,
  SessionEventItem,
  SessionRole,
  SystemActionId,
} from '../types';

interface SystemManagerViewProps {
  role: SessionRole;
  agentTelemetry: AgentTelemetry | null;
  lastClipboard: { text: string; fromRole: string; ts: number } | null;
  events: SessionEventItem[];
  onSystemAction: (action: SystemActionId) => void;
  onPushClipboard: (text: string) => void;
}

function formatBytesToGb(bytes: number): string {
  return (bytes / 1024 ** 3).toFixed(1);
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} روز و ${hours} ساعت`;
  if (hours > 0) return `${hours} ساعت و ${mins} دقیقه`;
  return `${mins} دقیقه`;
}

function RadialGauge({
  percent,
  label,
  sublabel,
  strokeColor,
}: {
  percent: number;
  label: string;
  sublabel?: string;
  strokeColor: string;
}) {
  const safe = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safe / 100);

  return (
    <div className="p-5 flex items-center gap-4">
      <div className="relative w-20 h-20 shrink-0">
        <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            className="text-slate-200/80 dark:text-slate-800"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
          {Math.round(safe)}%
        </div>
      </div>
      <div className="min-w-0 space-y-0.5">
        <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
        {sublabel && (
          <div className="text-xs font-mono tabular-nums ltr-dir text-right text-slate-700 dark:text-slate-300 truncate">
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
}

export function SystemManagerView({
  role,
  agentTelemetry,
  lastClipboard,
  events,
  onSystemAction,
  onPushClipboard,
}: SystemManagerViewProps) {
  const [serverInfo, setServerInfo] = useState<HostInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [clipboardDraft, setClipboardDraft] = useState('');
  const [copiedRemoteClip, setCopiedRemoteClip] = useState(false);
  const [eventFilter, setEventFilter] = useState<'all' | 'mouse' | 'keyboard' | 'system' | 'clipboard'>('all');
  const [confirmAction, setConfirmAction] = useState<{
    id: SystemActionId;
    label: string;
  } | null>(null);

  const loadHostInfo = async () => {
    setLoadingInfo(true);
    try {
      const res = await fetch('/api/host-info');
      if (res.ok) {
        setServerInfo((await res.json()) as HostInfo);
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingInfo(false);
    }
  };

  useEffect(() => {
    void loadHostInfo();
  }, []);

  const canSendCommands = role === 'controller';

  const triggerAction = (id: SystemActionId, label: string, dangerous = false) => {
    if (!canSendCommands) return;
    if (dangerous) {
      setConfirmAction({ id, label });
    } else {
      onSystemAction(id);
    }
  };

  const filteredEvents =
    eventFilter === 'all'
      ? events
      : events.filter((ev) => ev.category === eventFilter);

  const serverRamUsedPercent = serverInfo
    ? Math.round(
        ((serverInfo.totalMemBytes - serverInfo.freeMemBytes) /
          Math.max(1, serverInfo.totalMemBytes)) *
          100,
      )
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            مدیریت سیستم و همگام‌سازی
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            وضعیت واقعی سخت‌افزار، ارسال فرمان‌های کنترلی، همگام‌سازی کلیپ‌بورد و گزارش
            رویدادهای نشست
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHostInfo()}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0E1628] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingInfo ? 'animate-spin' : ''}`} />
          به‌روزرسانی مشخصات
        </button>
      </div>

      {/* Real System Telemetry Grid with Radial Gauges */}
      <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Cpu className="w-4 h-4 text-blue-500" />
            {agentTelemetry
              ? `مشخصات زنده سیستم مقصد (${agentTelemetry.hostname})`
              : 'مشخصات واقعی سرور میزبان'}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {agentTelemetry
              ? 'دریافت‌شده از عامل دسکتاپ'
              : 'در انتظار اتصال عامل دسکتاپ برای آمار سیستم مقصد'}
          </span>
        </div>

        {agentTelemetry ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200/70 dark:divide-slate-800">
            <div className="p-5 flex flex-col justify-center space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">سیستم‌عامل</div>
              <div className="text-base font-semibold text-slate-900 dark:text-white ltr-dir text-right">
                {agentTelemetry.os}
              </div>
              {agentTelemetry.screenWidth && agentTelemetry.screenHeight && (
                <div className="text-xs font-mono tabular-nums ltr-dir text-right text-slate-500 dark:text-slate-400">
                  {agentTelemetry.screenWidth} × {agentTelemetry.screenHeight}
                </div>
              )}
            </div>
            <RadialGauge
              percent={agentTelemetry.cpuPercent}
              label="پردازنده (CPU)"
              sublabel="بار لحظه‌ای"
              strokeColor="#3B82F6"
            />
            <RadialGauge
              percent={agentTelemetry.memoryPercent}
              label="حافظه (RAM)"
              sublabel={`${agentTelemetry.memoryUsedGb} / ${agentTelemetry.memoryTotalGb} GB`}
              strokeColor="#10B981"
            />
            <RadialGauge
              percent={agentTelemetry.diskPercent ?? 0}
              label="فضای دیسک"
              sublabel="درایو اصلی"
              strokeColor="#F59E0B"
            />
          </div>
        ) : loadingInfo && !serverInfo ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
            در حال دریافت اطلاعات سخت‌افزاری سرور...
          </div>
        ) : serverInfo ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200/70 dark:divide-slate-800">
            <div className="p-5 flex flex-col justify-center space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">نام میزبان و پلتفرم</div>
              <div className="text-sm font-semibold font-mono ltr-dir text-right text-slate-900 dark:text-white truncate">
                {serverInfo.hostname}
              </div>
              <div className="text-xs font-mono ltr-dir text-right text-slate-500 dark:text-slate-400">
                {serverInfo.platform} · {serverInfo.arch}
              </div>
            </div>
            <div className="p-5 flex flex-col justify-center space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">هسته‌های پردازنده</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {serverInfo.cpuCount} هسته
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {serverInfo.cpuModel}
              </div>
            </div>
            <RadialGauge
              percent={serverRamUsedPercent}
              label="حافظه سرور (RAM)"
              sublabel={`${formatBytesToGb(serverInfo.totalMemBytes - serverInfo.freeMemBytes)} / ${formatBytesToGb(serverInfo.totalMemBytes)} GB`}
              strokeColor="#3B82F6"
            />
            <div className="p-5 flex flex-col justify-center space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">مدت روشن بودن</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {formatUptime(serverInfo.uptimeSeconds)}
              </div>
              <div className="text-xs font-mono ltr-dir text-right text-slate-500 dark:text-slate-400 flex items-center justify-end gap-1">
                <HardDrive className="w-3 h-3" />
                Node {serverInfo.nodeVersion}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 text-sm text-rose-600 dark:text-rose-400">
            خطا در دریافت اطلاعات سرور.
          </div>
        )}
      </div>

      {/* Actions & Clipboard 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Remote Power & System Actions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              فرمان‌های سیستم و رسانه
            </h2>
            {!canSendCommands && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                نیاز به اتصال کنترل‌گر
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('lock', 'قفل صفحه')}
              className="flex flex-col items-start gap-2 p-3 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors"
            >
              <Lock className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                قفل صفحه
              </span>
            </button>

            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('task_manager', 'مدیریت وظایف')}
              className="flex flex-col items-start gap-2 p-3 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors"
            >
              <Activity className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                مدیریت وظایف
              </span>
            </button>

            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('mute_toggle', 'قطع/وصل صدا')}
              className="flex flex-col items-start gap-2 p-3 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors"
            >
              <VolumeX className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                قطع/وصل صدا
              </span>
            </button>

            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('volume_up', 'افزایش صدا')}
              className="flex flex-col items-start gap-2 p-3 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors"
            >
              <Volume2 className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                افزایش صدا
              </span>
            </button>

            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('play_pause', 'پخش/توقف رسانه')}
              className="flex flex-col items-start gap-2 p-3 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors"
            >
              <Play className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                پخش / توقف
              </span>
            </button>

            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('sleep', 'حالت خواب', true)}
              className="flex flex-col items-start gap-2 p-3 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors"
            >
              <Moon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                حالت خواب
              </span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('restart', 'راه‌اندازی مجدد', true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 disabled:opacity-45 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              راه‌اندازی مجدد
            </button>
            <button
              type="button"
              disabled={!canSendCommands}
              onClick={() => triggerAction('shutdown', 'خاموش کردن سیستم', true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 disabled:opacity-45 rounded-lg transition-colors"
            >
              <Power className="w-3.5 h-3.5" />
              خاموش کردن
            </button>
          </div>

          {confirmAction && (
            <div className="p-3.5 rounded-lg bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs">
                آیا از ارسال فرمان «{confirmAction.label}» مطمئن هستید؟
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-3 py-1 text-xs text-slate-300 hover:text-white rounded"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSystemAction(confirmAction.id);
                    setConfirmAction(null);
                  }}
                  className="px-3 py-1 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded"
                >
                  تایید ارسال
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Clipboard Bridge */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              همگام‌سازی کلیپ‌بورد دوطرفه
            </h2>
            <textarea
              rows={3}
              maxLength={4000}
              placeholder="متن یا لینک برای ارسال به کلیپ‌بورد سیستم مقابل..."
              value={clipboardDraft}
              onChange={(e) => setClipboardDraft(e.target.value)}
              disabled={role === 'none'}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50 resize-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={role === 'none' || !clipboardDraft}
                onClick={() => {
                  onPushClipboard(clipboardDraft);
                  setClipboardDraft('');
                }}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 rounded-lg transition-colors"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                ارسال به کلیپ‌بورد مقابل
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                آخرین کلیپ‌بورد دریافتی
              </span>
              {lastClipboard && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(lastClipboard.text);
                      setCopiedRemoteClip(true);
                      window.setTimeout(() => setCopiedRemoteClip(false), 1500);
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium"
                >
                  {copiedRemoteClip ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedRemoteClip ? 'کپی شد' : 'کپی در دستگاه من'}
                </button>
              )}
            </div>
            {lastClipboard ? (
              <p className="text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 break-words max-h-24 overflow-y-auto">
                {lastClipboard.text}
              </p>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                هنوز متنی از سیستم مقابل دریافت نشده است.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Real Session Event Log Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            گزارش زنده رویدادهای نشست
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[
              { id: 'all', label: 'همه' },
              { id: 'mouse', label: 'موس' },
              { id: 'keyboard', label: 'کیبورد' },
              { id: 'system', label: 'سیستم' },
              { id: 'clipboard', label: 'کلیپ‌بورد' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setEventFilter(
                    tab.id as 'all' | 'mouse' | 'keyboard' | 'system' | 'clipboard',
                  )
                }
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  eventFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            رویدادی در این دسته‌بندی ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredEvents.map((ev) => (
                  <tr
                    key={ev.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums ltr-dir text-right text-slate-400 whitespace-nowrap w-24">
                      {new Date(ev.timestamp).toLocaleTimeString('fa-IR')}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap w-20">
                      {ev.direction === 'out'
                        ? 'ارسالی'
                        : ev.direction === 'in'
                          ? 'دریافتی'
                          : 'نشست'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                      {ev.summary}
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
