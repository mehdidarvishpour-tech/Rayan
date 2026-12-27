import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AgentTelemetry,
  AuthMethod,
  ChatMessage,
  ConnectionState,
  CursorRipple,
  DriveInfo,
  FileEntry,
  HostIdentity,
  HostSecurityAuditEntry,
  MouseButton,
  PeerPresence,
  RemoteCursorState,
  RoomCreateResponse,
  RoomCredentials,
  SavedDevice,
  SessionEventItem,
  SessionPermissions,
  SessionRole,
  SystemActionId,
} from '../types';
import { detectLocalPlatform } from '../utils/platform';

const SAVED_DEVICES_KEY = 'rayan_saved_devices_v1';
const HOST_IDENTITY_KEY = 'rayan_host_identity_v1';
const MAX_EVENTS = 80;
const MAX_CHAT = 100;

const DEFAULT_PERMISSIONS: SessionPermissions = {
  allowScreenView: true,
  allowMouseKeyboard: true,
  allowClipboard: true,
  allowSystemActions: true,
  allowChat: true,
  allowFiles: true,
  allowAudio: true,
};

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

const ACTION_LABELS: Record<SystemActionId, string> = {
  lock: 'قفل صفحه',
  sleep: 'حالت خواب',
  restart: 'راه‌اندازی مجدد',
  shutdown: 'خاموش کردن سیستم',
  task_manager: 'باز کردن مدیریت وظایف',
  mute_toggle: 'قطع/وصل صدا',
  volume_up: 'افزایش صدا',
  volume_down: 'کاهش صدا',
  play_pause: 'پخش/توقف رسانه',
  screenshot: 'درخواست اسکرین‌شات',
  android_back: 'دکمه بازگشت اندروید',
  android_home: 'دکمه خانه اندروید',
  android_recents: 'برنامه‌های اخیر اندروید',
  android_power: 'روشن/قفل صفحه اندروید',
  android_notifications: 'باز کردن اعلان‌های اندروید',
};

function loadSavedDevices(): SavedDevice[] {
  try {
    const raw = window.localStorage.getItem(SAVED_DEVICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedDevice =>
          item &&
          typeof item.roomId === 'string' &&
          /^\d{6,9}$/.test(item.roomId) &&
          typeof item.alias === 'string',
      )
      .slice(0, 16);
  } catch {
    return [];
  }
}

