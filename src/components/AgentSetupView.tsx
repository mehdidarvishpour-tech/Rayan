import {
  Check,
  Copy,
  Download,
  Monitor,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import type { HostIdentity, RoomCredentials } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AgentSetupViewProps {
  credentials: RoomCredentials | null;
  hostIdentity: HostIdentity | null;
}

type AgentTab = 'windows' | 'android' | 'unix';

export function AgentSetupView({
  credentials,
  hostIdentity,
}: AgentSetupViewProps) {
  const [activeTab, setActiveTab] = useState<AgentTab>('windows');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const roomId = credentials?.roomId || hostIdentity?.deviceId || '482910374';
  const pinHint = credentials?.pin || 'YOUR_FIXED_PASSWORD';

  const winInstallCmd = 'pip install websockets pyautogui mss pillow psutil';
  const winRunCmd = `python rayan_agent_${roomId}.py --room ${roomId} --pin ${pinHint}`;
  const winBatUrl = `/api/windows-launcher?roomId=${encodeURIComponent(roomId)}`;
  const agentPyUrl = `/api/agent-script?roomId=${encodeURIComponent(roomId)}`;

  const androidInstallCmd = 'pip install websockets pillow';
  const androidRunCmd = `python rayan_android_adb_${roomId}.py --room ${roomId} --pin ${pinHint}`;
  const androidPyUrl = `/api/android-script?roomId=${encodeURIComponent(roomId)}`;

  const copyCmd = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800/90 bg-slate-950 min-h-[188px] flex items-end shadow-lg">
        <img
          src="/src/assets/images/graphic_desktop_agent_1798296373161.jpg"
          alt="عامل دسکتاپ و اندروید"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-slate-950/95 via-slate-950/75 to-slate-950/20" />
        <div className="relative z-10 p-6 sm:p-7 space-y-1.5 max-w-2xl">
          <h1 className="text-xl sm:text-2xl font-bold text-white">
            راه‌اندازی عامل ویندوز، اندروید، مک و لینوکس
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            برای کنترل واقعی سیستم‌عامل در حالت‌های{' '}
            <strong className="text-white">ویندوز ↔ ویندوز</strong>،{' '}
            <strong className="text-white">اندروید ↔ ویندوز</strong> و{' '}
            <strong className="text-white">اندروید ↔ اندروید</strong>، بسته
            مربوط به سیستم میزبان را انتخاب و اجرا کنید.
          </p>
        </div>
      </div>

      {/* Platform Switch Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveTab('windows')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
            activeTab === 'windows'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Monitor className="w-4 h-4" />
          <span>ویندوز (Windows)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('android')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
            activeTab === 'android'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>اندروید (Android)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('unix')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
            activeTab === 'unix'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Terminal className="w-4 h-4" />
          <span>مک / لینوکس</span>
        </button>
      </div>

      {/* WINDOWS TAB */}
      {activeTab === 'windows' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Monitor className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                راه‌انداز تک‌کلیک ویندوز:{' '}
                <span className="font-mono ltr-dir">rayan_windows_{roomId}.bat</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                نصب خودکار پیش‌نیازها، دانلود عامل و اتصال با رمز ثابت یا PIN
                روی ویندوز ۱۰ و ۱۱ (به همراه دسترسی به درایوهای C: و D:).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={winBatUrl}
                download={`rayan_windows_${roomId}.bat`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                دانلود .bat
              </a>
              <a
                href={agentPyUrl}
                download={`rayan_agent_${roomId}.py`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                دانلود .py
              </a>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              01. اجرای دستی در Command Prompt یا PowerShell
            </h2>
            <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3 ltr-dir">
              <code className="text-xs sm:text-sm font-mono overflow-x-auto whitespace-nowrap">
                {winInstallCmd}
              </code>
              <button
                type="button"
                onClick={() => copyCmd(winInstallCmd, 'win-install')}
                className="p-1.5 text-slate-400 hover:text-white shrink-0"
                aria-label="کپی دستور نصب"
              >
                {copiedId === 'win-install' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3 ltr-dir">
              <code className="text-xs sm:text-sm font-mono overflow-x-auto whitespace-nowrap">
                {winRunCmd}
              </code>
              <button
                type="button"
                onClick={() => copyCmd(winRunCmd, 'win-run')}
                className="p-1.5 text-slate-400 hover:text-white shrink-0"
                aria-label="کپی دستور اجرا"
              >
                {copiedId === 'win-run' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ANDROID TAB */}
      {activeTab === 'android' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Smartphone className="w-4 h-4 text-emerald-500" />
                پل کنترل واقعی اندروید (ADB / Termux)
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مناسب برای کنترل گوشی اندرویدی از{' '}
                <strong>ویندوز به اندروید</strong> یا{' '}
                <strong>اندروید به اندروید</strong> با لمس واقعی، کلیدهای
                Back/Home/Recents و دسترسی به پوشه‌های /sdcard.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <PWAInstallButton compact label="نصب اپلیکیشن اندروید" />
              <a
                href={androidPyUrl}
                download={`rayan_android_adb_${roomId}.py`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                دانلود پل ADB
              </a>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              01. فعال‌سازی USB / Wireless Debugging در اندروید
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              در تنظیمات گوشی وارد{' '}
              <strong>گزینه‌های توسعه‌دهنده (Developer Options)</strong> شوید و{' '}
              <strong>USB Debugging</strong> یا{' '}
              <strong>Wireless Debugging</strong> را روشن کنید. سپس اسکریپت پل
              اندروید را کنار ابزار <span className="font-mono ltr-dir">adb</span>{' '}
              اجرا نمایید (روی ویندوز یا در محیط Termux اندروید).
            </p>
            <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3 ltr-dir">
              <code className="text-xs sm:text-sm font-mono overflow-x-auto whitespace-nowrap">
                {androidInstallCmd}
              </code>
              <button
                type="button"
                onClick={() => copyCmd(androidInstallCmd, 'and-install')}
                className="p-1.5 text-slate-400 hover:text-white shrink-0"
                aria-label="کپی دستور نصب"
              >
                {copiedId === 'and-install' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3 ltr-dir">
              <code className="text-xs sm:text-sm font-mono overflow-x-auto whitespace-nowrap">
                {androidRunCmd}
              </code>
              <button
                type="button"
                onClick={() => copyCmd(androidRunCmd, 'and-run')}
                className="p-1.5 text-slate-400 hover:text-white shrink-0"
                aria-label="کپی دستور اجرا"
              >
                {copiedId === 'and-run' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MACOS / LINUX TAB */}
      {activeTab === 'unix' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Terminal className="w-4 h-4 text-indigo-500" />
                اسکریپت آماده اتصال:{' '}
                <span className="font-mono ltr-dir">rayan_agent_{roomId}.py</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                سازگار با macOS و توزیع‌های Linux (Python 3.9 به بالا).
              </p>
            </div>
            <a
              href={agentPyUrl}
              download={`rayan_agent_${roomId}.py`}
              className="flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              دانلود فایل عامل
            </a>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3 ltr-dir">
              <code className="text-xs sm:text-sm font-mono overflow-x-auto whitespace-nowrap">
                {winInstallCmd}
              </code>
              <button
                type="button"
                onClick={() => copyCmd(winInstallCmd, 'unix-install')}
                className="p-1.5 text-slate-400 hover:text-white shrink-0"
                aria-label="کپی دستور نصب"
              >
                {copiedId === 'unix-install' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3 ltr-dir">
              <code className="text-xs sm:text-sm font-mono overflow-x-auto whitespace-nowrap">
                python3 rayan_agent_{roomId}.py --room {roomId} --pin {pinHint}
              </code>
              <button
                type="button"
                onClick={() =>
                  copyCmd(
                    `python3 rayan_agent_${roomId}.py --room ${roomId} --pin ${pinHint}`,
                    'unix-run',
                  )
                }
                className="p-1.5 text-slate-400 hover:text-white shrink-0"
                aria-label="کپی دستور اجرا"
              >
                {copiedId === 'unix-run' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          نکات امنیتی و توقف اضطراری
        </h2>
        <ul className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 space-y-1.5 list-disc pr-5 leading-relaxed">
          <li>
            روی ویندوز، با بردن نشانگر موس به گوشه بالا-چپ صفحه، کنترل فوراً
            متوقف می‌شود (FailSafe).
          </li>
          <li>
            تمام مجوزهای تعریف‌شده در «امنیت و رمز ثابت» (دسترسی به فایل، صدا،
            کنترل موس یا فقط مشاهده) روی اندروید و ویندوز به‌صورت لحظه‌ای اعمال
            می‌شوند.
          </li>
          <li>
            در macOS سیستم ممکن است درخواست مجوز Accessibility و Screen
            Recording برای Terminal کند.
          </li>
        </ul>
      </div>
    </div>
  );
}
