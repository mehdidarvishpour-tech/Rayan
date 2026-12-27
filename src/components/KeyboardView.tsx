import { ClipboardCopy, CornerDownLeft, Delete, Send, Space } from 'lucide-react';
import { useState } from 'react';
import type { SessionRole } from '../types';

interface KeyboardViewProps {
  role: SessionRole;
  lastKeyCombo: string | null;
  onKeyPress: (key: string, modifiers?: string[]) => void;
  onKeyType: (text: string) => void;
  onPushClipboard: (text: string) => void;
  onGoToSession: () => void;
}

const MODIFIERS = [
  { id: 'Control', label: 'Ctrl' },
  { id: 'Alt', label: 'Alt' },
  { id: 'Shift', label: 'Shift' },
  { id: 'Meta', label: 'Win / Cmd' },
] as const;

const FUNCTION_KEYS = [
  'Escape',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
  'Delete',
];

const KEY_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
];

const SHORTCUT_GROUPS = [
  {
    title: 'ویرایش و اسناد',
    items: [
      { label: 'کپی', combo: 'Ctrl+C', key: 'c', mods: ['Control'] },
      { label: 'جای‌گذاری', combo: 'Ctrl+V', key: 'v', mods: ['Control'] },
      { label: 'برش', combo: 'Ctrl+X', key: 'x', mods: ['Control'] },
      { label: 'برگشت', combo: 'Ctrl+Z', key: 'z', mods: ['Control'] },
      { label: 'انتخاب همه', combo: 'Ctrl+A', key: 'a', mods: ['Control'] },
      { label: 'ذخیره', combo: 'Ctrl+S', key: 's', mods: ['Control'] },
    ],
  },
  {
    title: 'پنجره‌ها و سیستم',
    items: [
      { label: 'تعویض پنجره', combo: 'Alt+Tab', key: 'Tab', mods: ['Alt'] },
      { label: 'بستن پنجره', combo: 'Alt+F4', key: 'F4', mods: ['Alt'] },
      { label: 'دسکتاپ', combo: 'Win+D', key: 'd', mods: ['Meta'] },
      { label: 'مرورگر فایل', combo: 'Win+E', key: 'e', mods: ['Meta'] },
      { label: 'قفل صفحه', combo: 'Win+L', key: 'l', mods: ['Meta'] },
      {
        label: 'مدیریت وظایف',
        combo: 'Ctrl+Shift+Esc',
        key: 'Escape',
        mods: ['Control', 'Shift'],
      },
    ],
  },
];

