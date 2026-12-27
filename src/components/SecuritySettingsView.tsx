import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatRoomId } from '../hooks/useRemoteSession';
import type { HostIdentity, SessionPermissions } from '../types';

interface SecuritySettingsViewProps {
  hostIdentity: HostIdentity | null;
  identityLoading: boolean;
  onSetFixedPassword: (
    password: string,
    options?: { alias?: string; unattendedEnabled?: boolean },
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemoveFixedPassword: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateSettings: (patch: {
    alias?: string;
    unattendedEnabled?: boolean;
    allowTempPin?: boolean;
    permissions?: SessionPermissions;
  }) => Promise<{ ok: boolean; error?: string }>;
}

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  if (!password) return { score: 0, label: 'وارد نشده', color: 'bg-slate-200 dark:bg-slate-800' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { score: 25, label: 'ضعیف', color: 'bg-rose-500' };
  if (score === 2) return { score: 50, label: 'متوسط', color: 'bg-amber-500' };
  if (score === 3) return { score: 75, label: 'قوی', color: 'bg-blue-600' };
  return { score: 100, label: 'بسیار قوی', color: 'bg-emerald-600' };
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const arr = new Uint32Array(12);
  window.crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < arr.length; i += 1) {
    out += chars[arr[i] % chars.length];
  }
  return out;
}

const PERMISSION_LABELS: Array<{
  key: keyof SessionPermissions;
  title: string;
  desc: string;
}> = [
  {
    key: 'allowScreenView',
    title: 'مشاهده تصویر صفحه نمایش',
    desc: 'اجازه دریافت تصویر زنده WebRTC یا پیش‌نمایش عامل دسکتاپ',
  },
  {
    key: 'allowMouseKeyboard',
    title: 'کنترل موس و کیبورد',
    desc: 'در حالت غیرفعال، نشست فقط به صورت مشاهده‌گر (View-Only) عمل می‌کند',
  },
  {
    key: 'allowClipboard',
    title: 'همگام‌سازی کلیپ‌بورد',
    desc: 'ارسال و دریافت متن بین کلیپ‌بورد سیستم میزبان و کنترل‌گر',
  },
  {
    key: 'allowSystemActions',
    title: 'اجرای فرمان‌های سیستمی و پاور',
    desc: 'دسترسی به قفل صفحه، مدیریت وظایف، صدا، خواب و خاموش کردن',
  },
  {
    key: 'allowChat',
    title: 'چت زنده درون نشست',
    desc: 'ارسال پیام متنی دوطرفه در طول پشتیبانی از راه دور',
  },
  {
    key: 'allowFiles',
    title: 'دسترسی به درایوها و فایل‌ها',
    desc: 'مرور درایوها، پوشه‌ها، کپی/برش/جای‌گذاری، آپلود و حذف فایل از راه دور',
  },
  {
    key: 'allowAudio',
    title: 'دسترسی به صدا و میکروفون',
    desc: 'ارسال و دریافت زنده صدای سیستم و میکروفون بین میزبان و کنترل‌گر',
  },
];

