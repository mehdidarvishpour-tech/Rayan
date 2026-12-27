import {
  Headphones,
  Mic,
  MicOff,
  MonitorSpeaker,
  Play,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SessionPermissions, SessionRole, SystemActionId } from '../types';

interface AudioControlViewProps {
  role: SessionRole;
  permissions: SessionPermissions;
  isAudioSharing: boolean;
  audioShareSource: 'system' | 'mic' | null;
  remoteAudioActive: boolean;
  localAudioStream: MediaStream | null;
  remoteAudioStream: MediaStream | null;
  onStartAudioShare: (source: 'system' | 'mic', deviceId?: string) => void;
  onStopAudioShare: () => void;
  onSystemAction: (action: SystemActionId) => void;
  onGoToSession: () => void;
}

export function AudioControlView({
  role,
  permissions,
  isAudioSharing,
  audioShareSource,
  remoteAudioActive,
  localAudioStream,
  remoteAudioStream,
  onStartAudioShare,
  onStopAudioShare,
  onSystemAction,
  onGoToSession,
}: AudioControlViewProps) {
  const [outputVolume, setOutputVolume] = useState(0.8);
  const [outputMuted, setOutputMuted] = useState(false);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [levelPercent, setLevelPercent] = useState(0);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeStream = isAudioSharing ? localAudioStream : remoteAudioStream;

  // Enumerate real microphone devices
  useEffect(() => {
    const loadDevices = async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        const inputs = list.filter((d) => d.kind === 'audioinput');
        setAudioDevices(inputs);
        if (inputs[0]?.deviceId && !selectedMicId) {
          setSelectedMicId(inputs[0].deviceId);
        }
      } catch {
        // ignore
      }
    };
    void loadDevices();
  }, [selectedMicId]);

  // Attach remote WebRTC audio stream to <audio> element
  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    if (el.srcObject !== remoteAudioStream) {
      el.srcObject = remoteAudioStream;
    }
    el.volume = outputMuted ? 0 : outputVolume;
    el.muted = outputMuted;
    if (remoteAudioStream) {
      void el.play().catch(() => {
        // Autoplay policy may wait for click
      });
    }
  }, [remoteAudioStream, outputVolume, outputMuted]);

  // Real Web Audio API live waveform / frequency bar visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawIdle = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const bars = 40;
      const gap = w / bars;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
      for (let i = 0; i < bars; i += 1) {
        const barH = 4;
        ctx.fillRect(i * gap + gap * 0.25, h / 2 - barH / 2, gap * 0.5, barH);
      }
    };

    if (!activeStream || activeStream.getAudioTracks().length === 0) {
      setLevelPercent(0);
      drawIdle();
      return;
    }

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    try {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(activeStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);

      const buffer = new Uint8Array(analyser.frequencyBinCount);

      const render = () => {
        analyser.getByteFrequencyData(buffer);
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const bars = 40;
        const step = Math.max(1, Math.floor(buffer.length / bars));
        const gap = w / bars;
        let sum = 0;

        for (let i = 0; i < bars; i += 1) {
          const val = buffer[i * step] ?? 0;
          sum += val;
          const barH = Math.max(4, (val / 255) * (h - 14));
          const grad = ctx.createLinearGradient(0, h / 2 - barH / 2, 0, h / 2 + barH / 2);
          grad.addColorStop(0, '#60A5FA');
          grad.addColorStop(1, '#2563EB');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(i * gap + gap * 0.22, h / 2 - barH / 2, gap * 0.56, barH, 3);
          ctx.fill();
        }
        setLevelPercent(Math.round((sum / (bars * 255)) * 100));
        rafId = window.requestAnimationFrame(render);
      };
      render();
    } catch {
      drawIdle();
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [activeStream]);

  const audioBlocked = role === 'controller' && !permissions.allowAudio;

  return (
    <div className="space-y-6">
      {/* Hidden audio output element for remote WebRTC audio */}
      <audio ref={audioElRef} autoPlay playsInline className="hidden" />

      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          دسترسی به صدا، سیستم صوتی و میکروفون
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          پخش زنده صدای سیستم یا میکروفون از طریق WebRTC، نمایشگر لحظه‌ای سطح صدا و
          کنترل ولوم سیستم مقصد
        </p>
      </div>

      {role === 'none' && (
        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            برای انتقال صدا بین دو دستگاه، ابتدا یک نشست زنده ایجاد یا به آن متصل
            شوید. همچنان می‌توانید تست میکروفون محلی را همین‌جا انجام دهید.
          </p>
          <button
            type="button"
            onClick={onGoToSession}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl whitespace-nowrap shrink-0"
          >
            رفتن به نشست زنده
          </button>
        </div>
      )}

      {audioBlocked && (
        <div className="px-4 py-3 text-sm bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200 rounded-xl">
          دسترسی به صدا و میکروفون توسط سیستم میزبان محدود شده است.
        </div>
      )}

      {/* Live Audio Spectrum Visualizer Stage */}
      <div className="bg-gradient-to-br from-slate-950 via-[#0A1224] to-slate-950 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                activeStream
                  ? 'bg-blue-500/20 text-blue-400'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">
                {isAudioSharing
                  ? audioShareSource === 'system'
                    ? 'در حال ارسال صدای سیستم'
                    : 'در حال ارسال صدای میکروفون'
                  : remoteAudioStream
                    ? 'در حال دریافت صدای زنده سیستم مقابل'
                    : 'کانال صوتی آماده است'}
              </div>
              <div className="text-xs text-slate-400">
                {activeStream
                  ? `شدت سیگنال واقعی: ${levelPercent}%`
                  : remoteAudioActive
                    ? 'سیستم مقابل ارسال صدا را فعال کرده است'
                    : 'هیچ جریان صوتی فعالی وجود ندارد'}
              </div>
            </div>
          </div>

          {isAudioSharing && (
            <button
              type="button"
              onClick={onStopAudioShare}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl"
            >
              <MicOff className="w-3.5 h-3.5" />
              توقف ارسال صدا
            </button>
          )}
        </div>

        <canvas
          ref={canvasRef}
          width={920}
          height={120}
          className="w-full h-[110px] rounded-xl bg-slate-950/70 border border-slate-800/80"
        />
      </div>

      {/* Audio Broadcast + Playback Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Broadcast / Capture Card */}
        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ارسال صدا از این دستگاه
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              انتخاب بین صدای دسکتاپ/مرورگر یا ورودی میکروفون
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="mic-device-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              میکروفون ورودی
            </label>
            <select
              id="mic-device-select"
              value={selectedMicId}
              onChange={(e) => setSelectedMicId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              {audioDevices.length === 0 ? (
                <option value="">میکروفون پیش‌فرض سیستم</option>
              ) : (
                audioDevices.map((dev, idx) => (
                  <option key={dev.deviceId || idx} value={dev.deviceId}>
                    {dev.label || `میکروفون ${idx + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={audioBlocked}
              onClick={() => onStartAudioShare('mic', selectedMicId || undefined)}
              className="flex items-center justify-center gap-2 py-3 px-4 text-xs sm:text-sm font-semibold text-white bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-45 rounded-xl transition-all"
            >
              <Mic className="w-4 h-4" />
              {isAudioSharing && audioShareSource === 'mic'
                ? 'میکروفون فعال است'
                : 'ارسال میکروفون'}
            </button>

            <button
              type="button"
              disabled={audioBlocked}
              onClick={() => onStartAudioShare('system')}
              className="flex items-center justify-center gap-2 py-3 px-4 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-xl transition-colors"
            >
              <MonitorSpeaker className="w-4 h-4" />
              {isAudioSharing && audioShareSource === 'system'
                ? 'صدای سیستم فعال'
                : 'ارسال صدای سیستم'}
            </button>
          </div>
        </div>

        {/* Listening Volume + Remote OS Sound Controls */}
        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              خروجی پخش و کنترل صدای مقصد
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              تنظیم حجم صدای دریافتی و ارسال فرمان‌های صوتی به سیستم‌عامل مقصد
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">
                بلندی صدای دریافتی در این دستگاه
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {outputMuted ? 'بی‌صدا' : `${Math.round(outputVolume * 100)}%`}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setOutputMuted((v) => !v)}
                className="p-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl"
                aria-label="قطع یا وصل صدای خروجی"
              >
                {outputMuted || outputVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-blue-500" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={outputMuted ? 0 : outputVolume}
                onChange={(e) => {
                  setOutputMuted(false);
                  setOutputVolume(Number(e.target.value));
                }}
                className="flex-1 accent-blue-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              فرمان‌های صدای سیستم‌عامل مقصد
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('mute_toggle')}
                className="flex flex-col items-center gap-1.5 py-3 px-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-xl"
              >
                <VolumeX className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                بی‌صدا
              </button>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('volume_down')}
                className="flex flex-col items-center gap-1.5 py-3 px-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-xl"
              >
                <Volume1 className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                کاهش صدا
              </button>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('volume_up')}
                className="flex flex-col items-center gap-1.5 py-3 px-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-xl"
              >
                <Volume2 className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                افزایش صدا
              </button>
              <button
                type="button"
                disabled={role !== 'controller' || !permissions.allowSystemActions}
                onClick={() => onSystemAction('play_pause')}
                className="flex flex-col items-center gap-1.5 py-3 px-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 rounded-xl"
              >
                <Play className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                پخش/توقف
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
