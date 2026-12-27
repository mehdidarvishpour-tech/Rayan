import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Laptop,
  Link2,
  Monitor,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { formatRoomId } from '../hooks/useRemoteSession';
import type {
  ConnectionState,
  HostIdentity,
  PeerPresence,
  RoomCredentials,
} from '../types';
import {
  detectLocalPlatform,
  PLATFORM_LABELS,
  resolveBridgeSummary,
  type BridgeModeId,
} from '../utils/platform';
import { PWAInstallButton } from './PWAInstallButton';

interface CrossPlatformViewProps {
  hostIdentity: HostIdentity | null;
  credentials: RoomCredentials | null;
  connectionState: ConnectionState;
  peers: PeerPresence[];
  busy: boolean;
  onStartHosting: () => void;
  onOpenSessionTab: () => void;
  onOpenAgentTab: () => void;
  onOpenFilesTab: () => void;
  onOpenAudioTab: () => void;
}

interface ScenarioCard {
  id: BridgeModeId;
  title: string;
  subtitle: string;
  controllerType: 'android' | 'windows';
  hostType: 'android' | 'windows';
  summary: string;
  steps: string[];
  capabilityNote: string;
  accent: string;
  downloadLabel?: string;
  downloadUrl?: (roomId: string) => string;
  downloadFile?: (roomId: string) => string;
}

