export type NavSection =
  | 'session'
  | 'platforms'
  | 'files'
  | 'audio'
  | 'mouse'
  | 'keyboard'
  | 'system'
  | 'security'
  | 'agent'
  | 'tutorial';

export type DevicePlatform =
  | 'android'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'ios'
  | 'web';

export type DeviceFormFactor = 'mobile' | 'desktop';

export type SessionRole = 'none' | 'host' | 'controller';

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export type MouseButton = 'left' | 'right' | 'middle';

export type AuthMethod = 'temporary' | 'fixed' | 'host_token';

export type SystemActionId =
  | 'lock'
  | 'sleep'
  | 'restart'
  | 'shutdown'
  | 'task_manager'
  | 'mute_toggle'
  | 'volume_up'
  | 'volume_down'
  | 'play_pause'
  | 'screenshot'
  | 'android_back'
  | 'android_home'
  | 'android_recents'
  | 'android_power'
  | 'android_notifications';

export interface SessionPermissions {
  allowScreenView: boolean;
  allowMouseKeyboard: boolean;
  allowClipboard: boolean;
  allowSystemActions: boolean;
  allowChat: boolean;
  allowFiles: boolean;
  allowAudio: boolean;
}

export interface HostSecurityAuditEntry {
  id: string;
  timestamp: number;
  event: string;
  status: 'ok' | 'warn' | 'blocked';
  method?: AuthMethod;
  actor?: string;
}

export interface HostIdentity {
  deviceId: string;
  hostToken: string;
  alias: string;
  hasFixedPassword: boolean;
  fixedPasswordUpdatedAt: number | null;
  unattendedEnabled: boolean;
  allowTempPin: boolean;
  permissions: SessionPermissions;
  audit: HostSecurityAuditEntry[];
}

export interface DriveInfo {
  id: string;
  label: string;
  path: string;
  totalBytes?: number;
  freeBytes?: number;
  source: 'workspace' | 'agent';
}

export interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  sizeBytes: number;
  modifiedAt: number;
  ext?: string;
}

export interface FileClipboardState {
  mode: 'copy' | 'cut';
  paths: string[];
  names: string[];
  source: 'workspace' | 'agent';
}

export interface HostInfo {
  hostname: string;
  platform: string;
  arch: string;
  release: string;
  cpuCount: number;
  cpuModel: string;
  totalMemBytes: number;
  freeMemBytes: number;
  uptimeSeconds: number;
  nodeVersion: string;
}

export interface AgentTelemetry {
  hostname: string;
  os: string;
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  diskPercent?: number;
  screenWidth?: number;
  screenHeight?: number;
  updatedAt: number;
}

export interface PeerPresence {
  peerId: string;
  role: 'host' | 'controller';
  label: string;
  joinedAt: number;
  isAgent?: boolean;
  authMethod?: AuthMethod;
  platform?: DevicePlatform;
  formFactor?: DeviceFormFactor;
}

export interface RoomCredentials {
  roomId: string;
  pin: string;
  hostToken?: string;
  expiresAt?: number;
}

export interface SavedDevice {
  roomId: string;
  alias: string;
  lastConnectedAt: number;
  notes?: string;
}

export interface RemoteCursorState {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  downButton: MouseButton | null;
  lastAction: string;
  updatedAt: number;
}

export interface CursorRipple {
  id: number;
  x: number;
  y: number;
  button: MouseButton | 'double';
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  fromPeerId: string;
  fromRole: 'host' | 'controller';
  senderLabel: string;
  text: string;
  timestamp: number;
}

export interface SessionEventItem {
  id: string;
  timestamp: number;
  direction: 'in' | 'out' | 'sys';
  category:
    | 'session'
    | 'mouse'
    | 'keyboard'
    | 'clipboard'
    | 'system'
    | 'rtc'
    | 'chat'
    | 'files'
    | 'audio';
  summary: string;
}

export interface RoomCreateResponse {
  roomId: string;
  pin: string;
  hostToken: string;
  expiresAt: number;
  hasFixedPassword: boolean;
  unattendedEnabled: boolean;
  allowTempPin: boolean;
  permissions: SessionPermissions;
}
