import {
  BookOpen,
  HardDrive,
  Headphones,
  KeyRound,
  Keyboard,
  Menu,
  Monitor,
  Moon,
  MousePointer2,
  Power,
  Server,
  Smartphone,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AgentSetupView } from './components/AgentSetupView';
import { AudioControlView } from './components/AudioControlView';
import { CrossPlatformView } from './components/CrossPlatformView';
import { FileManagerView } from './components/FileManagerView';
import { KeyboardView } from './components/KeyboardView';
import { LiveSessionView } from './components/LiveSessionView';
import { MouseTrackpadView } from './components/MouseTrackpadView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SecuritySettingsView } from './components/SecuritySettingsView';
import { SystemManagerView } from './components/SystemManagerView';
import { TutorialView } from './components/TutorialView';
import { formatRoomId, useRemoteSession } from './hooks/useRemoteSession';
import type { NavSection } from './types';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Monitor;
}> = [
  { id: 'session', label: 'نشست زنده', icon: Monitor },
  { id: 'platforms', label: 'اندروید و ویندوز', icon: Smartphone },
  { id: 'files', label: 'فایل‌ها و درایوها', icon: HardDrive },
  { id: 'audio', label: 'صدا و میکروفون', icon: Headphones },
  { id: 'mouse', label: 'موس و ترک‌پد', icon: MousePointer2 },
  { id: 'keyboard', label: 'کیبورد و میانبرها', icon: Keyboard },
  { id: 'system', label: 'مدیریت سیستم', icon: Server },
  { id: 'security', label: 'امنیت و رمز ثابت', icon: KeyRound },
  { id: 'agent', label: 'عامل دسکتاپ', icon: Terminal },
  { id: 'tutorial', label: 'آموزش و راهنما', icon: BookOpen },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('session');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('rayan_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });
  const [initialRoomId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room') || '';
    return room.replace(/\D/g, '').slice(0, 9);
  });

  const session = useRemoteSession();

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('rayan_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    if (!session.lastSystemNotice) return;
    const timer = window.setTimeout(() => {
      session.setLastSystemNotice(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [session.lastSystemNotice, session.setLastSystemNotice]);

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activeNav)?.label ?? 'نشست زنده';

  const handleSelectNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const handleToggleControlPermission = () => {
    void session.updateDeviceSettings({
      permissions: {
        ...session.permissions,
        allowMouseKeyboard: !session.permissions.allowMouseKeyboard,
      },
    });
  };

  return (
    <div className="min-h-screen bg-slate-100/80 dark:bg-[#080D18] text-slate-900 dark:text-slate-100 flex canvas-grid-light dark:canvas-grid-dark">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Modern Studio Sidebar */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 w-[264px] bg-white/95 dark:bg-[#0C1322]/95 backdrop-blur-xl border-l border-slate-200/80 dark:border-slate-800/80 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-[64px] px-5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-lg shadow-blue-600/25 shrink-0">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2.5" y="3.5" width="19" height="13" rx="2.5" />
                <path d="M8.5 20.5h7" />
                <path d="M12 16.5v4" />
                <circle cx="12" cy="10" r="2" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              رایان کنترل
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg"
            aria-label="بستن منو"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-l from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Host Identity & Live Status Card */}
        <div className="p-4">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800/90 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">وضعیت اتصال</span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                {session.connectionState === 'connected' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                )}
                {session.connectionState === 'connected'
                  ? 'متصل'
                  : session.connectionState === 'connecting'
                    ? 'در حال اتصال'
                    : 'آماده'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">رمز ثابت</span>
              <span
                className={`font-semibold ${
                  session.hostIdentity?.hasFixedPassword &&
                  session.hostIdentity?.unattendedEnabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {session.hostIdentity?.hasFixedPassword
                  ? session.hostIdentity.unattendedEnabled
                    ? 'فعال'
                    : 'غیرفعال'
                  : 'تعریف نشده'}
              </span>
            </div>

            {(session.credentials?.roomId || session.hostIdentity?.deviceId) && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {session.connectionState === 'connected' ? 'شناسه فعال' : 'شناسه دستگاه'}
                </span>
                <span className="font-mono tabular-nums ltr-dir text-slate-900 dark:text-white font-semibold">
                  {formatRoomId(
                    session.connectionState === 'connected' && session.credentials
                      ? session.credentials.roomId
                      : session.hostIdentity?.deviceId || '',
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[64px] sticky top-0 z-20 bg-white/80 dark:bg-[#080D18]/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -mr-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline">
                رایان کنترل
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact label="نصب اپ" />
            <button
              type="button"
              onClick={() => setIsDark((v) => !v)}
              aria-label="تغییر پوسته روشن یا تاریک"
              className="p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 rounded-xl transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {session.connectionState === 'connected' ? (
              <button
                type="button"
                onClick={session.disconnect}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <Power className="w-3.5 h-3.5" />
                قطع نشست
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  handleSelectNav('session');
                  void session.startHosting();
                }}
                disabled={session.busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 rounded-xl shadow-md shadow-blue-600/20 transition-all whitespace-nowrap shrink-0"
              >
                شروع میزبانی
              </button>
            )}
          </div>
        </header>

        {session.lastSystemNotice && (
          <div className="mx-4 sm:mx-7 mt-4 px-4 py-3 bg-slate-900 border border-slate-700 text-slate-100 rounded-xl flex items-center justify-between gap-4 text-xs sm:text-sm shadow-lg">
            <span>
              فرمان سیستمی از کنترل‌گر دریافت شد:{' '}
              <strong>{session.lastSystemNotice.label}</strong>
            </span>
            <button
              type="button"
              onClick={() => session.setLastSystemNotice(null)}
              className="text-slate-400 hover:text-white shrink-0"
              aria-label="بستن پیام"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeNav === 'session' && (
            <LiveSessionView
              hostIdentity={session.hostIdentity}
              connectionState={session.connectionState}
              role={session.role}
              authMethod={session.authMethod}
              credentials={session.credentials}
              peers={session.peers}
              permissions={session.permissions}
              errorMessage={session.errorMessage}
              latencyMs={session.latencyMs}
              busy={session.busy}
              cursor={session.cursor}
              ripples={session.ripples}
              lastKeyCombo={session.lastKeyCombo}
              lastTypedText={session.lastTypedText}
              scrollIndicator={session.scrollIndicator}
              isScreenSharing={session.isScreenSharing}
              remoteScreenActive={session.remoteScreenActive}
              localStream={session.localStream}
              remoteStream={session.remoteStream}
              agentFrameUrl={session.agentFrameUrl}
              chatMessages={session.chatMessages}
              savedDevices={session.savedDevices}
              initialRoomId={initialRoomId}
              onStartHosting={() => void session.startHosting()}
              onJoinController={session.joinAsController}
              onRotatePin={() => void session.rotatePin()}
              onToggleControlPermission={handleToggleControlPermission}
              onKickPeer={session.kickPeer}
              onSendChat={session.sendChatMessage}
              onStartScreenShare={() => void session.startScreenShare()}
              onStopScreenShare={session.stopScreenShare}
              onMouseMove={session.sendMouseMove}
              onMouseClick={session.sendMouseClick}
              onMouseDoubleClick={session.sendMouseDoubleClick}
              onMouseScroll={session.sendMouseScroll}
              onKeyPress={session.sendKeyPress}
              onSystemAction={session.sendSystemAction}
              onRemoveSavedDevice={session.removeSavedDevice}
              onRenameSavedDevice={session.renameSavedDevice}
              onOpenMouseTab={() => handleSelectNav('mouse')}
              onOpenSecurityTab={() => handleSelectNav('security')}
              onOpenAgentTab={() => handleSelectNav('agent')}
            />
          )}

          {activeNav === 'platforms' && (
            <CrossPlatformView
              hostIdentity={session.hostIdentity}
              credentials={session.credentials}
              connectionState={session.connectionState}
              peers={session.peers}
              busy={session.busy}
              onStartHosting={() => void session.startHosting()}
              onOpenSessionTab={() => handleSelectNav('session')}
              onOpenAgentTab={() => handleSelectNav('agent')}
              onOpenFilesTab={() => handleSelectNav('files')}
              onOpenAudioTab={() => handleSelectNav('audio')}
            />
          )}

          {activeNav === 'files' && (
            <FileManagerView
              role={session.role}
              permissions={session.permissions}
              agentConnected={session.peers.some((p) => p.role === 'host' && p.isAgent)}
              agentDrives={session.agentDrives}
              agentCurrentPath={session.agentCurrentPath}
              agentFiles={session.agentFiles}
              agentFsNotice={session.agentFsNotice}
              lastClipboard={session.lastClipboard}
              onPushClipboard={session.pushClipboard}
              onRequestAgentDrives={session.requestAgentDrives}
              onRequestAgentList={session.requestAgentList}
              onRequestAgentPaste={session.requestAgentPaste}
              onRequestAgentMkdir={session.requestAgentMkdir}
              onRequestAgentRename={session.requestAgentRename}
              onRequestAgentDelete={session.requestAgentDelete}
            />
          )}

          {activeNav === 'audio' && (
            <AudioControlView
              role={session.role}
              permissions={session.permissions}
              isAudioSharing={session.isAudioSharing}
              audioShareSource={session.audioShareSource}
              remoteAudioActive={session.remoteAudioActive}
              localAudioStream={session.localAudioStream}
              remoteAudioStream={session.remoteAudioStream}
              onStartAudioShare={(source, deviceId) =>
                void session.startAudioShare(source, deviceId)
              }
              onStopAudioShare={session.stopAudioShare}
              onSystemAction={session.sendSystemAction}
              onGoToSession={() => handleSelectNav('session')}
            />
          )}

          {activeNav === 'mouse' && (
            <MouseTrackpadView
              role={session.role}
              cursor={session.cursor}
              onMoveRel={session.sendMouseMoveRel}
              onMoveAbs={session.sendMouseMove}
              onClick={session.sendMouseClick}
              onDoubleClick={() => session.sendMouseDoubleClick()}
              onMouseDown={session.sendMouseDown}
              onMouseUp={session.sendMouseUp}
              onScroll={session.sendMouseScroll}
              onGoToSession={() => handleSelectNav('session')}
            />
          )}

          {activeNav === 'keyboard' && (
            <KeyboardView
              role={session.role}
              lastKeyCombo={session.lastKeyCombo}
              onKeyPress={session.sendKeyPress}
              onKeyType={session.sendKeyType}
              onPushClipboard={session.pushClipboard}
              onGoToSession={() => handleSelectNav('session')}
            />
          )}

          {activeNav === 'system' && (
            <SystemManagerView
              role={session.role}
              agentTelemetry={session.agentTelemetry}
              lastClipboard={session.lastClipboard}
              events={session.events}
              onSystemAction={session.sendSystemAction}
              onPushClipboard={session.pushClipboard}
            />
          )}

          {activeNav === 'security' && (
            <SecuritySettingsView
              hostIdentity={session.hostIdentity}
              identityLoading={session.identityLoading}
              onSetFixedPassword={session.setFixedPassword}
              onRemoveFixedPassword={session.removeFixedPassword}
              onUpdateSettings={session.updateDeviceSettings}
            />
          )}

          {activeNav === 'agent' && (
            <AgentSetupView
              credentials={session.credentials}
              hostIdentity={session.hostIdentity}
            />
          )}

          {activeNav === 'tutorial' && (
            <TutorialView onNavigate={handleSelectNav} />
          )}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