function loadStoredHostCreds(): { deviceId: string; hostToken: string } | null {
  try {
    const raw = window.localStorage.getItem(HOST_IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { deviceId?: string; hostToken?: string };
    if (
      parsed &&
      typeof parsed.deviceId === 'string' &&
      /^\d{6,9}$/.test(parsed.deviceId) &&
      typeof parsed.hostToken === 'string' &&
      parsed.hostToken.length >= 16
    ) {
      return { deviceId: parsed.deviceId, hostToken: parsed.hostToken };
    }
    return null;
  } catch {
    return null;
  }
}

function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function formatRoomId(roomId: string): string {
  const digits = roomId.replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export function useRemoteSession() {
  const [hostIdentity, setHostIdentity] = useState<HostIdentity | null>(null);
  const [identityLoading, setIdentityLoading] = useState(true);

  const [connectionState, setConnectionState] =
    useState<ConnectionState>('disconnected');
  const [role, setRole] = useState<SessionRole>('none');
  const [authMethod, setAuthMethod] = useState<AuthMethod | null>(null);
  const [credentials, setCredentials] = useState<RoomCredentials | null>(null);
  const [myPeerId, setMyPeerId] = useState<string | null>(null);
  const [peers, setPeers] = useState<PeerPresence[]>([]);
  const [permissions, setPermissions] = useState<SessionPermissions>({
    ...DEFAULT_PERMISSIONS,
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [cursor, setCursor] = useState<RemoteCursorState>({
    x: 0.5,
    y: 0.5,
    downButton: null,
    lastAction: 'آماده',
    updatedAt: 0,
  });
  const [ripples, setRipples] = useState<CursorRipple[]>([]);
  const [lastKeyCombo, setLastKeyCombo] = useState<string | null>(null);
  const [lastTypedText, setLastTypedText] = useState<string>('');
  const [lastClipboard, setLastClipboard] = useState<{
    text: string;
    fromRole: string;
    ts: number;
  } | null>(null);
  const [lastSystemNotice, setLastSystemNotice] = useState<{
    action: SystemActionId;
    label: string;
    ts: number;
  } | null>(null);
  const [agentTelemetry, setAgentTelemetry] = useState<AgentTelemetry | null>(
    null,
  );
  const [agentFrameUrl, setAgentFrameUrl] = useState<string | null>(null);
  const [scrollIndicator, setScrollIndicator] = useState<{
    dy: number;
    ts: number;
  } | null>(null);

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenActive, setRemoteScreenActive] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const [isAudioSharing, setIsAudioSharing] = useState(false);
  const [audioShareSource, setAudioShareSource] = useState<'system' | 'mic' | null>(null);
  const [remoteAudioActive, setRemoteAudioActive] = useState(false);
  const [localAudioStream, setLocalAudioStream] = useState<MediaStream | null>(null);
  const [remoteAudioStream, setRemoteAudioStream] = useState<MediaStream | null>(null);

  const [agentDrives, setAgentDrives] = useState<DriveInfo[]>([]);
  const [agentCurrentPath, setAgentCurrentPath] = useState('');
  const [agentFiles, setAgentFiles] = useState<FileEntry[]>([]);
  const [agentFsNotice, setAgentFsNotice] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [events, setEvents] = useState<SessionEventItem[]>([]);
  const [savedDevices, setSavedDevices] = useState<SavedDevice[]>(() =>
    loadSavedDevices(),
  );

  const wsRef = useRef<WebSocket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const hostPeerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const controllerPeerConnRef = useRef<RTCPeerConnection | null>(null);
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const audioShareSourceRef = useRef<'system' | 'mic' | null>(null);
  const audioConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const myPeerIdRef = useRef<string | null>(null);
  const roleRef = useRef<SessionRole>('none');
  const connectionStateRef = useRef<ConnectionState>('disconnected');
  const peersRef = useRef<PeerPresence[]>([]);
  const cursorRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const rippleIdRef = useRef(1);
  const lastMoveSentRef = useRef(0);
  const lastPingTsRef = useRef(0);
  const fsNoticeTimerRef = useRef<number | null>(null);

  myPeerIdRef.current = myPeerId;
  roleRef.current = role;
  connectionStateRef.current = connectionState;
  peersRef.current = peers;

  // Register or sync persistent host identity with server (password never stored client-side)
  useEffect(() => {
    let active = true;
    const syncIdentity = async () => {
      try {
        const stored = loadStoredHostCreds();
        const res = await fetch('/api/devices/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(stored ?? {}),
        });
        if (!res.ok) return;
        const data = (await res.json()) as HostIdentity;
        if (!active) return;
        setHostIdentity(data);
        setPermissions(data.permissions);
        try {
          window.localStorage.setItem(
            HOST_IDENTITY_KEY,
            JSON.stringify({ deviceId: data.deviceId, hostToken: data.hostToken }),
          );
        } catch {
          // ignore
        }
      } catch {
        // ignore network failure
      } finally {
        if (active) setIdentityLoading(false);
      }
    };
    void syncIdentity();
    return () => {
      active = false;
    };
  }, []);

  const pushEvent = useCallback(
    (
      direction: SessionEventItem['direction'],
      category: SessionEventItem['category'],
      summary: string,
    ) => {
      const entry: SessionEventItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        direction,
        category,
        summary,
      };
      setEvents((prev) => [entry, ...prev].slice(0, MAX_EVENTS));
    },
    [],
  );

  const addRipple = useCallback(
    (x: number, y: number, button: MouseButton | 'double') => {
      const id = rippleIdRef.current++;
      setRipples((prev) => [
        ...prev.slice(-8),
        { id, x, y, button, createdAt: Date.now() },
      ]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((item) => item.id !== id));
      }, 650);
    },
    [],
  );

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    for (const pc of hostPeerConnsRef.current.values()) {
      pc.close();
    }
    hostPeerConnsRef.current.clear();
    if (controllerPeerConnRef.current) {
      controllerPeerConnRef.current.close();
      controllerPeerConnRef.current = null;
    }
    for (const pc of audioConnsRef.current.values()) {
      pc.close();
    }
    audioConnsRef.current.clear();
    setRemoteStream(null);
    setRemoteAudioStream(null);
  }, []);

  const createOfferForController = useCallback(
    async (targetPeerId: string) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      const existing = hostPeerConnsRef.current.get(targetPeerId);
      if (existing) {
        existing.close();
        hostPeerConnsRef.current.delete(targetPeerId);
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      hostPeerConnsRef.current.set(targetPeerId, pc);

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendRaw({
            type: 'rtc:ice',
            targetPeerId,
            candidate: event.candidate,
          });
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendRaw({
          type: 'rtc:offer',
          targetPeerId,
          sdp: pc.localDescription,
        });
      } catch {
        pushEvent('sys', 'rtc', 'خطا در ایجاد اتصال تصویر WebRTC');
      }
    },
    [pushEvent, sendRaw],
  );

  const stopScreenShare = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setIsScreenSharing(false);
    for (const pc of hostPeerConnsRef.current.values()) {
      pc.close();
    }
    hostPeerConnsRef.current.clear();
    sendRaw({ type: 'rtc:state', active: false });
    pushEvent('sys', 'rtc', 'اشتراک‌گذاری صفحه نمایش متوقف شد');
  }, [pushEvent, sendRaw]);

  const startScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setErrorMessage(
        'مرورگر شما از اشتراک‌گذاری مستقیم صفحه نمایش پشتیبانی نمی‌کند.',
      );
      return;
    }
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      setIsScreenSharing(true);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }

      sendRaw({ type: 'rtc:state', active: true });
      pushEvent('sys', 'rtc', 'اشتراک‌گذاری زنده صفحه نمایش آغاز شد');

      for (const p of peersRef.current) {
        if (p.role === 'controller') {
          void createOfferForController(p.peerId);
        }
      }
    } catch {
      pushEvent('sys', 'rtc', 'انتخاب صفحه نمایش توسط کاربر لغو شد');
    }
  }, [createOfferForController, pushEvent, sendRaw, stopScreenShare]);

  const createAudioOfferForPeer = useCallback(
    async (targetPeerId: string) => {
      const stream = localAudioStreamRef.current;
      if (!stream || !targetPeerId || targetPeerId === myPeerIdRef.current) return;

      const existing = audioConnsRef.current.get(targetPeerId);
      if (existing) {
        existing.close();
        audioConnsRef.current.delete(targetPeerId);
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      audioConnsRef.current.set(targetPeerId, pc);

      for (const track of stream.getAudioTracks()) {
        pc.addTrack(track, stream);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendRaw({
            type: 'rtc:audio-ice',
            targetPeerId,
            source: audioShareSourceRef.current ?? 'mic',
            candidate: event.candidate,
          });
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendRaw({
          type: 'rtc:audio-offer',
          targetPeerId,
          source: audioShareSourceRef.current ?? 'mic',
          sdp: pc.localDescription,
        });
      } catch {
        pushEvent('sys', 'audio', 'خطا در ایجاد اتصال صوتی WebRTC');
      }
    },
    [pushEvent, sendRaw],
  );

  const stopAudioShare = useCallback(() => {
    if (localAudioStreamRef.current) {
      for (const track of localAudioStreamRef.current.getTracks()) {
        track.stop();
      }
      localAudioStreamRef.current = null;
    }
    const prevSource = audioShareSourceRef.current;
    audioShareSourceRef.current = null;
    setLocalAudioStream(null);
    setAudioShareSource(null);
    setIsAudioSharing(false);
    for (const pc of audioConnsRef.current.values()) {
      pc.close();
    }
    audioConnsRef.current.clear();
    sendRaw({ type: 'rtc:audio-state', active: false, source: prevSource ?? 'mic' });
    pushEvent('sys', 'audio', 'ارسال صدا متوقف شد');
  }, [pushEvent, sendRaw]);

  const startAudioShare = useCallback(
    async (source: 'system' | 'mic', deviceId?: string) => {
      if (!permissions.allowAudio) {
        setErrorMessage('دسترسی به صدا توسط میزبان محدود شده است.');
        return;
      }
      if (!navigator.mediaDevices) {
        setErrorMessage('مرورگر شما از دسترسی به صدا پشتیبانی نمی‌کند.');
        return;
      }

      if (localAudioStreamRef.current) {
        for (const track of localAudioStreamRef.current.getTracks()) {
          track.stop();
        }
        localAudioStreamRef.current = null;
      }
      for (const pc of audioConnsRef.current.values()) {
        pc.close();
      }
      audioConnsRef.current.clear();

      setErrorMessage(null);
      try {
        let stream: MediaStream;
        if (source === 'system') {
          if (!navigator.mediaDevices.getDisplayMedia) {
            setErrorMessage('مرورگر شما از اشتراک‌گذاری صدای سیستم پشتیبانی نمی‌کند.');
            return;
          }
          const displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            },
          });
          // Stop display video tracks since this stream is audio-only
          for (const vTrack of displayStream.getVideoTracks()) {
            vTrack.stop();
          }
          const audioTracks = displayStream.getAudioTracks();
          if (audioTracks.length === 0) {
            setErrorMessage(
              'هیچ کانال صدایی انتخاب نشد. هنگام اشتراک‌گذاری صفحه یا تب، گزینه «اشتراک صدا» را فعال کنید.',
            );
            pushEvent('sys', 'audio', 'صدای سیستم در منبع انتخابی یافت نشد');
            return;
          }
          stream = new MediaStream(audioTracks);
        } else {
          if (!navigator.mediaDevices.getUserMedia) {
            setErrorMessage('مرورگر شما از دسترسی به میکروفون پشتیبانی نمی‌کند.');
            return;
          }
          stream = await navigator.mediaDevices.getUserMedia({
            audio: deviceId ? { deviceId: { exact: deviceId } } : true,
          });
        }

        localAudioStreamRef.current = stream;
        audioShareSourceRef.current = source;
        setLocalAudioStream(stream);
        setAudioShareSource(source);
        setIsAudioSharing(true);

        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.onended = () => {
            stopAudioShare();
          };
        }

        sendRaw({ type: 'rtc:audio-state', active: true, source });
        pushEvent(
          'sys',
          'audio',
          source === 'system'
            ? 'ارسال صدای سیستم آغاز شد'
            : 'ارسال صدای میکروفون آغاز شد',
        );

        for (const p of peersRef.current) {
          if (p.peerId !== myPeerIdRef.current) {
            void createAudioOfferForPeer(p.peerId);
          }
        }
      } catch {
        pushEvent('sys', 'audio', 'درخواست دسترسی به صدا لغو یا رد شد');
      }
    },
    [createAudioOfferForPeer, permissions.allowAudio, pushEvent, sendRaw, stopAudioShare],
  );

  const disconnect = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (localAudioStreamRef.current) {
      for (const track of localAudioStreamRef.current.getTracks()) {
        track.stop();
      }
      localAudioStreamRef.current = null;
    }
    audioShareSourceRef.current = null;
    setLocalStream(null);
    setLocalAudioStream(null);
    setAudioShareSource(null);
    setIsScreenSharing(false);
    setIsAudioSharing(false);
    setRemoteScreenActive(false);
    setRemoteAudioActive(false);
    setAgentFrameUrl(null);
    setAgentTelemetry(null);
    setAgentDrives([]);
    setAgentCurrentPath('');
    setAgentFiles([]);
    setAgentFsNotice(null);
    setChatMessages([]);
    closeAllPeerConnections();

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setConnectionState('disconnected');
    setRole('none');
    setAuthMethod(null);
    setMyPeerId(null);
    setPeers([]);
    setCredentials(null);
    setLatencyMs(null);
    setErrorMessage(null);
  }, [closeAllPeerConnections]);

  const saveDevice = useCallback((roomId: string, alias?: string) => {
    const cleanId = roomId.replace(/\D/g, '').slice(0, 9);
    if (cleanId.length < 6) return;
    setSavedDevices((prev) => {
      const existing = prev.find((d) => d.roomId === cleanId);
      const next: SavedDevice[] = [
        {
          roomId: cleanId,
          alias:
            alias?.trim() || existing?.alias || `سیستم ${formatRoomId(cleanId)}`,
          lastConnectedAt: Date.now(),
        },
        ...prev.filter((d) => d.roomId !== cleanId),
      ].slice(0, 16);
      try {
        window.localStorage.setItem(SAVED_DEVICES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const removeSavedDevice = useCallback((roomId: string) => {
    setSavedDevices((prev) => {
      const next = prev.filter((d) => d.roomId !== roomId);
      try {
        window.localStorage.setItem(SAVED_DEVICES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const renameSavedDevice = useCallback((roomId: string, alias: string) => {
    setSavedDevices((prev) => {
      const next = prev.map((d) =>
        d.roomId === roomId ? { ...d, alias: alias.trim() || d.alias } : d,
      );
      try {
        window.localStorage.setItem(SAVED_DEVICES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const connectWebSocket = useCallback(
    (
      creds: RoomCredentials,
      targetRole: 'host' | 'controller',
      label: string,
    ) => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      setConnectionState('connecting');
      setErrorMessage(null);

      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        const localPlat = detectLocalPlatform();
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: creds.roomId,
            role: targetRole,
            pin: creds.pin,
            hostToken: creds.hostToken,
            label,
            platform: localPlat.platform,
            formFactor: localPlat.formFactor,
          }),
        );
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');

        switch (type) {
          case 'pong': {
            const sent = Number(msg.ts || lastPingTsRef.current);
            if (sent > 0) {
              setLatencyMs(Math.max(1, Date.now() - sent));
            }
            break;
          }
          case 'error': {
            const text =
              typeof msg.message === 'string'
                ? msg.message
                : 'خطا در برقراری ارتباط با نشست';
            setErrorMessage(text);
            if (connectionStateRef.current !== 'connected') {
              setConnectionState('error');
            }
            pushEvent('sys', 'session', text);
            break;
          }
          case 'peer:kicked': {
            const reason =
              typeof msg.message === 'string'
                ? msg.message
                : 'اتصال شما توسط میزبان قطع شد.';
            setErrorMessage(reason);
            setConnectionState('disconnected');
            setRole('none');
            setAuthMethod(null);
            setMyPeerId(null);
            setPeers([]);
            setCredentials(null);
            closeAllPeerConnections();
            pushEvent('sys', 'session', reason);
            break;
          }
          case 'room:joined': {
            setConnectionState('connected');
            setRole(targetRole);
            setAuthMethod((msg.authMethod as AuthMethod) || null);
            if (msg.permissions && typeof msg.permissions === 'object') {
              setPermissions(msg.permissions as SessionPermissions);
            }
            setCredentials({
              ...creds,
              expiresAt:
                typeof msg.expiresAt === 'number'
                  ? msg.expiresAt
                  : creds.expiresAt,
            });
            setMyPeerId(typeof msg.peerId === 'string' ? msg.peerId : null);
            setPeers(Array.isArray(msg.peers) ? (msg.peers as PeerPresence[]) : []);
            setRemoteScreenActive(msg.screenSharing === true);
            if (msg.lastCursor && typeof msg.lastCursor === 'object') {
              const lc = msg.lastCursor as { x: number; y: number };
              cursorRef.current = { x: lc.x, y: lc.y };
              setCursor((prev) => ({ ...prev, x: lc.x, y: lc.y }));
            }
            if (msg.lastTelemetry && typeof msg.lastTelemetry === 'object') {
              setAgentTelemetry(msg.lastTelemetry as AgentTelemetry);
            }
            if (targetRole === 'controller') {
              saveDevice(creds.roomId);
              if (msg.screenSharing === true) {
                ws.send(JSON.stringify({ type: 'rtc:request' }));
              }
            }
            pushEvent(
              'sys',
              'session',
              targetRole === 'host'
                ? `نشست میزبانی ${formatRoomId(creds.roomId)} فعال شد`
                : `اتصال به ${formatRoomId(creds.roomId)} (${msg.authMethod === 'fixed' ? 'رمز ثابت' : 'رمز یک‌بارمصرف'})`,
            );
            break;
          }
          case 'permissions:updated': {
            if (msg.permissions && typeof msg.permissions === 'object') {
              const nextPerms = msg.permissions as SessionPermissions;
              setPermissions(nextPerms);
              setHostIdentity((prev) =>
                prev ? { ...prev, permissions: nextPerms } : prev,
              );
              pushEvent('sys', 'session', 'مجوزهای دسترسی نشست به‌روزرسانی شد');
            }
            break;
          }
          case 'audit:updated': {
            if (Array.isArray(msg.audit)) {
              const nextAudit = msg.audit as HostSecurityAuditEntry[];
              setHostIdentity((prev) =>
                prev ? { ...prev, audit: nextAudit } : prev,
              );
            }
            break;
          }
          case 'chat:message': {
            const chatEntry: ChatMessage = {
              id: String(msg.id || `${Date.now()}`),
              fromPeerId: String(msg.fromPeerId || ''),
              fromRole: msg.fromRole === 'host' ? 'host' : 'controller',
              senderLabel: String(msg.senderLabel || 'کاربر'),
              text: String(msg.text || ''),
              timestamp: Number(msg.timestamp || Date.now()),
            };
            setChatMessages((prev) =>
              prev.some((m) => m.id === chatEntry.id)
                ? prev
                : [...prev, chatEntry].slice(-MAX_CHAT),
            );
            pushEvent(
              chatEntry.fromRole === roleRef.current ? 'out' : 'in',
              'chat',
              `پیام چت: ${chatEntry.text.slice(0, 48)}`,
            );
            break;
          }
          case 'peer:joined': {
            const updatedPeers = Array.isArray(msg.peers)
              ? (msg.peers as PeerPresence[])
              : [];
            setPeers(updatedPeers);
            const joined = msg.peer as PeerPresence | undefined;
            if (joined) {
              const methodNote =
                joined.authMethod === 'fixed'
                  ? ' · رمز ثابت'
                  : joined.authMethod === 'temporary'
                    ? ' · رمز یک‌بارمصرف'
                    : '';
              pushEvent(
                'sys',
                'session',
                `${joined.label} (${joined.role === 'host' ? 'میزبان' : 'کنترل‌گر'}${methodNote}) وارد شد`,
              );
              if (
                roleRef.current === 'host' &&
                joined.role === 'controller' &&
                localStreamRef.current
              ) {
                void createOfferForController(joined.peerId);
              }
              if (
                localAudioStreamRef.current &&
                joined.peerId !== myPeerIdRef.current
              ) {
                void createAudioOfferForPeer(joined.peerId);
              }
            }
            break;
          }
          case 'peer:left': {
            const updatedPeers = Array.isArray(msg.peers)
              ? (msg.peers as PeerPresence[])
              : [];
            setPeers(updatedPeers);
            const leftId = typeof msg.peerId === 'string' ? msg.peerId : '';
            if (leftId && hostPeerConnsRef.current.has(leftId)) {
              hostPeerConnsRef.current.get(leftId)?.close();
              hostPeerConnsRef.current.delete(leftId);
            }
            if (leftId && audioConnsRef.current.has(leftId)) {
              audioConnsRef.current.get(leftId)?.close();
              audioConnsRef.current.delete(leftId);
            }
            if (msg.role === 'host') {
              setRemoteScreenActive(false);
              setRemoteStream(null);
              setAgentFrameUrl(null);
              setAgentDrives([]);
              setAgentCurrentPath('');
              setAgentFiles([]);
            }
            if (updatedPeers.length <= 1) {
              setRemoteAudioActive(false);
              setRemoteAudioStream(null);
            }
            pushEvent(
              'sys',
              'session',
              `${msg.role === 'host' ? 'سیستم میزبان' : 'کنترل‌گر'} از نشست خارج شد`,
            );
            break;
          }
          case 'mouse:move': {
            const x = Number(msg.x ?? 0.5);
            const y = Number(msg.y ?? 0.5);
            cursorRef.current = { x, y };
            setCursor((prev) => ({
              ...prev,
              x,
              y,
              lastAction: 'حرکت نشانگر',
              updatedAt: Date.now(),
            }));
            break;
          }
          case 'mouse:move-rel': {
            const dx = Number(msg.dx ?? 0);
            const dy = Number(msg.dy ?? 0);
            const nextX = Math.min(1, Math.max(0, cursorRef.current.x + dx / 1000));
            const nextY = Math.min(1, Math.max(0, cursorRef.current.y + dy / 700));
            cursorRef.current = { x: nextX, y: nextY };
            setCursor((prev) => ({
              ...prev,
              x: nextX,
              y: nextY,
              lastAction: 'حرکت ترک‌پد',
              updatedAt: Date.now(),
            }));
            break;
          }
          case 'mouse:click': {
            const btn = (msg.button as MouseButton) || 'left';
            const x = msg.x !== undefined ? Number(msg.x) : cursorRef.current.x;
            const y = msg.y !== undefined ? Number(msg.y) : cursorRef.current.y;
            cursorRef.current = { x, y };
            setCursor((prev) => ({
              ...prev,
              x,
              y,
              lastAction:
                btn === 'left'
                  ? 'کلیک چپ'
                  : btn === 'right'
                    ? 'کلیک راست'
                    : 'کلیک وسط',
              updatedAt: Date.now(),
            }));
            addRipple(x, y, btn);
            pushEvent(
              'in',
              'mouse',
              `${btn === 'left' ? 'کلیک چپ' : btn === 'right' ? 'کلیک راست' : 'کلیک وسط'} (${Math.round(x * 100)}%, ${Math.round(y * 100)}%)`,
            );
            break;
          }
          case 'mouse:dblclick': {
            const x = msg.x !== undefined ? Number(msg.x) : cursorRef.current.x;
            const y = msg.y !== undefined ? Number(msg.y) : cursorRef.current.y;
            cursorRef.current = { x, y };
            addRipple(x, y, 'double');
            setCursor((prev) => ({
              ...prev,
              x,
              y,
              lastAction: 'دوبار کلیک',
              updatedAt: Date.now(),
            }));
            pushEvent('in', 'mouse', 'دوبار کلیک دریافت شد');
            break;
          }
          case 'mouse:down': {
            const btn = (msg.button as MouseButton) || 'left';
            setCursor((prev) => ({
              ...prev,
              downButton: btn,
              lastAction: 'نگه‌داشتن دکمه',
            }));
            break;
          }
          case 'mouse:up': {
            setCursor((prev) => ({
              ...prev,
              downButton: null,
              lastAction: 'رهایش دکمه',
            }));
            break;
          }
          case 'mouse:scroll': {
            const dy = Number(msg.dy ?? 0);
            setScrollIndicator({ dy, ts: Date.now() });
            setCursor((prev) => ({
              ...prev,
              lastAction: dy > 0 ? 'اسکرول بالا' : 'اسکرول پایین',
              updatedAt: Date.now(),
            }));
            break;
          }
          case 'key:press': {
            const key = String(msg.key || '');
            const mods = Array.isArray(msg.modifiers)
              ? (msg.modifiers as string[])
              : [];
            const combo = mods.length > 0 ? `${mods.join(' + ')} + ${key}` : key;
            setLastKeyCombo(combo);
            pushEvent('in', 'keyboard', `کلید فشرده شد: ${combo}`);
            break;
          }
          case 'key:type': {
            const text = String(msg.text || '');
            setLastTypedText((prev) => `${prev}${text}`.slice(-400));
            pushEvent('in', 'keyboard', `متن دریافت شد: ${text.slice(0, 48)}`);
            break;
          }
          case 'clipboard:push': {
            const text = String(msg.text || '');
            setLastClipboard({
              text,
              fromRole: msg.fromRole === 'host' ? 'میزبان' : 'کنترل‌گر',
              ts: Date.now(),
            });
            pushEvent('in', 'clipboard', 'محتوای کلیپ‌بورد همگام‌سازی شد');
            break;
          }
          case 'system:action': {
            const action = msg.action as SystemActionId;
            const actionLabel = ACTION_LABELS[action] || action;
            setLastSystemNotice({ action, label: actionLabel, ts: Date.now() });
            pushEvent('in', 'system', `فرمان سیستم دریافت شد: ${actionLabel}`);
            break;
          }
          case 'host:telemetry': {
            if (msg.telemetry && typeof msg.telemetry === 'object') {
              setAgentTelemetry(msg.telemetry as AgentTelemetry);
            }
            break;
          }
          case 'host:frame': {
            if (typeof msg.dataUrl === 'string') {
              setAgentFrameUrl(msg.dataUrl);
            }
            break;
          }
          case 'rtc:state': {
            const active = msg.active === true;
            setRemoteScreenActive(active);
            if (!active) {
              setRemoteStream(null);
            } else if (roleRef.current === 'controller') {
              sendRaw({ type: 'rtc:request' });
            }
            break;
          }
          case 'rtc:request': {
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            if (
              roleRef.current === 'host' &&
              fromPeerId &&
              localStreamRef.current
            ) {
              void createOfferForController(fromPeerId);
            }
            break;
          }
          case 'rtc:offer': {
            if (roleRef.current !== 'controller') return;
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
            if (!sdp) return;

            if (controllerPeerConnRef.current) {
              controllerPeerConnRef.current.close();
            }
            const pc = new RTCPeerConnection(RTC_CONFIG);
            controllerPeerConnRef.current = pc;

            pc.ontrack = (trackEvent) => {
              const stream = trackEvent.streams[0];
              if (stream) {
                setRemoteStream(stream);
                setRemoteScreenActive(true);
              }
            };

            pc.onicecandidate = (iceEvent) => {
              if (iceEvent.candidate) {
                sendRaw({
                  type: 'rtc:ice',
                  targetPeerId: fromPeerId,
                  candidate: iceEvent.candidate,
                });
              }
            };

            try {
              await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendRaw({
                type: 'rtc:answer',
                targetPeerId: fromPeerId,
                sdp: pc.localDescription,
              });
            } catch {
              pushEvent('sys', 'rtc', 'خطا در پاسخ به سیگنال تصویر WebRTC');
            }
            break;
          }
          case 'rtc:answer': {
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
            const pc = hostPeerConnsRef.current.get(fromPeerId);
            if (pc && sdp) {
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              } catch {
                // ignore stale answer
              }
            }
            break;
          }
          case 'rtc:ice': {
            const candidate = msg.candidate as RTCIceCandidateInit | undefined;
            if (!candidate) return;
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            const pc =
              roleRef.current === 'host'
                ? hostPeerConnsRef.current.get(fromPeerId)
                : controllerPeerConnRef.current;
            if (pc) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
              } catch {
                // ignore
              }
            }
            break;
          }
          case 'rtc:audio-state': {
            const active = msg.active === true;
            setRemoteAudioActive(active);
            if (!active) {
              const fromPeerId =
                typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
              if (fromPeerId && audioConnsRef.current.has(fromPeerId)) {
                audioConnsRef.current.get(fromPeerId)?.close();
                audioConnsRef.current.delete(fromPeerId);
              }
              setRemoteAudioStream(null);
            } else {
              sendRaw({ type: 'rtc:audio-request' });
              pushEvent(
                'in',
                'audio',
                msg.source === 'system'
                  ? 'دریافت صدای سیستم فعال شد'
                  : 'دریافت صدای میکروفون فعال شد',
              );
            }
            break;
          }
          case 'rtc:audio-request': {
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            if (fromPeerId && localAudioStreamRef.current) {
              void createAudioOfferForPeer(fromPeerId);
            }
            break;
          }
          case 'rtc:audio-offer': {
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
            if (!fromPeerId || !sdp) return;

            const existing = audioConnsRef.current.get(fromPeerId);
            if (existing) {
              existing.close();
            }
            const pc = new RTCPeerConnection(RTC_CONFIG);
            audioConnsRef.current.set(fromPeerId, pc);

            pc.ontrack = (trackEvent) => {
              const stream = trackEvent.streams[0];
              if (stream) {
                setRemoteAudioStream(stream);
                setRemoteAudioActive(true);
              }
            };

            pc.onicecandidate = (iceEvent) => {
              if (iceEvent.candidate) {
                sendRaw({
                  type: 'rtc:audio-ice',
                  targetPeerId: fromPeerId,
                  candidate: iceEvent.candidate,
                });
              }
            };

            try {
              await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendRaw({
                type: 'rtc:audio-answer',
                targetPeerId: fromPeerId,
                sdp: pc.localDescription,
              });
            } catch {
              pushEvent('sys', 'audio', 'خطا در پاسخ به سیگنال صوتی WebRTC');
            }
            break;
          }
          case 'rtc:audio-answer': {
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
            const pc = audioConnsRef.current.get(fromPeerId);
            if (pc && sdp) {
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              } catch {
                // ignore stale answer
              }
            }
            break;
          }
          case 'rtc:audio-ice': {
            const candidate = msg.candidate as RTCIceCandidateInit | undefined;
            if (!candidate) return;
            const fromPeerId =
              typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
            const pc = audioConnsRef.current.get(fromPeerId);
            if (pc) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
              } catch {
                // ignore
              }
            }
            break;
          }
          case 'fs:drives': {
            if (Array.isArray(msg.drives)) {
              setAgentDrives(msg.drives as DriveInfo[]);
              pushEvent('in', 'files', 'فهرست درایوهای سیستم میزبان دریافت شد');
            }
            break;
          }
          case 'fs:list': {
            const pathStr = typeof msg.currentPath === 'string' ? msg.currentPath : '';
            const list = Array.isArray(msg.entries) ? (msg.entries as FileEntry[]) : [];
            setAgentCurrentPath(pathStr);
            setAgentFiles(list);
            break;
          }
          case 'fs:result': {
            const ok = msg.ok === true;
            const action = String(msg.action || '');
            const actionFa =
              action === 'mkdir'
                ? 'ایجاد پوشه'
                : action === 'rename'
                  ? 'تغییر نام'
                  : action === 'paste'
                    ? 'کپی/جای‌گذاری'
                    : action === 'delete'
                      ? 'حذف'
                      : 'عملیات فایل';
            const noticeText = ok
              ? `${actionFa} در سیستم میزبان انجام شد.`
              : `خطا در ${actionFa}: ${typeof msg.error === 'string' ? msg.error : 'عملیات ناموفق بود'}`;
            setAgentFsNotice(noticeText);
            if (fsNoticeTimerRef.current) {
              window.clearTimeout(fsNoticeTimerRef.current);
            }
            fsNoticeTimerRef.current = window.setTimeout(() => {
              setAgentFsNotice(null);
            }, 4500);
            pushEvent(ok ? 'in' : 'sys', 'files', noticeText);
            break;
          }
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          setConnectionState((prev) =>
            prev === 'error' ? 'error' : 'disconnected',
          );
          setRole('none');
          setAuthMethod(null);
          setMyPeerId(null);
          setPeers([]);
          setLatencyMs(null);
        }
      };

      ws.onerror = () => {
        setErrorMessage('امکان برقراری ارتباط با سرور WebSocket وجود ندارد.');
        setConnectionState('error');
      };
    },
    [
      addRipple,
      closeAllPeerConnections,
      createAudioOfferForPeer,
      createOfferForController,
      pushEvent,
      saveDevice,
      sendRaw,
    ],
  );

  const startHosting = useCallback(async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const payload = hostIdentity
        ? { deviceId: hostIdentity.deviceId, hostToken: hostIdentity.hostToken }
        : {};
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as RoomCreateResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'ایجاد نشست ناموفق بود.');
      }
      setPermissions(data.permissions);
      connectWebSocket(
        {
          roomId: data.roomId,
          pin: data.pin,
          hostToken: data.hostToken,
          expiresAt: data.expiresAt,
        },
        'host',
        hostIdentity?.alias || 'مرورگر میزبان',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'خطا در ایجاد نشست جدید.',
      );
    } finally {
      setBusy(false);
    }
  }, [connectWebSocket, hostIdentity]);

  const joinAsController = useCallback(
    (roomId: string, secret: string, alias?: string) => {
      const cleanId = roomId.replace(/\D/g, '').slice(0, 9);
      const cleanSecret = secret.trim();
      if (cleanId.length < 6) {
        setErrorMessage('شناسه نشست باید بین ۶ تا ۹ رقم باشد.');
        return;
      }
      if (cleanSecret.length < 4) {
        setErrorMessage('رمز عبور ثابت یا کد امنیتی (PIN) حداقل ۴ نویسه است.');
        return;
      }
      if (alias) saveDevice(cleanId, alias);
      connectWebSocket(
        { roomId: cleanId, pin: cleanSecret },
        'controller',
        'کنترل‌گر وب',
      );
    },
    [connectWebSocket, saveDevice],
  );

  const rotatePin = useCallback(async () => {
    if (!credentials?.roomId || !credentials?.hostToken) return;
    setBusy(true);
    try {
      const res = await fetch('/api/rooms/rotate-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: credentials.roomId,
          hostToken: credentials.hostToken,
        }),
      });
      const data = (await res.json()) as { pin?: string; error?: string };
      if (!res.ok || !data.pin) {
        throw new Error(data.error || 'تغییر رمز ناموفق بود.');
      }
      setCredentials((prev) => (prev ? { ...prev, pin: data.pin! } : prev));
      pushEvent('sys', 'session', 'رمز یک‌بارمصرف نشست تجدید شد');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'خطا در تغییر رمز.');
    } finally {
      setBusy(false);
    }
  }, [credentials, pushEvent]);

  const setFixedPassword = useCallback(
    async (
      password: string,
      options?: { alias?: string; unattendedEnabled?: boolean },
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!hostIdentity) return { ok: false, error: 'شناسه دستگاه هنوز آماده نیست.' };
      try {
        const res = await fetch('/api/devices/set-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: hostIdentity.deviceId,
            hostToken: hostIdentity.hostToken,
            password,
            alias: options?.alias ?? hostIdentity.alias,
            unattendedEnabled: options?.unattendedEnabled ?? true,
          }),
        });
        const data = (await res.json()) as Partial<HostIdentity> & { error?: string };
        if (!res.ok) {
          return { ok: false, error: data.error || 'ذخیره رمز ثابت ناموفق بود.' };
        }
        setHostIdentity((prev) =>
          prev
            ? {
                ...prev,
                ...data,
                hostToken: prev.hostToken,
              }
            : prev,
        );
        pushEvent('sys', 'session', 'رمز ثابت دستگاه ذخیره شد');
        return { ok: true };
      } catch {
        return { ok: false, error: 'خطا در ارتباط با سرور.' };
      }
    },
    [hostIdentity, pushEvent],
  );

  const removeFixedPassword = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!hostIdentity) return { ok: false, error: 'شناسه دستگاه هنوز آماده نیست.' };
    try {
      const res = await fetch('/api/devices/remove-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: hostIdentity.deviceId,
          hostToken: hostIdentity.hostToken,
        }),
      });
      const data = (await res.json()) as Partial<HostIdentity> & { error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'حذف رمز ثابت ناموفق بود.' };
      }
      setHostIdentity((prev) =>
        prev
          ? {
              ...prev,
              ...data,
              hostToken: prev.hostToken,
            }
          : prev,
      );
      pushEvent('sys', 'session', 'رمز ثابت حذف شد');
      return { ok: true };
    } catch {
      return { ok: false, error: 'خطا در ارتباط با سرور.' };
    }
  }, [hostIdentity, pushEvent]);

  const updateDeviceSettings = useCallback(
    async (patch: {
      alias?: string;
      unattendedEnabled?: boolean;
      allowTempPin?: boolean;
      permissions?: SessionPermissions;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!hostIdentity) return { ok: false, error: 'شناسه دستگاه هنوز آماده نیست.' };
      try {
        const res = await fetch('/api/devices/update-settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: hostIdentity.deviceId,
            hostToken: hostIdentity.hostToken,
            ...patch,
          }),
        });
        const data = (await res.json()) as Partial<HostIdentity> & { error?: string };
        if (!res.ok) {
          return { ok: false, error: data.error || 'به‌روزرسانی تنظیمات ناموفق بود.' };
        }
        setHostIdentity((prev) =>
          prev
            ? {
                ...prev,
                ...data,
                hostToken: prev.hostToken,
              }
            : prev,
        );
        if (data.permissions) {
          setPermissions(data.permissions);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'خطا در ارتباط با سرور.' };
      }
    },
    [hostIdentity],
  );

  const kickPeer = useCallback(
    (targetPeerId: string) => {
      sendRaw({ type: 'peer:kick', targetPeerId });
    },
    [sendRaw],
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      sendRaw({ type: 'chat:message', text: trimmed });
    },
    [sendRaw],
  );

  // Controller input senders
  const sendMouseMove = useCallback(
    (x: number, y: number, force = false) => {
      if (!permissions.allowMouseKeyboard) return;
      const clampedX = Math.min(1, Math.max(0, x));
      const clampedY = Math.min(1, Math.max(0, y));
      cursorRef.current = { x: clampedX, y: clampedY };
      setCursor((prev) => ({
        ...prev,
        x: clampedX,
        y: clampedY,
        updatedAt: Date.now(),
      }));
      const now = performance.now();
      if (!force && now - lastMoveSentRef.current < 24) return;
      lastMoveSentRef.current = now;
      sendRaw({ type: 'mouse:move', x: clampedX, y: clampedY });
    },
    [permissions.allowMouseKeyboard, sendRaw],
  );

  const sendMouseMoveRel = useCallback(
    (dx: number, dy: number) => {
      if (!permissions.allowMouseKeyboard) return;
      const nextX = Math.min(1, Math.max(0, cursorRef.current.x + dx / 1000));
      const nextY = Math.min(1, Math.max(0, cursorRef.current.y + dy / 700));
      cursorRef.current = { x: nextX, y: nextY };
      setCursor((prev) => ({
        ...prev,
        x: nextX,
        y: nextY,
        lastAction: 'حرکت ترک‌پد',
        updatedAt: Date.now(),
      }));
      sendRaw({ type: 'mouse:move-rel', dx, dy });
    },
    [permissions.allowMouseKeyboard, sendRaw],
  );

  const sendMouseClick = useCallback(
    (button: MouseButton = 'left', x?: number, y?: number) => {
      if (!permissions.allowMouseKeyboard) return;
      const px = x ?? cursorRef.current.x;
      const py = y ?? cursorRef.current.y;
      addRipple(px, py, button);
      sendRaw({ type: 'mouse:click', button, x: px, y: py });
      pushEvent(
        'out',
        'mouse',
        `${button === 'left' ? 'کلیک چپ' : button === 'right' ? 'کلیک راست' : 'کلیک وسط'} (${Math.round(px * 100)}%, ${Math.round(py * 100)}%)`,
      );
    },
    [addRipple, permissions.allowMouseKeyboard, pushEvent, sendRaw],
  );

  const sendMouseDoubleClick = useCallback(
    (x?: number, y?: number) => {
      if (!permissions.allowMouseKeyboard) return;
      const px = x ?? cursorRef.current.x;
      const py = y ?? cursorRef.current.y;
      addRipple(px, py, 'double');
      sendRaw({ type: 'mouse:dblclick', x: px, y: py });
      pushEvent('out', 'mouse', 'دوبار کلیک ارسال شد');
    },
    [addRipple, permissions.allowMouseKeyboard, pushEvent, sendRaw],
  );

  const sendMouseDown = useCallback(
    (button: MouseButton = 'left') => {
      if (!permissions.allowMouseKeyboard) return;
      setCursor((prev) => ({ ...prev, downButton: button }));
      sendRaw({ type: 'mouse:down', button });
      pushEvent('out', 'mouse', 'نگه‌داشتن دکمه موس (Drag)');
    },
    [permissions.allowMouseKeyboard, pushEvent, sendRaw],
  );

  const sendMouseUp = useCallback(
    (button: MouseButton = 'left') => {
      if (!permissions.allowMouseKeyboard) return;
      setCursor((prev) => ({ ...prev, downButton: null }));
      sendRaw({ type: 'mouse:up', button });
      pushEvent('out', 'mouse', 'رهایش دکمه موس');
    },
    [permissions.allowMouseKeyboard, pushEvent, sendRaw],
  );

  const sendMouseScroll = useCallback(
    (dy: number, dx = 0) => {
      if (!permissions.allowMouseKeyboard) return;
      setScrollIndicator({ dy, ts: Date.now() });
      sendRaw({ type: 'mouse:scroll', dx, dy });
    },
    [permissions.allowMouseKeyboard, sendRaw],
  );

  const sendKeyPress = useCallback(
    (key: string, modifiers: string[] = []) => {
      if (!permissions.allowMouseKeyboard) return;
      const combo = modifiers.length > 0 ? `${modifiers.join(' + ')} + ${key}` : key;
      setLastKeyCombo(combo);
      sendRaw({ type: 'key:press', key, modifiers });
      pushEvent('out', 'keyboard', `ارسال کلید: ${combo}`);
    },
    [permissions.allowMouseKeyboard, pushEvent, sendRaw],
  );

  const sendKeyType = useCallback(
    (text: string) => {
      if (!permissions.allowMouseKeyboard || !text) return;
      setLastTypedText((prev) => `${prev}${text}`.slice(-400));
      sendRaw({ type: 'key:type', text });
      pushEvent('out', 'keyboard', `ارسال متن (${text.length} نویسه)`);
    },
    [permissions.allowMouseKeyboard, pushEvent, sendRaw],
  );

  const pushClipboard = useCallback(
    (text: string) => {
      if (!permissions.allowClipboard || !text) return;
      sendRaw({ type: 'clipboard:push', text });
      pushEvent('out', 'clipboard', 'متن به کلیپ‌بورد سیستم مقابل ارسال شد');
    },
    [permissions.allowClipboard, pushEvent, sendRaw],
  );

  const sendSystemAction = useCallback(
    (action: SystemActionId) => {
      if (!permissions.allowSystemActions) return;
      const label = ACTION_LABELS[action] || action;
      sendRaw({ type: 'system:action', action });
      pushEvent('out', 'system', `ارسال فرمان: ${label}`);
    },
    [permissions.allowSystemActions, pushEvent, sendRaw],
  );

  // Remote Agent filesystem senders
  const requestAgentDrives = useCallback(() => {
    if (!permissions.allowFiles) {
      setAgentFsNotice('دسترسی به درایوها و فایل‌ها توسط میزبان غیرفعال است.');
      return;
    }
    sendRaw({ type: 'fs:drives-req' });
  }, [permissions.allowFiles, sendRaw]);

  const requestAgentList = useCallback(
    (path: string) => {
      if (!permissions.allowFiles) {
        setAgentFsNotice('دسترسی به درایوها و فایل‌ها توسط میزبان غیرفعال است.');
        return;
      }
      sendRaw({ type: 'fs:list-req', path });
    },
    [permissions.allowFiles, sendRaw],
  );

  const requestAgentPaste = useCallback(
    (mode: 'copy' | 'cut', paths: string[], destination: string) => {
      if (!permissions.allowFiles) {
        setAgentFsNotice('دسترسی به درایوها و فایل‌ها توسط میزبان غیرفعال است.');
        return;
      }
      sendRaw({ type: 'fs:paste-req', mode, paths, destination });
      pushEvent(
        'out',
        'files',
        mode === 'cut' ? 'درخواست انتقال (Cut/Paste) فایل' : 'درخواست کپی (Copy/Paste) فایل',
      );
    },
    [permissions.allowFiles, pushEvent, sendRaw],
  );

  const requestAgentMkdir = useCallback(
    (parentPath: string, name: string) => {
      if (!permissions.allowFiles) return;
      sendRaw({ type: 'fs:mkdir-req', parentPath, name });
    },
    [permissions.allowFiles, sendRaw],
  );

  const requestAgentRename = useCallback(
    (path: string, newName: string) => {
      if (!permissions.allowFiles) return;
      sendRaw({ type: 'fs:rename-req', path, newName });
    },
    [permissions.allowFiles, sendRaw],
  );

  const requestAgentDelete = useCallback(
    (path: string) => {
      if (!permissions.allowFiles) return;
      sendRaw({ type: 'fs:delete-req', path });
    },
    [permissions.allowFiles, sendRaw],
  );

  useEffect(() => {
    if (connectionState !== 'connected') return;
    const ping = () => {
      const ts = Date.now();
      lastPingTsRef.current = ts;
      sendRaw({ type: 'ping', ts });
    };
    ping();
    const timer = window.setInterval(ping, 4000);
    return () => window.clearInterval(timer);
  }, [connectionState, sendRaw]);

  useEffect(() => {
    return () => {
      if (fsNoticeTimerRef.current) {
        window.clearTimeout(fsNoticeTimerRef.current);
      }
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          track.stop();
        }
      }
      if (localAudioStreamRef.current) {
        for (const track of localAudioStreamRef.current.getTracks()) {
          track.stop();
        }
      }
      for (const pc of hostPeerConnsRef.current.values()) {
        pc.close();
      }
      for (const pc of audioConnsRef.current.values()) {
        pc.close();
      }
      if (controllerPeerConnRef.current) {
        controllerPeerConnRef.current.close();
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return {
    hostIdentity,
    identityLoading,
    connectionState,
    role,
    authMethod,
    credentials,
    myPeerId,
    peers,
    permissions,
    errorMessage,
    setErrorMessage,
    latencyMs,
    busy,
    cursor,
    ripples,
    lastKeyCombo,
    lastTypedText,
    setLastTypedText,
    lastClipboard,
    lastSystemNotice,
    setLastSystemNotice,
    agentTelemetry,
    agentFrameUrl,
    scrollIndicator,
    isScreenSharing,
    remoteScreenActive,
    localStream,
    remoteStream,
    isAudioSharing,
    audioShareSource,
    remoteAudioActive,
    localAudioStream,
    remoteAudioStream,
    agentDrives,
    agentCurrentPath,
    agentFiles,
    agentFsNotice,
    chatMessages,
    events,
    savedDevices,
    startHosting,
    joinAsController,
    disconnect,
    rotatePin,
    setFixedPassword,
    removeFixedPassword,
    updateDeviceSettings,
    kickPeer,
    sendChatMessage,
    startScreenShare,
    stopScreenShare,
    startAudioShare,
    stopAudioShare,
    requestAgentDrives,
    requestAgentList,
    requestAgentPaste,
    requestAgentMkdir,
    requestAgentRename,
    requestAgentDelete,
    sendMouseMove,
    sendMouseMoveRel,
    sendMouseClick,
    sendMouseDoubleClick,
    sendMouseDown,
    sendMouseUp,
    sendMouseScroll,
    sendKeyPress,
    sendKeyType,
    pushClipboard,
    sendSystemAction,
    saveDevice,
    removeSavedDevice,
    renameSavedDevice,
  };
}
