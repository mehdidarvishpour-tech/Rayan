import { ArrowDown, ArrowUp, Lock, Mouse, Unlock } from 'lucide-react';
import { useRef, useState } from 'react';
import type { MouseButton, RemoteCursorState, SessionRole } from '../types';

interface MouseTrackpadViewProps {
  role: SessionRole;
  cursor: RemoteCursorState;
  onMoveRel: (dx: number, dy: number) => void;
  onMoveAbs: (x: number, y: number, force?: boolean) => void;
  onClick: (button: MouseButton) => void;
  onDoubleClick: () => void;
  onMouseDown: (button: MouseButton) => void;
  onMouseUp: (button: MouseButton) => void;
  onScroll: (dy: number) => void;
  onGoToSession: () => void;
}

export function MouseTrackpadView({
  role,
  cursor,
  onMoveRel,
  onMoveAbs,
  onClick,
  onDoubleClick,
  onMouseDown,
  onMouseUp,
  onScroll,
  onGoToSession,
}: MouseTrackpadViewProps) {
  const [sensitivity, setSensitivity] = useState(1.6);
  const [naturalScroll, setNaturalScroll] = useState(false);
  const [dragLocked, setDragLocked] = useState(false);

  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const scrollPointerRef = useRef<number | null>(null);
  const lastTapTsRef = useRef(0);

  const disabled = role !== 'controller';

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY, ts: Date.now() };
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !lastPointerRef.current) return;
    const dx = (e.clientX - lastPointerRef.current.x) * sensitivity;
    const dy = (e.clientY - lastPointerRef.current.y) * sensitivity;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
      onMoveRel(dx, dy);
    }
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (pointerDownPosRef.current) {
      const dist = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      const elapsed = Date.now() - pointerDownPosRef.current.ts;
      if (dist < 6 && elapsed < 260) {
        const now = Date.now();
        if (now - lastTapTsRef.current < 320) {
          onDoubleClick();
          lastTapTsRef.current = 0;
        } else {
          onClick('left');
          lastTapTsRef.current = now;
        }
      }
    }
    lastPointerRef.current = null;
    pointerDownPosRef.current = null;
  };

  const handleScrollPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrollPointerRef.current = e.clientY;
  };

  const handleScrollPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || scrollPointerRef.current === null) return;
    const delta = e.clientY - scrollPointerRef.current;
    if (Math.abs(delta) >= 12) {
      const rawDir = delta > 0 ? -2 : 2;
      onScroll(naturalScroll ? -rawDir : rawDir);
      scrollPointerRef.current = e.clientY;
    }
  };

  const handleScrollPointerUp = () => {
    scrollPointerRef.current = null;
  };

  const toggleDragLock = () => {
    if (disabled) return;
    if (dragLocked) {
      setDragLocked(false);
      onMouseUp('left');
    } else {
      setDragLocked(true);
      onMouseDown('left');
    }
  };

  const handleMiniMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    onMoveAbs(x, y, true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            موس و ترک‌پد دقیق
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            سطح لمسی با پشتیبانی از کلیک با ضربه، دوبار کلیک، قفل درگ و نوار اسکرول
            عمودی
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums ltr-dir text-slate-500 dark:text-slate-400">
          X {Math.round(cursor.x * 100)}% · Y {Math.round(cursor.y * 100)}%
        </div>
      </div>

      {disabled && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            برای فعال‌شدن ترک‌پد، ابتدا به عنوان <strong className="text-slate-900 dark:text-slate-100">کنترل‌گر</strong> به یک نشست متصل شوید.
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Trackpad + Scroll Strip */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex gap-3">
            {/* Touch / Mouse Smoked-Glass Graphic Trackpad */}
            <div
              onPointerDown={handlePadPointerDown}
              onPointerMove={handlePadPointerMove}
              onPointerUp={handlePadPointerUp}
              onPointerCancel={handlePadPointerUp}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!disabled) onClick('right');
              }}
              style={{ touchAction: 'none' }}
              className={`flex-1 h-[320px] sm:h-[390px] bg-gradient-to-br from-slate-900 via-[#0B1221] to-slate-950 border border-slate-700/80 rounded-2xl relative overflow-hidden flex flex-col items-center justify-center select-none shadow-2xl shadow-slate-950/30 transition-colors ${
                disabled
                  ? 'opacity-65 cursor-not-allowed'
                  : 'cursor-grab active:cursor-grabbing hover:border-blue-500/70'
              }`}
            >
              {/* Subtle geometric concentric precision rings */}
              <div
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.25) 1px, transparent 1px)',
                  backgroundSize: '48px 48px',
                }}
              />
              <div className="pointer-events-none absolute w-56 h-56 rounded-full border border-blue-400/15" />
              <div className="pointer-events-none absolute w-80 h-80 rounded-full border border-blue-400/10" />

              {/* Live Ambient Cursor Halo */}
              <div
                style={{
                  left: `${cursor.x * 100}%`,
                  top: `${cursor.y * 100}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="pointer-events-none absolute w-24 h-24 rounded-full bg-blue-500/20 blur-xl transition-all duration-75"
              />

              <div className="relative z-10 flex flex-col items-center text-center pointer-events-none px-4">
                <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-blue-400 mb-3">
                  <Mouse className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-slate-200">
                  سطح کنترل دقیق ترک‌پد
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  ضربه: کلیک چپ · دو ضربه: باز کردن · کلیک راست: منو
                </p>
              </div>

              {dragLocked && (
                <div className="absolute top-3.5 right-4 flex items-center gap-1.5 text-xs font-semibold text-blue-400">
                  <Lock className="w-3.5 h-3.5" />
                  قفل درگ فعال است
                </div>
              )}
            </div>

            {/* Dedicated Scroll Strip */}
            <div
              onPointerDown={handleScrollPointerDown}
              onPointerMove={handleScrollPointerMove}
              onPointerUp={handleScrollPointerUp}
              onPointerCancel={handleScrollPointerUp}
              style={{ touchAction: 'none' }}
              className={`w-14 sm:w-16 h-[320px] sm:h-[380px] bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col items-center justify-between py-4 select-none ${
                disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-ns-resize'
              }`}
              title="نوار اسکرول عمودی"
            >
              <button
                type="button"
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onScroll(3);
                }}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                aria-label="اسکرول به بالا"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-400 dark:text-slate-500 [writing-mode:vertical-rl]">
                اسکرول
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onScroll(-3);
                }}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                aria-label="اسکرول به پایین"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Physical Mouse Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onClick('left')}
              className="py-3 px-4 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              کلیک چپ
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={onDoubleClick}
              className="py-3 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              دوبار کلیک
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onClick('middle')}
              className="py-3 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              کلیک وسط
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onClick('right')}
              className="py-3 px-4 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              کلیک راست
            </button>
          </div>
        </div>

        {/* Settings & Absolute Mini Map */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              تنظیمات نشانگر
            </h2>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="mouse-sensitivity"
                  className="text-slate-600 dark:text-slate-400"
                >
                  حساسیت سرعت
                </label>
                <span className="font-mono tabular-nums ltr-dir text-slate-900 dark:text-slate-100">
                  {sensitivity.toFixed(1)}×
                </span>
              </div>
              <input
                id="mouse-sensitivity"
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={sensitivity}
                onChange={(e) => setSensitivity(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                اسکرول معکوس (Natural)
              </span>
              <button
                type="button"
                onClick={() => setNaturalScroll((v) => !v)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  naturalScroll
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {naturalScroll ? 'فعال' : 'غیرفعال'}
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={disabled}
                onClick={toggleDragLock}
                className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-50 ${
                  dragLocked
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {dragLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    آزاد کردن قفل درگ
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    قفل دکمه چپ (کشیدن فایل/پنجره)
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick Absolute Jump Map */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                نقشه سریع صفحه
              </h2>
              <span className="text-xs text-slate-400">پرش مستقیم</span>
            </div>
            <div
              onClick={handleMiniMapClick}
              className={`relative w-full aspect-[16/9] bg-slate-950 rounded-lg border border-slate-800 overflow-hidden ${
                disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-crosshair'
              }`}
            >
              <span
                style={{
                  left: `${cursor.x * 100}%`,
                  top: `${cursor.y * 100}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute w-3 h-3 rounded-full bg-blue-500 ring-2 ring-white/80 pointer-events-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