const SCENARIOS: ScenarioCard[] = [
  {
    id: 'android_to_android',
    title: 'اندروید به اندروید',
    subtitle: 'کنترل گوشی یا تبلت از گوشی دیگر',
    controllerType: 'android',
    hostType: 'android',
    summary:
      'برای پشتیبانی از گوشی اندرویدی با یک گوشی دیگر؛ شامل مشاهده صفحه، لمس و اسکرول، کلیدهای بازگشت/خانه، فایل‌ها و صدای زنده.',
    steps: [
      'اپلیکیشن «رایان کنترل» را روی هر دو گوشی اندرویدی نصب کنید (PWA).',
      'روی گوشی میزبان «شروع میزبانی» را بزنید و شناسه ۹ رقمی و رمز را بردارید.',
      'روی گوشی دوم شناسه و رمز ثابت یا PIN را وارد کنید.',
      'برای لمس خودکار و دسترسی به حافظه داخلی (/sdcard)، پل اندروید (ADB) را فعال کنید.',
    ],
    capabilityNote:
      'بدون ADB: نمایش صفحه، چت، کلیپ‌بورد، صدا و فایل‌های اشتراکی. با پل ADB (Termux): لمس واقعی، کلیدهای اندروید و مرور کامل /sdcard.',
    accent: 'from-emerald-500/20 via-teal-500/10 to-transparent border-emerald-500/30',
    downloadLabel: 'دانلود پل اندروید (ADB)',
    downloadUrl: (id) => `/api/android-script?roomId=${encodeURIComponent(id)}`,
    downloadFile: (id) => `rayan_android_adb_${id}.py`,
  },
  {
    id: 'windows_to_windows',
    title: 'ویندوز به ویندوز',
    subtitle: 'کنترل کامل دسکتاپ و لپ‌تاپ ویندوزی',
    controllerType: 'windows',
    hostType: 'windows',
    summary:
      'اتصال مستقیم دو سیستم ویندوز ۱۰/۱۱ با نرخ فریم بالا، ترک‌پد، کیبورد کامل، درایوهای C:/D:، کپی/پیست و رمز ثابت دائمی.',
    steps: [
      'روی رایانه میزبان دکمه «شروع میزبانی» را بزنید یا فایل راه‌انداز ویندوز (.bat) را اجرا کنید.',
      'در بخش «امنیت و رمز ثابت» یک رمز دائمی تعریف کنید تا اتصال همیشگی فعال شود.',
      'روی سیستم کنترل‌گر شناسه ۹ رقمی را وارد کرده و متصل شوید.',
    ],
    capabilityNote:
      'با عامل ویندوز: کنترل کامل موس و کیبورد سیستم‌عامل، دسترسی واقعی به تمام درایوها، آمار CPU/RAM و فرمان‌های پاور.',
    accent: 'from-blue-500/20 via-indigo-500/10 to-transparent border-blue-500/30',
    downloadLabel: 'دانلود راه‌انداز ویندوز (.bat)',
    downloadUrl: (id) => `/api/windows-launcher?roomId=${encodeURIComponent(id)}`,
    downloadFile: (id) => `rayan_windows_${id}.bat`,
  },
  {
    id: 'android_to_windows',
    title: 'اندروید به ویندوز',
    subtitle: 'مدیریت رایانه ویندوزی با گوشی اندروید',
    controllerType: 'android',
    hostType: 'windows',
    summary:
      'مناسب کنترل سیستم منزل یا محل کار از طریق گوشی؛ تبدیل صفحه لمسی گوشی به ترک‌پد دقیق، کیبورد و دسترسی به فایل‌های درایو ویندوز.',
    steps: [
      'روی رایانه ویندوزی فایل راه‌انداز (.bat) یا عامل دسکتاپ را با رمز ثابت اجرا کنید.',
      'در گوشی اندرویدی اپلیکیشن را نصب و شناسه ۹ رقمی ویندوز را وارد کنید.',
      'از بخش «موس و ترک‌پد» یا نمایش زنده صفحه برای کنترل لمسی دسکتاپ استفاده کنید.',
    ],
    capabilityNote:
      'پشتیبانی کامل از ترک‌پد لمسی، کلیک چپ/راست، کیبورد فارسی، کپی/پیست فایل‌های درایو و صدای زنده سیستم.',
    accent: 'from-cyan-500/20 via-blue-500/10 to-transparent border-cyan-500/30',
    downloadLabel: 'دانلود عامل ویندوز (.bat)',
    downloadUrl: (id) => `/api/windows-launcher?roomId=${encodeURIComponent(id)}`,
    downloadFile: (id) => `rayan_windows_${id}.bat`,
  },
  {
    id: 'windows_to_android',
    title: 'ویندوز به اندروید',
    subtitle: 'کنترل گوشی اندرویدی با موس و کیبورد ویندوز',
    controllerType: 'windows',
    hostType: 'android',
    summary:
      'صفحه گوشی را روی مانیتور ویندوز ببینید، با موس کلیک و اسکرول کنید، از کلیدهای خانه/بازگشت استفاده کنید و پوشه‌های /sdcard را مدیریت کنید.',
    steps: [
      'گزینه USB Debugging یا Wireless Debugging را در تنظیمات توسعه‌دهنده گوشی روشن کنید.',
      'فایل پل اندروید (rayan_android_adb.py) را روی ویندوز کنار ابزار adb اجرا کنید.',
      'در مرورگر یا اپلیکیشن ویندوز، شناسه ۹ رقمی را وارد کنید تا کنترل با موس فعال شود.',
    ],
    capabilityNote:
      'شامل نمایش صفحه اندروید، لمس با کلیک موس، اسکرول لمسی، کلیدهای Back/Home/Recents، اعلان‌ها و کپی/پیست فایل‌های گوشی.',
    accent: 'from-violet-500/20 via-fuchsia-500/10 to-transparent border-violet-500/30',
    downloadLabel: 'دانلود پل اندروید (ADB)',
    downloadUrl: (id) => `/api/android-script?roomId=${encodeURIComponent(id)}`,
    downloadFile: (id) => `rayan_android_adb_${id}.py`,
  },
];

function PlatformDeviceIcon({ type }: { type: 'android' | 'windows' }) {
  if (type === 'android') {
    return <Smartphone className="w-5 h-5 text-emerald-400 shrink-0" />;
  }
  return <Monitor className="w-5 h-5 text-blue-400 shrink-0" />;
}