export function SecuritySettingsView({
  hostIdentity,
  identityLoading,
  onSetFixedPassword,
  onRemoveFixedPassword,
  onUpdateSettings,
}: SecuritySettingsViewProps) {
  const [alias, setAlias] = useState(hostIdentity?.alias || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (hostIdentity?.alias) {
      setAlias(hostIdentity.alias);
    }
  }, [hostIdentity?.alias]);

  const strength = getPasswordStrength(newPassword);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSaveFixedPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showNotice('err', 'رمز ثابت باید حداقل ۶ نویسه باشد.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotice('err', 'رمز عبور و تکرار آن یکسان نیستند.');
      return;
    }
    setSavingPass(true);
    const result = await onSetFixedPassword(newPassword, {
      alias: alias.trim() || hostIdentity?.alias,
      unattendedEnabled: true,
    });
    setSavingPass(false);
    if (result.ok) {
      setNewPassword('');
      setConfirmPassword('');
      showNotice('ok', 'رمز ثابت دسترسی بدون حضور با موفقیت ثبت شد.');
    } else {
      showNotice('err', result.error || 'خطا در ثبت رمز ثابت.');
    }
  };

  const handleRemovePassword = async () => {
    setSavingPass(true);
    const result = await onRemoveFixedPassword();
    setSavingPass(false);
    setConfirmRemove(false);
    if (result.ok) {
      showNotice('ok', 'رمز ثابت حذف شد. اکنون فقط رمز یک‌بارمصرف مجاز است.');
    } else {
      showNotice('err', result.error || 'خطا در حذف رمز ثابت.');
    }
  };

  const handleTogglePermission = async (key: keyof SessionPermissions) => {
    if (!hostIdentity) return;
    const nextPerms: SessionPermissions = {
      ...hostIdentity.permissions,
      [key]: !hostIdentity.permissions[key],
    };
    setSavingPolicy(true);
    const result = await onUpdateSettings({ permissions: nextPerms });
    setSavingPolicy(false);
    if (!result.ok) {
      showNotice('err', result.error || 'تغییر مجوز انجام نشد.');
    }
  };

  const handleToggleSetting = async (
    field: 'unattendedEnabled' | 'allowTempPin',
  ) => {
    if (!hostIdentity) return;
    setSavingPolicy(true);
    const result = await onUpdateSettings({
      [field]: !hostIdentity[field],
    });
    setSavingPolicy(false);
    if (!result.ok) {
      showNotice('err', result.error || 'تغییر سیاست امنیتی انجام نشد.');
    }
  };

  const handleSaveAlias = async () => {
    if (!hostIdentity || !alias.trim()) return;
    setSavingPolicy(true);
    const result = await onUpdateSettings({ alias: alias.trim() });
    setSavingPolicy(false);
    if (result.ok) {
      showNotice('ok', 'نام دائمی دستگاه به‌روزرسانی شد.');
    } else {
      showNotice('err', result.error || 'تغییر نام انجام نشد.');
    }
  };

  if (identityLoading && !hostIdentity) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500 dark:text-slate-400">
        در حال بارگذاری شناسه دائمی و تنظیمات امنیتی دستگاه...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800/90 bg-slate-950 min-h-[168px] flex items-end shadow-lg">
        <img
          src="/src/assets/images/graphic_security_vault_1798296371745.jpg"
          alt="امنیت و رمز ثابت"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-slate-950/95 via-slate-950/75 to-slate-950/25" />
        <div className="relative z-10 p-6 sm:p-7 space-y-1.5 max-w-2xl">
          <h1 className="text-xl sm:text-2xl font-bold text-white">
            امنیت و رمز ثابت دسترسی بدون حضور
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            تعریف رمز عبور ثابت برای اتصال همیشگی به این سیستم با شناسه دائمی ۹ رقمی
            و مدیریت دقیق مجوزهای دسترسی
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Permanent Device Identity Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            شناسه دائمی این دستگاه (برای اتصال همیشگی)
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums ltr-dir text-slate-900 dark:text-slate-100 tracking-wide">
              {hostIdentity ? formatRoomId(hostIdentity.deviceId) : '—'}
            </span>
            {hostIdentity && (
              <button
                type="button"
                onClick={() => handleCopy(hostIdentity.deviceId, 'deviceId')}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors"
                title="کپی شناسه دائمی"
              >
                {copiedId === 'deviceId' ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
            <span>
              وضعیت رمز ثابت:{' '}
              <strong
                className={
                  hostIdentity?.hasFixedPassword
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
                }
              >
                {hostIdentity?.hasFixedPassword ? 'فعال' : 'تعریف نشده'}
              </strong>
            </span>
            {hostIdentity?.fixedPasswordUpdatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  آخرین تغییر:{' '}
                  {new Date(hostIdentity.fixedPasswordUpdatedAt).toLocaleDateString(
                    'fa-IR',
                  )}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Device Alias Editor */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:min-w-[320px]">
          <input
            type="text"
            maxLength={48}
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder="نام نمایشی این سیستم"
            className="flex-1 px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          <button
            type="button"
            disabled={savingPolicy || !alias.trim()}
            onClick={() => void handleSaveAlias()}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            ذخیره نام
          </button>
        </div>
      </div>

      {/* Main 2-Column Grid: Fixed Password Form + Access Permissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Fixed Password Configuration */}
        <form
          onSubmit={handleSaveFixedPassword}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {hostIdentity?.hasFixedPassword
                    ? 'تغییر رمز ثابت'
                    : 'تعریف رمز ثابت جدید'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  رمز ثابت به‌صورت هش‌شده (`scrypt`) روی سرور ذخیره می‌شود و در
                  مرورگر نگهداری نمی‌شود.
                </p>
              </div>
              <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="fixed-password-input"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    رمز عبور ثابت (حداقل ۶ نویسه)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const generated = generateStrongPassword();
                      setNewPassword(generated);
                      setConfirmPassword(generated);
                      setShowPass(true);
                    }}
                    className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    تولید رمز قوی
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="fixed-password-input"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="یک رمز قوی و به یادماندنی وارد کنید"
                    className="w-full px-3.5 py-2.5 pl-10 text-sm font-mono ltr-dir bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="نمایش یا مخفی‌سازی رمز"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {newPassword && (
                  <div className="space-y-1 pt-1">
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${strength.color}`}
                        style={{ width: `${strength.score}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      قدرت رمز: <strong>{strength.label}</strong>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="fixed-password-confirm"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  تکرار رمز عبور ثابت
                </label>
                <input
                  id="fixed-password-confirm"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="رمز را دوباره وارد کنید"
                  className="w-full px-3.5 py-2.5 text-sm font-mono ltr-dir bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              {newPassword && showPass && (
                <button
                  type="button"
                  onClick={() => handleCopy(newPassword, 'newPass')}
                  className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  {copiedId === 'newPass' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'newPass' ? 'رمز کپی شد' : 'کپی رمز قبل از ذخیره'}
                </button>
              )}
            </div>

            {/* Auth Policy Switches */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  اجازه اتصال با رمز ثابت (Unattended)
                </span>
                <button
                  type="button"
                  disabled={savingPolicy || !hostIdentity?.hasFixedPassword}
                  onClick={() => void handleToggleSetting('unattendedEnabled')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors disabled:opacity-40 whitespace-nowrap ${
                    hostIdentity?.unattendedEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {hostIdentity?.unattendedEnabled ? 'فعال' : 'غیرفعال'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  اجازه اتصال با رمز یک‌بارمصرف (PIN)
                </span>
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={() => void handleToggleSetting('allowTempPin')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors disabled:opacity-40 whitespace-nowrap ${
                    hostIdentity?.allowTempPin
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {hostIdentity?.allowTempPin ? 'مجاز' : 'مسدود'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={savingPass || !newPassword}
              className="flex-1 py-2.5 px-5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {savingPass
                ? 'در حال ذخیره...'
                : hostIdentity?.hasFixedPassword
                  ? 'به‌روزرسانی رمز ثابت'
                  : 'ثبت رمز ثابت'}
            </button>

            {hostIdentity?.hasFixedPassword && !confirmRemove && (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className="flex items-center gap-1.5 py-2.5 px-4 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف رمز
              </button>
            )}
          </div>

          {confirmRemove && (
            <div className="p-3 rounded-lg bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>رمز ثابت این دستگاه حذف شود؟</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRemove(false)}
                  className="px-2.5 py-1 text-slate-300 hover:text-white"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={savingPass}
                  onClick={() => void handleRemovePassword()}
                  className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded"
                >
                  تایید حذف
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Granular Server-Enforced Permissions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                مجوزهای دسترسی کنترل‌گر
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تمام محدودیت‌ها به‌صورت لحظه‌ای روی سرور اعمال می‌شوند
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {PERMISSION_LABELS.map((item) => {
              const enabled = hostIdentity?.permissions[item.key] ?? true;
              return (
                <div
                  key={item.key}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingPolicy}
                    onClick={() => void handleTogglePermission(item.key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors shrink-0 whitespace-nowrap ${
                      enabled
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {enabled ? 'مجاز' : 'مسدود'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Security Audit History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            تاریخچه رویدادهای امنیتی و تلاش‌های ورود
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {hostIdentity?.audit.length ?? 0} رکورد
          </span>
        </div>

        {!hostIdentity || hostIdentity.audit.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            هنوز رویداد امنیتی ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 text-right font-medium">زمان</th>
                  <th className="py-2.5 px-3 text-right font-medium">وضعیت</th>
                  <th className="py-2.5 px-4 text-right font-medium">شرح رویداد</th>
                  <th className="py-2.5 px-4 text-right font-medium">روش / عامل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {hostIdentity.audit.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums ltr-dir text-right text-slate-400 whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString('fa-IR')}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                        entry.status === 'blocked'
                          ? 'text-rose-600 dark:text-rose-400'
                          : entry.status === 'warn'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {entry.status === 'blocked'
                        ? 'مسدود'
                        : entry.status === 'warn'
                          ? 'هشدار'
                          : 'موفق'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                      {entry.event}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {entry.method === 'fixed'
                        ? 'رمز ثابت'
                        : entry.method === 'temporary'
                          ? 'PIN موقت'
                          : entry.actor || '—'}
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