export function KeyboardView({
  role,
  lastKeyCombo,
  onKeyPress,
  onKeyType,
  onPushClipboard,
  onGoToSession,
}: KeyboardViewProps) {
  const [textDraft, setTextDraft] = useState('');
  const [activeMods, setActiveMods] = useState<string[]>([]);
  const [appendEnter, setAppendEnter] = useState(false);

  const disabled = role !== 'controller';

  const toggleModifier = (modId: string) => {
    setActiveMods((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId],
    );
  };

  const triggerVirtualKey = (key: string) => {
    if (disabled) return;
    onKeyPress(key, activeMods);
    if (activeMods.length > 0) {
      setActiveMods([]);
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !textDraft) return;
    onKeyType(textDraft);
    if (appendEnter) {
      onKeyPress('Enter');
    }
    setTextDraft('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            کیبورد و میانبرهای سیستم
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            ارسال متن مستقیم، کلیدهای ترکیبی قفل‌شونده و میانبرهای پرکاربرد سیستم‌عامل
          </p>
        </div>
        {lastKeyCombo && (
          <div className="text-xs font-mono ltr-dir text-slate-500 dark:text-slate-400">
            آخرین کلید: <span className="text-slate-900 dark:text-slate-100 font-semibold">{lastKeyCombo}</span>
          </div>
        )}
      </div>

      {disabled && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            برای ارسال کلید و متن، ابتدا به عنوان <strong className="text-slate-900 dark:text-slate-100">کنترل‌گر</strong> به یک نشست متصل شوید.
          </p>
          <button
            type="button"
            onClick={onGoToSession}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            رفتن به نشست زنده
          </button>
        </div>
      )}

      {/* Direct Text Composer */}
      <form
        onSubmit={handleSendText}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="remote-text-input"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            تایپ و ارسال متن به سیستم مقصد
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={appendEnter}
              onChange={(e) => setAppendEnter(e.target.checked)}
              className="accent-blue-600"
            />
            ارسال Enter پس از متن
          </label>
        </div>

        <textarea
          id="remote-text-input"
          rows={3}
          maxLength={1000}
          placeholder="متن دلخواه (فارسی یا انگلیسی) را بنویسید..."
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          disabled={disabled}
          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-600 disabled:opacity-50 resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            برای متون فارسی روی دسکتاپ‌های واقعی، ارسال به کلیپ‌بورد و Ctrl+V سریع‌ترین
            روش است.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || !textDraft}
              onClick={() => onPushClipboard(textDraft)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              ارسال به کلیپ‌بورد
            </button>
            <button
              type="submit"
              disabled={disabled || !textDraft}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              تایپ مستقیم
            </button>
          </div>
        </div>
      </form>

      {/* Shortcut Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SHORTCUT_GROUPS.map((group) => (
          <div
            key={group.title}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {group.title}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {group.items.map((item) => (
                <button
                  key={item.combo}
                  type="button"
                  disabled={disabled}
                  onClick={() => onKeyPress(item.key, item.mods)}
                  className="p-2.5 text-right bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 disabled:opacity-45 rounded-lg transition-colors space-y-0.5"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.label}
                  </div>
                  <div className="text-xs font-mono ltr-dir text-slate-500 dark:text-slate-400">
                    {item.combo}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Virtual Keyboard */}
      <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4 overflow-x-auto shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            صفحه‌کلید مجازی
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              کلیدهای ترکیبی قفل‌شونده:
            </span>
            {MODIFIERS.map((mod) => {
              const active = activeMods.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleModifier(mod.id)}
                  className={`keycap-surface px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border disabled:opacity-45 whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-b from-blue-500 to-blue-600 text-white border-blue-500'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {mod.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-w-[680px] space-y-2 ltr-dir bg-slate-100/70 dark:bg-[#070C17] border border-slate-200/70 dark:border-slate-800/90 rounded-xl p-3">
          {/* Function Row */}
          <div className="grid grid-cols-14 gap-1.5">
            {FUNCTION_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => triggerVirtualKey(key)}
                className="keycap-surface py-2 text-xs font-mono font-medium bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 disabled:opacity-45 rounded-lg"
              >
                {key === 'Escape' ? 'Esc' : key === 'Delete' ? 'Del' : key}
              </button>
            ))}
          </div>

          {/* Main Rows */}
          {KEY_ROWS.map((row, rowIdx) => (
            <div key={rowIdx} className="flex gap-1.5 justify-center">
              {rowIdx === 1 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => triggerVirtualKey('Tab')}
                  className="keycap-surface px-4 py-2.5 text-xs font-mono font-medium bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300/70 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-45 rounded-lg"
                >
                  Tab
                </button>
              )}
              {row.map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => triggerVirtualKey(key)}
                  className="keycap-surface flex-1 min-w-[40px] py-2.5 text-sm font-mono font-medium uppercase bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white disabled:opacity-45 rounded-lg"
                >
                  {key}
                </button>
              ))}
              {rowIdx === 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => triggerVirtualKey('Backspace')}
                  aria-label="Backspace"
                  className="keycap-surface px-4 py-2.5 flex items-center justify-center bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300/70 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-45 rounded-lg"
                >
                  <Delete className="w-4 h-4" />
                </button>
              )}
              {rowIdx === 2 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => triggerVirtualKey('Enter')}
                  className="keycap-surface px-5 py-2.5 flex items-center gap-1.5 text-xs font-mono font-semibold bg-gradient-to-b from-blue-500 to-blue-600 text-white border border-blue-500 hover:from-blue-400 hover:to-blue-500 disabled:opacity-45 rounded-lg"
                >
                  <CornerDownLeft className="w-3.5 h-3.5" />
                  Enter
                </button>
              )}
            </div>
          ))}

          {/* Bottom Space + Arrows Row */}
          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              disabled={disabled}
              onClick={() => triggerVirtualKey('Home')}
              className="px-3 py-2.5 text-xs font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-45 rounded-md"
            >
              Home
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => triggerVirtualKey('Space')}
              className="flex-1 py-2.5 flex items-center justify-center gap-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-45 rounded-md"
            >
              <Space className="w-4 h-4" />
              Space
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => triggerVirtualKey('End')}
              className="px-3 py-2.5 text-xs font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-45 rounded-md"
            >
              End
            </button>
            <div className="flex gap-1.5 pl-2">
              {[
                { key: 'ArrowLeft', label: '←' },
                { key: 'ArrowUp', label: '↑' },
                { key: 'ArrowDown', label: '↓' },
                { key: 'ArrowRight', label: '→' },
              ].map((arrow) => (
                <button
                  key={arrow.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => triggerVirtualKey(arrow.key)}
                  className="w-10 py-2.5 text-sm font-mono bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-45 rounded-md"
                >
                  {arrow.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