export function CrossPlatformView({
  hostIdentity,
  credentials,
  connectionState,
  peers,
  busy,
  onStartHosting,
  onOpenSessionTab,
  onOpenAgentTab,
  onOpenFilesTab,
  onOpenAudioTab,
}: CrossPlatformViewProps) {
  const [selectedId, setSelectedId] = useState<BridgeModeId>('windows_to_android');
  const [copiedLink, setCopiedLink] = useState(false);

  const localInfo = detectLocalPlatform();
  const bridge = resolveBridgeSummary(peers);
  const roomId = credentials?.roomId || hostIdentity?.deviceId || '482910374';
  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${encodeURIComponent(roomId)}`
      : `/?room=${roomId}`;

  const activeScenario =
    SCENARIOS.find((s) => s.id === selectedId) || SCENARIOS[0];

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-l from-[#0F1B33] via-[#0B1426] to-[#080D18] border border-slate-200/80 dark:border-slate-800/90 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-lg">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-blue-300">
            {localInfo.formFactor === 'mobile' ? (
              <Smartphone className="w-4 h-4" />
            ) : (
              <Laptop className="w-4 h-4" />
            )}
            <span>دستگاه فعلی: {localInfo.label}</span>
            {connectionState === 'connected' && bridge.label && (
              <>
                <span className="text-slate-600">|</span>
                <span className="text-emerald-400">
                  پل فعال: {bridge.label}
                </span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">
            اتصال چندپلتفرمی اندروید و ویندوز
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            تمامی حالت‌های{' '}
            <strong className="text-white">اندروید به اندروید</strong>،{' '}
            <strong className="text-white">ویندوز به ویندوز</strong>،{' '}
            <strong className="text-white">اندروید به ویندوز</strong> و{' '}
            <strong className="text-white">ویندوز به اندروید</strong> با یک شناسه
            ۹ رقمی و رمز ثابت یکسان پشتیبانی می‌شوند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton label="نصب روی اندروید / ویندوز" />
          <button
            type="button"
            onClick={handleCopyInvite}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-100 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors whitespace-nowrap"
          >
            {copiedLink ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Link2 className="w-4 h-4 text-blue-400" />
            )}
            <span>{copiedLink ? 'لینک کپی شد' : 'کپی لینک اتصال'}</span>
          </button>
        </div>
      </div>

      {/* 4 Interactive Bridge Mode Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SCENARIOS.map((item) => {
          const isSelected = selectedId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`text-right rounded-2xl border p-5 transition-all bg-gradient-to-l ${item.accent} ${
                isSelected
                  ? 'ring-2 ring-blue-500 bg-white dark:bg-slate-900 shadow-lg'
                  : 'bg-white/90 dark:bg-slate-900/80 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-center">
                    <PlatformDeviceIcon type={item.controllerType} />
                  </div>
                  <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-center">
                    <PlatformDeviceIcon type={item.hostType} />
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {PLATFORM_LABELS[item.controllerType]} ←{' '}
                  {PLATFORM_LABELS[item.hostType]}
                </span>
              </div>

              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {item.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {item.subtitle}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 leading-relaxed">
                {item.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected Scenario Guide & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                راهنمای راه‌اندازی: {activeScenario.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {activeScenario.capabilityNote}
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums ltr-dir text-sm font-semibold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white">
              <span>{formatRoomId(roomId)}</span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="text-slate-400 hover:text-blue-500"
                aria-label="کپی لینک نشست"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {activeScenario.steps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-blue-600/15 text-blue-600 dark:text-blue-400 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                onOpenSessionTab();
                if (connectionState !== 'connected') {
                  onStartHosting();
                }
              }}
              disabled={busy}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors"
            >
              {connectionState === 'connected'
                ? 'ورود به نشست فعال'
                : 'شروع میزبانی با این دستگاه'}
            </button>

            {activeScenario.downloadUrl && activeScenario.downloadFile && (
              <a
                href={activeScenario.downloadUrl(roomId)}
                download={activeScenario.downloadFile(roomId)}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4 text-blue-500" />
                <span>{activeScenario.downloadLabel}</span>
              </a>
            )}

            <button
              type="button"
              onClick={onOpenAgentTab}
              className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl transition-colors"
            >
              <Terminal className="w-4 h-4" />
              <span>راهنمای کامل عامل‌ها</span>
            </button>
          </div>
        </div>

        {/* Capabilities Matrix */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            قابلیت‌های فعال در همه حالت‌ها
          </h3>
          <ul className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <li className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span>شناسه ثابت ۹ رقمی و رمز دائمی</span>
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            </li>
            <li className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span>اشتراک زنده صفحه نمایش</span>
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            </li>
            <li className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span>کنترل لمسی / موس و کیبورد</span>
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            </li>
            <li className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onOpenFilesTab}
                className="text-right hover:text-blue-500 transition-colors"
              >
                درایوها، پوشه‌ها و کپی/پیست
              </button>
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            </li>
            <li className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onOpenAudioTab}
                className="text-right hover:text-blue-500 transition-colors"
              >
                صدای سیستم و میکروفون زنده
              </button>
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>نصب به‌عنوان اپلیکیشن (PWA)</span>
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
