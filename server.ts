import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

if (process.env.RAYAN_DESKTOP !== '1') {
  dotenv.config();
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseInitialPort(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535) {
    return parsed;
  }
  return 3000;
}

const INITIAL_PORT = parseInitialPort(process.env.PORT);
const BIND_HOST = process.env.HOST?.trim() || '0.0.0.0';
let activePort = INITIAL_PORT;
const isProduction = process.env.NODE_ENV === 'production';

const MAX_ROOMS = 250;
const MAX_DEVICES = 1000;
const ROOM_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_WS_PAYLOAD_BYTES = 512 * 1024;
const MAX_AUTH_ATTEMPTS = 5;
const AUTH_LOCK_WINDOW_MS = 60 * 1000;
const MAX_AUDIT_ENTRIES = 40;

const DATA_DIR = process.env.RAYAN_DATA_DIR
  ? path.resolve(process.env.RAYAN_DATA_DIR)
  : path.resolve(__dirname, 'data');
const DEVICES_FILE = path.resolve(DATA_DIR, 'devices.json');
const SHARED_DRIVES_DIR = path.resolve(DATA_DIR, 'shared_drives');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const ALLOWED_SYSTEM_ACTIONS = new Set([
  'lock',
  'sleep',
  'restart',
  'shutdown',
  'task_manager',
  'mute_toggle',
  'volume_up',
  'volume_down',
  'play_pause',
  'screenshot',
  'android_back',
  'android_home',
  'android_recents',
  'android_power',
  'android_notifications',
]);

const ALLOWED_PLATFORMS = new Set([
  'android',
  'windows',
  'macos',
  'linux',
  'ios',
  'web',
]);

function sanitizePlatform(value: unknown): string {
  const s = typeof value === 'string' ? value.toLowerCase().trim() : 'web';
  return ALLOWED_PLATFORMS.has(s) ? s : 'web';
}

const ALLOWED_MOUSE_BUTTONS = new Set(['left', 'right', 'middle']);

interface SessionPermissions {
  allowScreenView: boolean;
  allowMouseKeyboard: boolean;
  allowClipboard: boolean;
  allowSystemActions: boolean;
  allowChat: boolean;
  allowFiles: boolean;
  allowAudio: boolean;
}

interface SecurityAuditEntry {
  id: string;
  timestamp: number;
  event: string;
  status: 'ok' | 'warn' | 'blocked';
  method?: 'temporary' | 'fixed' | 'host_token';
  actor?: string;
}

interface StoredDeviceRecord {
  deviceId: string;
  alias: string;
  hostTokenHash: string; // sha256 hex
  passwordSalt: string | null;
  passwordHash: string | null; // scrypt hex
  hasFixedPassword: boolean;
  fixedPasswordUpdatedAt: number | null;
  unattendedEnabled: boolean;
  allowTempPin: boolean;
  permissions: SessionPermissions;
  createdAt: number;
  audit: SecurityAuditEntry[];
}

interface PeerClient {
  peerId: string;
  role: 'host' | 'controller';
  label: string;
  joinedAt: number;
  isAgent: boolean;
  platform: string;
  formFactor: 'mobile' | 'desktop';
  authMethod: 'temporary' | 'fixed' | 'host_token';
  socket: WebSocket;
  isAlive: boolean;
}

interface RoomRecord {
  roomId: string;
  pinSalt: string;
  pinHash: Buffer;
  hostTokenHash: Buffer;
  createdAt: number;
  expiresAt: number;
  peers: Map<string, PeerClient>;
  permissions: SessionPermissions;
  allowTempPin: boolean;
  lastCursor: { x: number; y: number } | null;
  lastTelemetry: {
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
  } | null;
  screenSharing: boolean;
}

const DEFAULT_PERMISSIONS: SessionPermissions = {
  allowScreenView: true,
  allowMouseKeyboard: true,
  allowClipboard: true,
  allowSystemActions: true,
  allowChat: true,
  allowFiles: true,
  allowAudio: true,
};

const rooms = new Map<string, RoomRecord>();
const devices = new Map<string, StoredDeviceRecord>();
const failedAuthAttempts = new Map<string, { count: number; resetAt: number }>();

function loadDevicesFromDisk(): void {
  try {
    if (!fs.existsSync(DEVICES_FILE)) return;
    const raw = fs.readFileSync(DEVICES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (
        item &&
        typeof item.deviceId === 'string' &&
        /^\d{6,9}$/.test(item.deviceId) &&
        typeof item.hostTokenHash === 'string'
      ) {
        devices.set(item.deviceId, {
          deviceId: item.deviceId,
          alias: typeof item.alias === 'string' ? item.alias.slice(0, 64) : 'سیستم میزبان',
          hostTokenHash: item.hostTokenHash,
          passwordSalt: typeof item.passwordSalt === 'string' ? item.passwordSalt : null,
          passwordHash: typeof item.passwordHash === 'string' ? item.passwordHash : null,
          hasFixedPassword: item.hasFixedPassword === true && typeof item.passwordHash === 'string',
          fixedPasswordUpdatedAt:
            typeof item.fixedPasswordUpdatedAt === 'number' ? item.fixedPasswordUpdatedAt : null,
          unattendedEnabled: item.unattendedEnabled !== false,
          allowTempPin: item.allowTempPin !== false,
          permissions: sanitizePermissions(item.permissions),
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          audit: Array.isArray(item.audit) ? item.audit.slice(0, MAX_AUDIT_ENTRIES) : [],
        });
      }
    }
  } catch (err) {
    console.error('Could not load device store:', err);
  }
}

function saveDevicesToDisk(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const tmpFile = `${DEVICES_FILE}.${process.pid}.tmp`;
    const serialized = JSON.stringify(Array.from(devices.values()));
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, DEVICES_FILE);
  } catch (err) {
    console.error('Could not save device store:', err);
  }
}

function hashSecret(secret: string, salt: string): Buffer {
  return crypto.scryptSync(secret, salt, 32);
}

function hashTokenHex(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqualBuffer(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function normalizeId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\D/g, '').slice(0, 9);
}

function isValidRoomOrDeviceId(id: string): boolean {
  return /^\d{6,9}$/.test(id);
}

function generateUniqueDeviceId(): string {
  for (let i = 0; i < 60; i += 1) {
    const id = String(crypto.randomInt(100000000, 1000000000));
    if (!devices.has(id) && !rooms.has(id)) return id;
  }
  return String(Date.now()).slice(-9);
}

function generatePin(): string {
  return String(crypto.randomInt(1000, 10000));
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.slice(0, maxLen);
}

function sanitizePermissions(input: unknown): SessionPermissions {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_PERMISSIONS };
  }
  const obj = input as Record<string, unknown>;
  return {
    allowScreenView: obj.allowScreenView !== false,
    allowMouseKeyboard: obj.allowMouseKeyboard !== false,
    allowClipboard: obj.allowClipboard !== false,
    allowSystemActions: obj.allowSystemActions !== false,
    allowChat: obj.allowChat !== false,
    allowFiles: obj.allowFiles !== false,
    allowAudio: obj.allowAudio !== false,
  };
}

function ensureSharedWorkspace(): void {
  fs.mkdirSync(SHARED_DRIVES_DIR, { recursive: true, mode: 0o700 });
  const existing = fs.readdirSync(SHARED_DRIVES_DIR);
  if (existing.length === 0) {
    const docsDir = path.resolve(SHARED_DRIVES_DIR, 'Documents');
    const downloadsDir = path.resolve(SHARED_DRIVES_DIR, 'Downloads');
    const mediaDir = path.resolve(SHARED_DRIVES_DIR, 'Media');
    fs.mkdirSync(docsDir, { recursive: true });
    fs.mkdirSync(downloadsDir, { recursive: true });
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(
      path.resolve(docsDir, 'راهنمای_شروع.txt'),
      'این پوشه فضای فایل اشتراکی سرور رایان کنترل است.\nمی‌توانید فایل‌ها و پوشه‌ها را مرور، کپی، برش، جای‌گذاری، آپلود و دانلود کنید.\nبرای دسترسی به درایوهای اصلی ویندوز، مک یا لینوکس، عامل دسکتاپ را اجرا کنید.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.resolve(docsDir, 'گزارش_نمونه.csv'),
      'نام,وضعیت,تاریخ\nسرور مرکزی,فعال,1405/10/05\nسیستم دفتر,آماده,1405/10/05\n',
      'utf8',
    );
  }
}

function normalizeRelativeFilePath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!cleaned || cleaned === '.') return '';
  return cleaned;
}

function resolveSafeSharedPath(rawRelative: unknown): string | null {
  const rel = normalizeRelativeFilePath(rawRelative);
  const resolved = rel ? path.resolve(SHARED_DRIVES_DIR, rel) : SHARED_DRIVES_DIR;
  if (
    resolved !== SHARED_DRIVES_DIR &&
    !resolved.startsWith(SHARED_DRIVES_DIR + path.sep)
  ) {
    return null;
  }
  return resolved;
}

function toSafeRelativePath(absPath: string): string {
  if (absPath === SHARED_DRIVES_DIR) return '';
  return path.relative(SHARED_DRIVES_DIR, absPath).replace(/\\/g, '/');
}

function sanitizeBaseName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '');
  if (!trimmed || trimmed === '.' || trimmed === '..' || trimmed.length > 120) {
    return null;
  }
  return trimmed;
}

function getUniqueDestPath(destDir: string, fileName: string): string {
  let candidate = path.resolve(destDir, fileName);
  if (!fs.existsSync(candidate)) return candidate;
  const ext = path.extname(fileName);
  const base = ext ? fileName.slice(0, -ext.length) : fileName;
  for (let i = 1; i <= 99; i += 1) {
    const suffix = i === 1 ? ' (کپی)' : ` (کپی ${i})`;
    candidate = path.resolve(destDir, `${base}${suffix}${ext}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
  return path.resolve(destDir, `${base}-${Date.now()}${ext}`);
}

function addDeviceAudit(
  device: StoredDeviceRecord,
  entry: Omit<SecurityAuditEntry, 'id' | 'timestamp'>,
): void {
  const fullEntry: SecurityAuditEntry = {
    id: `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: Date.now(),
    ...entry,
  };
  device.audit = [fullEntry, ...device.audit].slice(0, MAX_AUDIT_ENTRIES);
}

function publicDeviceView(device: StoredDeviceRecord) {
  return {
    deviceId: device.deviceId,
    alias: device.alias,
    hasFixedPassword: device.hasFixedPassword,
    fixedPasswordUpdatedAt: device.fixedPasswordUpdatedAt,
    unattendedEnabled: device.unattendedEnabled,
    allowTempPin: device.allowTempPin,
    permissions: device.permissions,
    audit: device.audit.slice(0, 25),
  };
}

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function getRateKey(ip: string, roomId: string): string {
  return `${ip}:${roomId}`;
}

function isRateLimited(key: string): boolean {
  const entry = failedAuthAttempts.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedAuthAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_AUTH_ATTEMPTS;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = failedAuthAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAuthAttempts.set(key, { count: 1, resetAt: now + AUTH_LOCK_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function verifyDevicePassword(device: StoredDeviceRecord, password: string): boolean {
  if (!device.hasFixedPassword || !device.passwordSalt || !device.passwordHash || !password) {
    return false;
  }
  const computed = hashSecret(password, device.passwordSalt);
  const stored = Buffer.from(device.passwordHash, 'hex');
  return safeEqualBuffer(computed, stored);
}

function verifyDeviceHostToken(device: StoredDeviceRecord, hostToken: string): boolean {
  if (!hostToken) return false;
  return safeEqualHex(hashTokenHex(hostToken), device.hostTokenHash);
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(
  room: RoomRecord,
  payload: Record<string, unknown>,
  excludePeerId?: string,
  targetRole?: 'host' | 'controller',
): void {
  const serialized = JSON.stringify(payload);
  for (const peer of room.peers.values()) {
    if (excludePeerId && peer.peerId === excludePeerId) continue;
    if (targetRole && peer.role !== targetRole) continue;
    if (peer.socket.readyState === WebSocket.OPEN) {
      peer.socket.send(serialized);
    }
  }
}

function serializePeers(room: RoomRecord) {
  return Array.from(room.peers.values()).map((peer) => ({
    peerId: peer.peerId,
    role: peer.role,
    label: peer.label,
    joinedAt: peer.joinedAt,
    isAgent: peer.isAgent,
    platform: peer.platform,
    formFactor: peer.formFactor,
    authMethod: peer.authMethod,
  }));
}

function ensureRoomForDevice(device: StoredDeviceRecord): RoomRecord {
  const existing = rooms.get(device.deviceId);
  const now = Date.now();
  if (existing && now <= existing.expiresAt) {
    existing.permissions = { ...device.permissions };
    existing.allowTempPin = device.allowTempPin;
    existing.expiresAt = now + ROOM_TTL_MS;
    return existing;
  }
  const pin = generatePin();
  const pinSalt = crypto.randomBytes(16).toString('hex');
  const room: RoomRecord = {
    roomId: device.deviceId,
    pinSalt,
    pinHash: hashSecret(pin, pinSalt),
    hostTokenHash: Buffer.from(device.hostTokenHash, 'hex'),
    createdAt: now,
    expiresAt: now + ROOM_TTL_MS,
    peers: new Map(),
    permissions: { ...device.permissions },
    allowTempPin: device.allowTempPin,
    lastCursor: null,
    lastTelemetry: null,
    screenSharing: false,
  };
  rooms.set(device.deviceId, room);
  return room;
}

function buildPythonAgentScript(wsUrl: string, roomId: string): string {
  const safeRoom = isValidRoomOrDeviceId(roomId) ? roomId : '000000000';
  const safeWs = wsUrl.replace(/[^a-zA-Z0-9:/._-]/g, '');

  return `#!/usr/bin/env python3
"""
Rayan Control - Desktop Companion Agent
Controls your real OS mouse, keyboard, and streams live screen previews
and real hardware telemetry to the Rayan Control web console.

Supports BOTH temporary 4-digit PIN and your configured Permanent Fixed Password.

Install dependencies:
  pip install websockets pyautogui mss pillow psutil

Run:
  python rayan_agent_${safeRoom}.py --room ${safeRoom} --pin YOUR_FIXED_OR_TEMP_PASSWORD
"""

import argparse
import asyncio
import base64
import io
import json
import os
import platform
import shutil
import subprocess
import sys
import time

try:
    import websockets
    import pyautogui
    import mss
    from PIL import Image
    import psutil
except ImportError as exc:
    print(f"Missing dependency: {exc}")
    print("Install with: pip install websockets pyautogui mss pillow psutil")
    sys.exit(1)

pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0

DEFAULT_WS_URL = "${safeWs}"


def run_system_action(action: str) -> str:
    system = platform.system().lower()
    if action == "lock":
        if system == "windows":
            subprocess.Popen(["rundll32.exe", "user32.dll,LockWorkStation"])
        elif system == "darwin":
            subprocess.Popen(["pmset", "displaysleepnow"])
        else:
            subprocess.Popen(["loginctl", "lock-session"])
        return "lock executed"
    if action == "mute_toggle":
        pyautogui.press("volumemute")
        return "mute toggled"
    if action == "volume_up":
        pyautogui.press("volumeup")
        return "volume up"
    if action == "volume_down":
        pyautogui.press("volumedown")
        return "volume down"
    if action == "play_pause":
        pyautogui.press("playpause")
        return "play/pause toggled"
    if action == "task_manager":
        if system == "windows":
            pyautogui.hotkey("ctrl", "shift", "esc")
        elif system == "darwin":
            subprocess.Popen(["open", "-a", "Activity Monitor"])
        else:
            subprocess.Popen(["gnome-system-monitor"])
        return "task manager requested"
    if action == "sleep":
        if system == "windows":
            subprocess.Popen(["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"])
        elif system == "darwin":
            subprocess.Popen(["pmset", "sleepnow"])
        else:
            subprocess.Popen(["systemctl", "suspend"])
        return "sleep requested"
    return f"action skipped: {action}"


def map_key(key: str) -> str:
    mapping = {
        "Enter": "enter",
        "Escape": "esc",
        "Backspace": "backspace",
        "Tab": "tab",
        "Space": "space",
        " ": "space",
        "ArrowUp": "up",
        "ArrowDown": "down",
        "ArrowLeft": "left",
        "ArrowRight": "right",
        "Delete": "delete",
        "Home": "home",
        "End": "end",
        "PageUp": "pageup",
        "PageDown": "pagedown",
        "Control": "ctrl",
        "Alt": "alt",
        "Shift": "shift",
        "Meta": "win" if platform.system().lower() == "windows" else "command",
        "PrintScreen": "printscreen",
    }
    return mapping.get(key, key.lower())


def handle_input_event(msg: dict, screen_w: int, screen_h: int) -> None:
    msg_type = msg.get("type")
    if msg_type == "mouse:move":
        x = max(0.0, min(1.0, float(msg.get("x", 0.5))))
        y = max(0.0, min(1.0, float(msg.get("y", 0.5))))
        pyautogui.moveTo(int(x * screen_w), int(y * screen_h))
    elif msg_type == "mouse:move-rel":
        dx = float(msg.get("dx", 0))
        dy = float(msg.get("dy", 0))
        pyautogui.moveRel(dx, dy)
    elif msg_type == "mouse:click":
        btn = msg.get("button", "left")
        if btn in ("left", "right", "middle"):
            x = msg.get("x")
            y = msg.get("y")
            if x is not None and y is not None:
                px = int(max(0.0, min(1.0, float(x))) * screen_w)
                py = int(max(0.0, min(1.0, float(y))) * screen_h)
                pyautogui.click(x=px, y=py, button=btn)
            else:
                pyautogui.click(button=btn)
    elif msg_type == "mouse:dblclick":
        x = msg.get("x")
        y = msg.get("y")
        if x is not None and y is not None:
            px = int(max(0.0, min(1.0, float(x))) * screen_w)
            py = int(max(0.0, min(1.0, float(y))) * screen_h)
            pyautogui.doubleClick(x=px, y=py)
        else:
            pyautogui.doubleClick()
    elif msg_type == "mouse:down":
        btn = msg.get("button", "left")
        if btn in ("left", "right", "middle"):
            pyautogui.mouseDown(button=btn)
    elif msg_type == "mouse:up":
        btn = msg.get("button", "left")
        if btn in ("left", "right", "middle"):
            pyautogui.mouseUp(button=btn)
    elif msg_type == "mouse:scroll":
        dy = int(float(msg.get("dy", 0)))
        if dy != 0:
            pyautogui.scroll(dy)
    elif msg_type == "key:press":
        key = msg.get("key", "")
        mods = msg.get("modifiers", [])
        mapped_mods = [map_key(m) for m in mods if isinstance(m, str)]
        mapped_key = map_key(key)
        if mapped_mods:
            pyautogui.hotkey(*mapped_mods, mapped_key)
        else:
            pyautogui.press(mapped_key)
    elif msg_type == "key:type":
        text = str(msg.get("text", ""))
        if text:
            pyautogui.write(text, interval=0.01)
    elif msg_type == "system:action":
        action = str(msg.get("action", ""))
        result = run_system_action(action)
        print(f"[system] {result}")


async def telemetry_and_frames(ws, sct, monitor, fps: float):
    interval = 1.0 / max(1.0, min(fps, 8.0))
    last_telemetry = 0.0
    while True:
        now = time.time()
        if now - last_telemetry >= 2.0:
            vm = psutil.virtual_memory()
            disk = psutil.disk_usage(os.path.abspath(os.sep))
            payload = {
                "type": "host:telemetry",
                "hostname": platform.node() or "Desktop",
                "os": f"{platform.system()} {platform.release()}",
                "cpuPercent": round(psutil.cpu_percent(interval=None), 1),
                "memoryPercent": round(vm.percent, 1),
                "memoryUsedGb": round((vm.total - vm.available) / (1024 ** 3), 1),
                "memoryTotalGb": round(vm.total / (1024 ** 3), 1),
                "diskPercent": round(disk.percent, 1),
                "screenWidth": int(monitor["width"]),
                "screenHeight": int(monitor["height"]),
            }
            await ws.send(json.dumps(payload))
            last_telemetry = now

        shot = sct.grab(monitor)
        img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
        img.thumbnail((1280, 720))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=55)
        encoded = base64.b64encode(buf.getvalue()).decode("ascii")
        frame_url = f"data:image/jpeg;base64,{encoded}"
        if len(frame_url) < 480000:
            await ws.send(json.dumps({"type": "host:frame", "dataUrl": frame_url}))

        await asyncio.sleep(interval)


def list_os_drives() -> list:
    drives = []
    system = platform.system().lower()
    if system == "windows":
        import string
        for letter in string.ascii_uppercase:
            root = f"{letter}:\\\\"
            if os.path.exists(root):
                try:
                    usage = shutil.disk_usage(root)
                    drives.append({"id": letter, "label": f"Drive {letter}:", "path": root, "totalBytes": usage.total, "freeBytes": usage.free, "source": "agent"})
                except OSError:
                    drives.append({"id": letter, "label": f"Drive {letter}:", "path": root, "source": "agent"})
    else:
        for root in ("/", os.path.expanduser("~")):
            if os.path.exists(root):
                try:
                    usage = shutil.disk_usage(root)
                    drives.append({"id": root, "label": "Home" if root != "/" else "Root (/)", "path": root, "totalBytes": usage.total, "freeBytes": usage.free, "source": "agent"})
                except OSError:
                    drives.append({"id": root, "label": root, "path": root, "source": "agent"})
    return drives


async def handle_fs_event(ws, msg: dict) -> bool:
    msg_type = msg.get("type", "")
    if not msg_type.startswith("fs:"):
        return False
    try:
        if msg_type == "fs:drives-req":
            await ws.send(json.dumps({"type": "fs:drives", "drives": list_os_drives()}))
        elif msg_type == "fs:list-req":
            target = str(msg.get("path") or os.path.expanduser("~"))
            entries = []
            if os.path.isdir(target):
                for name in sorted(os.listdir(target))[:250]:
                    full = os.path.join(target, name)
                    try:
                        st = os.stat(full)
                        is_dir = os.path.isdir(full)
                        entries.append({
                            "name": name,
                            "path": full,
                            "type": "directory" if is_dir else "file",
                            "sizeBytes": 0 if is_dir else st.st_size,
                            "modifiedAt": int(st.st_mtime * 1000),
                            "ext": "" if is_dir else os.path.splitext(name)[1].lower(),
                        })
                    except OSError:
                        continue
            await ws.send(json.dumps({"type": "fs:list", "currentPath": target, "entries": entries}))
        elif msg_type == "fs:mkdir-req":
            parent = str(msg.get("parentPath") or "")
            name = str(msg.get("name") or "").strip()
            if parent and name:
                os.makedirs(os.path.join(parent, name), exist_ok=True)
            await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "mkdir"}))
        elif msg_type == "fs:rename-req":
            src = str(msg.get("path") or "")
            new_name = str(msg.get("newName") or "").strip()
            if src and new_name:
                os.rename(src, os.path.join(os.path.dirname(src), new_name))
            await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "rename"}))
        elif msg_type == "fs:paste-req":
            mode = msg.get("mode", "copy")
            dest_dir = str(msg.get("destination") or "")
            paths = msg.get("paths") or []
            for src in paths:
                if not isinstance(src, str) or not os.path.exists(src):
                    continue
                target = os.path.join(dest_dir, os.path.basename(src))
                if mode == "cut":
                    shutil.move(src, target)
                elif os.path.isdir(src):
                    shutil.copytree(src, target, dirs_exist_ok=True)
                else:
                    shutil.copy2(src, target)
            await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "paste"}))
        elif msg_type == "fs:delete-req":
            src = str(msg.get("path") or "")
            if os.path.isdir(src):
                shutil.rmtree(src)
            elif os.path.isfile(src):
                os.remove(src)
            await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "delete"}))
    except Exception as exc:
        await ws.send(json.dumps({"type": "fs:result", "ok": False, "error": str(exc)}))
    return True


async def run_agent(ws_url: str, room_id: str, pin: str, host_token: str, fps: float):
    screen_w, screen_h = pyautogui.size()
    print(f"Connecting to {ws_url} (ID {room_id})...")
    async with websockets.connect(ws_url, max_size=1024 * 1024) as ws:
        os_name = platform.system().lower()
        plat_tag = "windows" if "win" in os_name else "macos" if "darwin" in os_name else "linux"
        join_payload = {
            "type": "room:join",
            "roomId": room_id,
            "role": "host",
            "label": platform.node() or "Desktop Agent",
            "isAgent": True,
            "platform": plat_tag,
            "formFactor": "desktop",
        }
        if host_token:
            join_payload["hostToken"] = host_token
        else:
            join_payload["pin"] = pin

        await ws.send(json.dumps(join_payload))
        ack = json.loads(await ws.recv())
        if ack.get("type") == "error":
            print(f"Connection rejected: {ack.get('message')}")
            return
        print(f"Connected as Desktop Host ({screen_w}x{screen_h}). Press Ctrl+C to stop.")

        with mss.mss() as sct:
            monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
            sender = asyncio.create_task(telemetry_and_frames(ws, sct, monitor, fps))
            try:
                async for raw in ws:
                    msg = json.loads(raw)
                    if not await handle_fs_event(ws, msg):
                        handle_input_event(msg, screen_w, screen_h)
            finally:
                sender.cancel()


def main():
    parser = argparse.ArgumentParser(description="Rayan Control Desktop Agent")
    parser.add_argument("--url", default=DEFAULT_WS_URL, help="WebSocket server URL")
    parser.add_argument("--room", default="${safeRoom}", help="Device or Session ID (6-9 digits)")
    parser.add_argument("--pin", default="", help="Temporary PIN or Permanent Fixed Password")
    parser.add_argument("--token", default="", help="Optional host token from web UI")
    parser.add_argument("--fps", type=float, default=3.0, help="Screen preview FPS (1-8)")
    args = parser.parse_args()

    if not args.pin and not args.token:
        args.pin = input("Enter Temporary PIN or Fixed Password: ").strip()

    try:
        asyncio.run(run_agent(args.url, args.room, args.pin, args.token, args.fps))
    except KeyboardInterrupt:
        print("\\nAgent stopped.")


if __name__ == "__main__":
    main()
`;
}

// Load persisted host device registrations (salted scrypt hashes only)
loadDevicesFromDisk();
ensureSharedWorkspace();

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    if (now > room.expiresAt || (room.peers.size === 0 && now - room.createdAt > 15 * 60 * 1000)) {
      for (const peer of room.peers.values()) {
        peer.socket.close(1000, 'Room expired');
      }
      rooms.delete(roomId);
    }
  }
  for (const [key, entry] of failedAuthAttempts.entries()) {
    if (now > entry.resetAt) {
      failedAuthAttempts.delete(key);
    }
  }
}, 5 * 60 * 1000);
cleanupTimer.unref();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const smallJsonParser = express.json({ limit: '64kb' });
  app.use((req, res, next) => {
    if (req.path === '/api/files/upload') {
      next();
      return;
    }
    smallJsonParser(req, res, next);
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activeRooms: rooms.size, registeredDevices: devices.size });
  });

  app.get('/api/host-info', (_req, res) => {
    const cpus = os.cpus();
    res.json({
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
      cpuCount: cpus.length,
      cpuModel: cpus[0]?.model ?? 'Unknown',
      totalMemBytes: os.totalmem(),
      freeMemBytes: os.freemem(),
      uptimeSeconds: Math.floor(os.uptime()),
      nodeVersion: process.version,
    });
  });

  // Confined Server Shared Drives & File Manager APIs (strict path traversal guard)
  app.get('/api/files/drives', (_req, res) => {
    try {
      ensureSharedWorkspace();
      const topEntries = fs.readdirSync(SHARED_DRIVES_DIR, { withFileTypes: true });
      const drives = [
        {
          id: 'workspace-root',
          label: 'درایو اشتراکی سرور (Root)',
          path: '',
          source: 'workspace',
        },
        ...topEntries
          .filter((e) => e.isDirectory())
          .map((e) => ({
            id: `folder-${e.name}`,
            label: e.name,
            path: e.name,
            source: 'workspace',
          })),
      ];
      res.json({ drives });
    } catch {
      res.status(500).json({ error: 'خطا در خواندن فهرست درایوها.' });
    }
  });

  app.get('/api/files/list', (req, res) => {
    const safePath = resolveSafeSharedPath(req.query.path);
    if (!safePath) {
      res.status(400).json({ error: 'مسیر درخواستی مجاز نیست.' });
      return;
    }
    try {
      if (!fs.existsSync(safePath) || !fs.statSync(safePath).isDirectory()) {
        res.status(404).json({ error: 'پوشه یافت نشد.' });
        return;
      }
      const rawEntries = fs.readdirSync(safePath, { withFileTypes: true });
      const entries = rawEntries
        .filter((e) => !e.name.startsWith('.'))
        .map((e) => {
          const full = path.resolve(safePath, e.name);
          const stat = fs.statSync(full);
          return {
            name: e.name,
            path: toSafeRelativePath(full),
            type: e.isDirectory() ? 'directory' : 'file',
            sizeBytes: e.isDirectory() ? 0 : stat.size,
            modifiedAt: Math.floor(stat.mtimeMs),
            ext: e.isDirectory() ? '' : path.extname(e.name).toLowerCase(),
          };
        })
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
          return a.name.localeCompare(b.name, 'fa');
        });
      res.json({
        currentPath: toSafeRelativePath(safePath),
        entries,
      });
    } catch {
      res.status(500).json({ error: 'خطا در خواندن محتوای پوشه.' });
    }
  });

  app.post('/api/files/mkdir', (req, res) => {
    const parentPath = resolveSafeSharedPath(req.body?.parentPath);
    const folderName = sanitizeBaseName(req.body?.name);
    if (!parentPath || !folderName) {
      res.status(400).json({ error: 'نام پوشه یا مسیر مقصد نامعتبر است.' });
      return;
    }
    const target = path.resolve(parentPath, folderName);
    if (!target.startsWith(SHARED_DRIVES_DIR + path.sep)) {
      res.status(400).json({ error: 'مسیر خارج از محدوده مجاز است.' });
      return;
    }
    try {
      if (fs.existsSync(target)) {
        res.status(409).json({ error: 'پوشه‌ای با این نام از قبل وجود دارد.' });
        return;
      }
      fs.mkdirSync(target, { recursive: true });
      res.status(201).json({ ok: true, path: toSafeRelativePath(target) });
    } catch {
      res.status(500).json({ error: 'ایجاد پوشه انجام نشد.' });
    }
  });

  app.post('/api/files/rename', (req, res) => {
    const itemPath = resolveSafeSharedPath(req.body?.path);
    const newName = sanitizeBaseName(req.body?.newName);
    if (!itemPath || itemPath === SHARED_DRIVES_DIR || !newName) {
      res.status(400).json({ error: 'مسیر یا نام جدید نامعتبر است.' });
      return;
    }
    const dest = path.resolve(path.dirname(itemPath), newName);
    if (!dest.startsWith(SHARED_DRIVES_DIR + path.sep)) {
      res.status(400).json({ error: 'مسیر مقصد نامعتبر است.' });
      return;
    }
    try {
      if (!fs.existsSync(itemPath)) {
        res.status(404).json({ error: 'فایل یا پوشه یافت نشد.' });
        return;
      }
      if (fs.existsSync(dest)) {
        res.status(409).json({ error: 'مورد دیگری با این نام وجود دارد.' });
        return;
      }
      fs.renameSync(itemPath, dest);
      res.json({ ok: true, path: toSafeRelativePath(dest) });
    } catch {
      res.status(500).json({ error: 'تغییر نام انجام نشد.' });
    }
  });

  app.post('/api/files/paste', (req, res) => {
    const mode = req.body?.mode === 'cut' ? 'cut' : 'copy';
    const destDir = resolveSafeSharedPath(req.body?.destination);
    const rawPaths = Array.isArray(req.body?.paths) ? req.body.paths.slice(0, 30) : [];
    if (!destDir || !fs.existsSync(destDir) || !fs.statSync(destDir).isDirectory()) {
      res.status(400).json({ error: 'پوشه مقصد نامعتبر است.' });
      return;
    }
    if (rawPaths.length === 0) {
      res.status(400).json({ error: 'هیچ فایل یا پوشه‌ای برای جای‌گذاری انتخاب نشده است.' });
      return;
    }

    let processed = 0;
    try {
      for (const raw of rawPaths) {
        const src = resolveSafeSharedPath(raw);
        if (!src || src === SHARED_DRIVES_DIR || !fs.existsSync(src)) continue;
        // Prevent copying/moving a folder inside itself
        if (destDir === src || destDir.startsWith(src + path.sep)) continue;
        const baseName = path.basename(src);
        const destTarget = mode === 'copy'
          ? getUniqueDestPath(destDir, baseName)
          : path.resolve(destDir, baseName);
        if (!destTarget.startsWith(SHARED_DRIVES_DIR + path.sep)) continue;

        if (mode === 'copy') {
          fs.cpSync(src, destTarget, { recursive: true, force: false });
        } else {
          if (src === destTarget) continue;
          const finalMoveTarget = fs.existsSync(destTarget)
            ? getUniqueDestPath(destDir, baseName)
            : destTarget;
          fs.renameSync(src, finalMoveTarget);
        }
        processed += 1;
      }
      res.json({ ok: true, processed, mode });
    } catch {
      res.status(500).json({ error: 'عملیات جای‌گذاری (Paste) با خطا مواجه شد.' });
    }
  });

  app.delete('/api/files/item', (req, res) => {
    const itemPath = resolveSafeSharedPath(req.query.path);
    if (!itemPath || itemPath === SHARED_DRIVES_DIR) {
      res.status(400).json({ error: 'حذف این مسیر مجاز نیست.' });
      return;
    }
    try {
      if (!fs.existsSync(itemPath)) {
        res.status(404).json({ error: 'فایل یا پوشه یافت نشد.' });
        return;
      }
      fs.rmSync(itemPath, { recursive: true, force: false });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'حذف مورد انجام نشد.' });
    }
  });

  app.post('/api/files/upload', express.json({ limit: '8mb' }), (req, res) => {
    const destDir = resolveSafeSharedPath(req.body?.destination);
    const fileName = sanitizeBaseName(req.body?.name);
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';
    if (!destDir || !fileName || !dataBase64) {
      res.status(400).json({ error: 'اطلاعات فایل ارسالی نامعتبر است.' });
      return;
    }
    try {
      const buffer = Buffer.from(dataBase64, 'base64');
      if (buffer.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'حجم فایل بیش از حد مجاز (۵ مگابایت) است.' });
        return;
      }
      const target = getUniqueDestPath(destDir, fileName);
      if (!target.startsWith(SHARED_DRIVES_DIR + path.sep)) {
        res.status(400).json({ error: 'مسیر مقصد نامعتبر است.' });
        return;
      }
      fs.writeFileSync(target, buffer);
      res.status(201).json({ ok: true, path: toSafeRelativePath(target), name: path.basename(target) });
    } catch {
      res.status(500).json({ error: 'آپلود فایل انجام نشد.' });
    }
  });

  app.get('/api/files/download', (req, res) => {
    const filePath = resolveSafeSharedPath(req.query.path);
    if (!filePath || filePath === SHARED_DRIVES_DIR) {
      res.status(400).json({ error: 'مسیر فایل نامعتبر است.' });
      return;
    }
    try {
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.status(404).json({ error: 'فایل یافت نشد.' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.download(filePath, path.basename(filePath));
    } catch {
      res.status(500).json({ error: 'دانلود فایل انجام نشد.' });
    }
  });

  // Register or sync persistent host device identity (never stores plaintext password)
  app.post('/api/devices/register', (req, res) => {
    const requestedId = normalizeId(req.body?.deviceId);
    const requestedToken = sanitizeText(req.body?.hostToken, 128);
    const alias = sanitizeText(req.body?.alias, 48).trim() || 'رایانه من';

    if (requestedId && isValidRoomOrDeviceId(requestedId) && requestedToken) {
      const existing = devices.get(requestedId);
      if (existing && verifyDeviceHostToken(existing, requestedToken)) {
        res.json({ ...publicDeviceView(existing), hostToken: requestedToken });
        return;
      }
    }

    if (devices.size >= MAX_DEVICES) {
      res.status(503).json({ error: 'حداکثر ظرفیت ثبت دستگاه‌های میزبان پر شده است.' });
      return;
    }

    const deviceId = generateUniqueDeviceId();
    const hostToken = crypto.randomBytes(24).toString('hex');
    const record: StoredDeviceRecord = {
      deviceId,
      alias,
      hostTokenHash: hashTokenHex(hostToken),
      passwordSalt: null,
      passwordHash: null,
      hasFixedPassword: false,
      fixedPasswordUpdatedAt: null,
      unattendedEnabled: false,
      allowTempPin: true,
      permissions: { ...DEFAULT_PERMISSIONS },
      createdAt: Date.now(),
      audit: [
        {
          id: `${Date.now()}-init`,
          timestamp: Date.now(),
          event: 'شناسه دائمی دستگاه صادر شد',
          status: 'ok',
        },
      ],
    };

    devices.set(deviceId, record);
    saveDevicesToDisk();
    res.status(201).json({ ...publicDeviceView(record), hostToken });
  });

  // Set or update permanent fixed password (strictly salted scrypt hash on disk)
  app.post('/api/devices/set-password', (req, res) => {
    const deviceId = normalizeId(req.body?.deviceId);
    const hostToken = sanitizeText(req.body?.hostToken, 128);
    const password = sanitizeText(req.body?.password, 128);
    const alias = sanitizeText(req.body?.alias, 48).trim();
    const unattendedEnabled = req.body?.unattendedEnabled !== false;

    const device = devices.get(deviceId);
    if (!device || !verifyDeviceHostToken(device, hostToken)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز برای تغییر رمز ثابت این دستگاه.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'رمز ثابت باید حداقل ۶ نویسه باشد.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashSecret(password, salt).toString('hex');
    device.passwordSalt = salt;
    device.passwordHash = hash;
    device.hasFixedPassword = true;
    device.fixedPasswordUpdatedAt = Date.now();
    device.unattendedEnabled = unattendedEnabled;
    if (alias) device.alias = alias;

    addDeviceAudit(device, {
      event: 'رمز ثابت دسترسی بدون حضور ذخیره/به‌روزرسانی شد',
      status: 'ok',
      method: 'fixed',
    });
    saveDevicesToDisk();

    res.json(publicDeviceView(device));
  });

  // Remove permanent fixed password
  app.post('/api/devices/remove-password', (req, res) => {
    const deviceId = normalizeId(req.body?.deviceId);
    const hostToken = sanitizeText(req.body?.hostToken, 128);

    const device = devices.get(deviceId);
    if (!device || !verifyDeviceHostToken(device, hostToken)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز برای حذف رمز ثابت.' });
      return;
    }

    device.passwordSalt = null;
    device.passwordHash = null;
    device.hasFixedPassword = false;
    device.fixedPasswordUpdatedAt = null;
    device.unattendedEnabled = false;
    device.allowTempPin = true;

    addDeviceAudit(device, {
      event: 'رمز ثابت حذف شد و دسترسی فقط با رمز یک‌بارمصرف مجاز است',
      status: 'warn',
    });
    saveDevicesToDisk();

    res.json(publicDeviceView(device));
  });

  // Update security settings & granular permissions (broadcast live to active room!)
  app.post('/api/devices/update-settings', (req, res) => {
    const deviceId = normalizeId(req.body?.deviceId);
    const hostToken = sanitizeText(req.body?.hostToken, 128);

    const device = devices.get(deviceId);
    if (!device || !verifyDeviceHostToken(device, hostToken)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز برای تغییر تنظیمات امنیتی.' });
      return;
    }

    if (typeof req.body?.alias === 'string' && req.body.alias.trim()) {
      device.alias = sanitizeText(req.body.alias.trim(), 48);
    }
    if (typeof req.body?.unattendedEnabled === 'boolean') {
      device.unattendedEnabled = device.hasFixedPassword ? req.body.unattendedEnabled : false;
    }
    if (typeof req.body?.allowTempPin === 'boolean') {
      // Ensure at least one auth method stays usable
      if (!req.body.allowTempPin && !(device.hasFixedPassword && device.unattendedEnabled)) {
        res.status(400).json({
          error: 'برای غیرفعال کردن رمز یک‌بارمصرف، ابتدا باید رمز ثابت فعال باشد.',
        });
        return;
      }
      device.allowTempPin = req.body.allowTempPin;
    }
    if (req.body?.permissions && typeof req.body.permissions === 'object') {
      device.permissions = sanitizePermissions(req.body.permissions);
    }

    addDeviceAudit(device, {
      event: 'تنظیمات و مجوزهای دسترسی به‌روزرسانی شد',
      status: 'ok',
    });
    saveDevicesToDisk();

    // Propagate live to active room
    const activeRoom = rooms.get(deviceId);
    if (activeRoom) {
      activeRoom.permissions = { ...device.permissions };
      activeRoom.allowTempPin = device.allowTempPin;
      broadcastToRoom(activeRoom, {
        type: 'permissions:updated',
        permissions: activeRoom.permissions,
        allowTempPin: activeRoom.allowTempPin,
      });
    }

    res.json(publicDeviceView(device));
  });

  // Start hosting session using the device's persistent 9-digit ID (preferred)
  app.post('/api/rooms/create', (req, res) => {
    if (rooms.size >= MAX_ROOMS) {
      res.status(503).json({ error: 'حداکثر ظرفیت نشست‌های هم‌زمان پر شده است.' });
      return;
    }

    const reqDeviceId = normalizeId(req.body?.deviceId);
    const reqHostToken = sanitizeText(req.body?.hostToken, 128);
    const device = reqDeviceId ? devices.get(reqDeviceId) : undefined;

    if (device && verifyDeviceHostToken(device, reqHostToken)) {
      const room = ensureRoomForDevice(device);
      const pin = generatePin();
      const pinSalt = crypto.randomBytes(16).toString('hex');
      room.pinSalt = pinSalt;
      room.pinHash = hashSecret(pin, pinSalt);
      room.permissions = { ...device.permissions };
      room.allowTempPin = device.allowTempPin;
      room.expiresAt = Date.now() + ROOM_TTL_MS;

      res.status(201).json({
        roomId: device.deviceId,
        pin,
        hostToken: reqHostToken,
        expiresAt: room.expiresAt,
        hasFixedPassword: device.hasFixedPassword,
        unattendedEnabled: device.unattendedEnabled,
        allowTempPin: device.allowTempPin,
        permissions: room.permissions,
      });
      return;
    }

    // Fallback ephemeral 6-digit room
    const roomId = String(crypto.randomInt(100000, 1000000));
    const pin = generatePin();
    const pinSalt = crypto.randomBytes(16).toString('hex');
    const hostToken = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    const expiresAt = now + ROOM_TTL_MS;

    rooms.set(roomId, {
      roomId,
      pinSalt,
      pinHash: hashSecret(pin, pinSalt),
      hostTokenHash: Buffer.from(hashTokenHex(hostToken), 'hex'),
      createdAt: now,
      expiresAt,
      peers: new Map(),
      permissions: { ...DEFAULT_PERMISSIONS },
      allowTempPin: true,
      lastCursor: null,
      lastTelemetry: null,
      screenSharing: false,
    });

    res.status(201).json({
      roomId,
      pin,
      hostToken,
      expiresAt,
      hasFixedPassword: false,
      unattendedEnabled: false,
      allowTempPin: true,
      permissions: { ...DEFAULT_PERMISSIONS },
    });
  });

  app.post('/api/rooms/rotate-pin', (req, res) => {
    const roomId = normalizeId(req.body?.roomId);
    const hostToken = sanitizeText(req.body?.hostToken, 128);
    if (!isValidRoomOrDeviceId(roomId) || !hostToken) {
      res.status(400).json({ error: 'شناسه نشست یا توکن میزبان نامعتبر است.' });
      return;
    }
    const room = rooms.get(roomId);
    if (!room || Date.now() > room.expiresAt) {
      res.status(404).json({ error: 'نشست یافت نشد یا منقضی شده است.' });
      return;
    }
    if (!safeEqualBuffer(Buffer.from(hashTokenHex(hostToken), 'hex'), room.hostTokenHash)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز برای تغییر رمز یک‌بارمصرف.' });
      return;
    }
    const newPin = generatePin();
    const newSalt = crypto.randomBytes(16).toString('hex');
    room.pinSalt = newSalt;
    room.pinHash = hashSecret(newPin, newSalt);
    const device = devices.get(roomId);
    if (device) {
      addDeviceAudit(device, { event: 'رمز یک‌بارمصرف نشست تجدید شد', status: 'ok' });
      saveDevicesToDisk();
    }
    res.json({ roomId, pin: newPin, expiresAt: room.expiresAt });
  });

  app.get('/api/rooms/:roomId/status', (req, res) => {
    const roomId = normalizeId(req.params.roomId);
    if (!isValidRoomOrDeviceId(roomId)) {
      res.status(400).json({ error: 'شناسه نشست باید بین ۶ تا ۹ رقم باشد.' });
      return;
    }
    const device = devices.get(roomId);
    const room = rooms.get(roomId);
    const active = Boolean(room && Date.now() <= room.expiresAt);
    let hasHost = false;
    let controllerCount = 0;
    if (active && room) {
      for (const peer of room.peers.values()) {
        if (peer.role === 'host') hasHost = true;
        else controllerCount += 1;
      }
    }
    res.json({
      exists: active || Boolean(device && device.hasFixedPassword && device.unattendedEnabled),
      hasHost,
      controllerCount,
      screenSharing: active && room ? room.screenSharing : false,
      acceptsFixedPassword: Boolean(device && device.hasFixedPassword && device.unattendedEnabled),
      acceptsTempPin: active && room ? room.allowTempPin : false,
    });
  });

  app.get('/api/agent-script', (req, res) => {
    const rawRoom = normalizeId(req.query.roomId);
    const roomId = isValidRoomOrDeviceId(rawRoom) ? rawRoom : '000000000';
    const proto =
      req.headers['x-forwarded-proto'] === 'https' || req.protocol === 'https' ? 'wss' : 'ws';
    const hostHeader = sanitizeText(req.headers['x-forwarded-host'] || req.headers.host, 128);
    const wsUrl = hostHeader ? `${proto}://${hostHeader}/ws` : `ws://localhost:${activePort}/ws`;

    const script = buildPythonAgentScript(wsUrl, roomId);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rayan_agent_${roomId}.py"`);
    res.send(script);
  });

  app.get('/api/windows-launcher', (req, res) => {
    const rawRoom = normalizeId(req.query.roomId);
    const roomId = isValidRoomOrDeviceId(rawRoom) ? rawRoom : '000000000';
    const proto =
      req.headers['x-forwarded-proto'] === 'https' || req.protocol === 'https' ? 'https' : 'http';
    const rawHost = sanitizeText(req.headers['x-forwarded-host'] || req.headers.host, 128);
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : `localhost:${activePort}`;
    const baseUrl = `${proto}://${safeHost}`;
    const batLines = [
      '@echo off',
      'chcp 65001 >nul',
      'title Rayan Control - Windows Host Agent',
      'echo ===========================================',
      `echo   Rayan Control Windows Agent (ID: ${roomId})`,
      'echo ===========================================',
      'where python >nul 2>nul',
      'if errorlevel 1 (',
      '  echo Python 3.9+ not found. Please install from python.org',
      '  pause',
      '  exit /b 1',
      ')',
      'echo [1/3] Installing required packages...',
      'python -m pip install --quiet --upgrade websockets pyautogui mss pillow psutil',
      `echo [2/3] Downloading agent for Room ${roomId}...`,
      `powershell -Command "Invoke-WebRequest -Uri '${baseUrl}/api/agent-script?roomId=${roomId}' -OutFile 'rayan_agent_${roomId}.py'"`,
      'set /p RAYAN_PIN=Enter your Fixed Password or Temporary PIN: ',
      `echo [3/3] Connecting to Rayan Control Room ${roomId}...`,
      `python rayan_agent_${roomId}.py --room ${roomId} --pin "%RAYAN_PIN%"`,
      'pause',
    ].join('\r\n');
    res.setHeader('Content-Type', 'application/x-bat; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rayan_windows_${roomId}.bat"`);
    res.send(batLines);
  });

  app.get('/api/android-script', (req, res) => {
    const rawRoom = normalizeId(req.query.roomId);
    const roomId = isValidRoomOrDeviceId(rawRoom) ? rawRoom : '000000000';
    const proto =
      req.headers['x-forwarded-proto'] === 'https' || req.protocol === 'https' ? 'wss' : 'ws';
    const hostHeader = sanitizeText(req.headers['x-forwarded-host'] || req.headers.host, 128);
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(hostHeader) ? hostHeader : `localhost:${activePort}`;
    const wsUrl = `${proto}://${safeHost}/ws`;
    const androidScript = `#!/usr/bin/env python3
"""
Rayan Control - Android ADB Companion Bridge (ID: ${roomId})
Enables Windows->Android and Android->Android full touch, screen, keys & /sdcard file control.
Works from Windows/PC via USB/Wireless ADB, or directly on Android via Termux + Wireless ADB.

Install: pip install websockets pillow
Usage:   python rayan_android_adb_${roomId}.py --room ${roomId} --pin YOUR_PASSWORD_OR_PIN
"""
import argparse
import asyncio
import base64
import io
import json
import os
import re
import subprocess
import sys
import time
from typing import List

import websockets
from PIL import Image

ANDROID_KEYCODES = {
    "Enter": "66",
    "Backspace": "67",
    "Escape": "4",
    "Tab": "61",
    "Space": "62",
    "ArrowUp": "19",
    "ArrowDown": "20",
    "ArrowLeft": "21",
    "ArrowRight": "22",
    "Delete": "112",
    "Home": "122",
    "End": "123",
}

ACTION_KEYCODES = {
    "android_back": "4",
    "android_home": "3",
    "android_recents": "187",
    "android_power": "26",
    "lock": "26",
    "mute_toggle": "164",
    "volume_up": "24",
    "volume_down": "25",
    "play_pause": "85",
}


def adb_run(args: List[str], binary: bool = False):
    cmd = ["adb", *args]
    return subprocess.run(cmd, capture_output=True, text=not binary, timeout=8)


def get_screen_size():
    res = adb_run(["shell", "wm", "size"])
    m = re.search(r"(\\d+)x(\\d+)", res.stdout or "")
    if m:
        return int(m.group(1)), int(m.group(2))
    return 1080, 2400


def safe_android_path(p: str) -> str:
    raw = str(p or "/sdcard").replace("\\\\", "/")
    if not raw.startswith("/sdcard"):
        return "/sdcard"
    parts = [seg for seg in raw.split("/") if seg and seg not in (".", "..")]
    return "/" + "/".join(parts) if parts else "/sdcard"


def list_android_dir(target: str):
    safe = safe_android_path(target)
    res = adb_run(["shell", "ls", "-la", safe])
    entries = []
    for line in (res.stdout or "").splitlines():
        line = line.strip()
        if not line or line.startswith("total "):
            continue
        parts = line.split(maxsplit=7)
        if len(parts) < 8:
            continue
        perms, _, _, _, size_str, _, _, name = parts
        if name in (".", ".."):
            continue
        is_dir = perms.startswith("d")
        full = f"{safe.rstrip('/')}/{name}"
        ext = "" if is_dir else os.path.splitext(name)[1].lower()
        entries.append({
            "name": name,
            "path": full,
            "type": "directory" if is_dir else "file",
            "sizeBytes": 0 if is_dir else (int(size_str) if size_str.isdigit() else 0),
            "modifiedAt": int(time.time() * 1000),
            "ext": ext,
        })
    return safe, entries[:200]


def capture_frame_data_url(max_w: int = 720, quality: int = 58):
    res = adb_run(["exec-out", "screencap", "-p"], binary=True)
    if res.returncode != 0 or not res.stdout:
        return None
    img = Image.open(io.BytesIO(res.stdout)).convert("RGB")
    if img.width > max_w:
        ratio = max_w / float(img.width)
        img = img.resize((max_w, int(img.height * ratio)), Image.Resampling.BILINEAR)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


async def run_android_bridge(ws_url: str, room_id: str, pin: str, fps: float):
    w, h = get_screen_size()
    print(f"Android ADB screen: {w}x{h} | Connecting to {ws_url} (Room {room_id})...")
    async with websockets.connect(ws_url, max_size=2 * 1024 * 1024) as ws:
        await ws.send(json.dumps({
            "type": "room:join",
            "roomId": room_id,
            "role": "host",
            "pin": pin,
            "label": "Android ADB Host",
            "isAgent": True,
            "platform": "android",
            "formFactor": "mobile",
        }))
        ack = json.loads(await ws.recv())
        if ack.get("type") == "error":
            print(f"Rejected: {ack.get('message')}")
            sys.exit(1)
        print("Android bridge connected! Waiting for controller...")

        async def send_frames():
            interval = 1.0 / max(0.5, min(fps, 5.0))
            while True:
                try:
                    data_url = await asyncio.to_thread(capture_frame_data_url)
                    if data_url:
                        await ws.send(json.dumps({"type": "host:frame", "dataUrl": data_url}))
                except Exception:
                    pass
                await asyncio.sleep(interval)

        async def send_telemetry():
            while True:
                try:
                    await ws.send(json.dumps({
                        "type": "host:telemetry",
                        "hostname": "Android Device (ADB)",
                        "os": "Android",
                        "cpuPercent": 0,
                        "memoryPercent": 0,
                        "memoryUsedGb": 0,
                        "memoryTotalGb": 0,
                        "screenWidth": w,
                        "screenHeight": h,
                    }))
                except Exception:
                    pass
                await asyncio.sleep(6.0)

        async def handle_events():
            async for raw in ws:
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                t = str(msg.get("type", ""))
                if t == "mouse:click":
                    px = max(0, min(w - 1, int(float(msg.get("x", 0.5)) * w)))
                    py = max(0, min(h - 1, int(float(msg.get("y", 0.5)) * h)))
                    await asyncio.to_thread(adb_run, ["shell", "input", "tap", str(px), str(py)])
                elif t == "mouse:scroll":
                    dy = float(msg.get("dy", 0))
                    x = w // 2
                    y1 = int(h * 0.65) if dy < 0 else int(h * 0.35)
                    y2 = int(h * 0.30) if dy < 0 else int(h * 0.70)
                    await asyncio.to_thread(adb_run, ["shell", "input", "swipe", str(x), str(y1), str(x), str(y2), "220"])
                elif t == "key:press":
                    kc = ANDROID_KEYCODES.get(str(msg.get("key", "")))
                    if kc:
                        await asyncio.to_thread(adb_run, ["shell", "input", "keyevent", kc])
                elif t == "key:type":
                    text = re.sub(r"[^\\x20-\\x7E]", "", str(msg.get("text", "")))[:120]
                    if text:
                        safe_txt = text.replace(" ", "%s")
                        await asyncio.to_thread(adb_run, ["shell", "input", "text", safe_txt])
                elif t == "system:action":
                    act = str(msg.get("action", ""))
                    if act == "android_notifications":
                        await asyncio.to_thread(adb_run, ["shell", "cmd", "statusbar", "expand-notifications"])
                    elif act in ACTION_KEYCODES:
                        await asyncio.to_thread(adb_run, ["shell", "input", "keyevent", ACTION_KEYCODES[act]])
                elif t == "fs:drives-req":
                    drives = [
                        {"id": "sdcard", "label": "حافظه داخلی (Internal)", "path": "/sdcard", "source": "agent"},
                        {"id": "download", "label": "دانلودها (Download)", "path": "/sdcard/Download", "source": "agent"},
                        {"id": "dcim", "label": "دوربین و تصاویر (DCIM)", "path": "/sdcard/DCIM", "source": "agent"},
                        {"id": "docs", "label": "اسناد (Documents)", "path": "/sdcard/Documents", "source": "agent"},
                    ]
                    await ws.send(json.dumps({"type": "fs:drives", "drives": drives}))
                elif t == "fs:list-req":
                    cur, items = await asyncio.to_thread(list_android_dir, str(msg.get("path", "/sdcard")))
                    await ws.send(json.dumps({"type": "fs:list", "currentPath": cur, "entries": items}))
                elif t == "fs:mkdir-req":
                    parent = safe_android_path(str(msg.get("parentPath", "/sdcard")))
                    name = os.path.basename(str(msg.get("name", "")).strip())
                    if name and name not in (".", ".."):
                        await asyncio.to_thread(adb_run, ["shell", "mkdir", "-p", f"{parent}/{name}"])
                        await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "mkdir"}))
                elif t == "fs:rename-req":
                    src = safe_android_path(str(msg.get("path", "")))
                    new_name = os.path.basename(str(msg.get("newName", "")).strip())
                    if src != "/sdcard" and new_name:
                        dst = f"{os.path.dirname(src)}/{new_name}"
                        await asyncio.to_thread(adb_run, ["shell", "mv", src, dst])
                        await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "rename"}))
                elif t == "fs:paste-req":
                    mode = str(msg.get("mode", "copy"))
                    dest = safe_android_path(str(msg.get("destination", "/sdcard")))
                    for p in (msg.get("paths") or []):
                        src = safe_android_path(str(p))
                        if src == "/sdcard":
                            continue
                        if mode == "cut":
                            await asyncio.to_thread(adb_run, ["shell", "mv", src, dest])
                        else:
                            await asyncio.to_thread(adb_run, ["shell", "cp", "-r", src, dest])
                    await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "paste"}))
                elif t == "fs:delete-req":
                    src = safe_android_path(str(msg.get("path", "")))
                    if src != "/sdcard":
                        await asyncio.to_thread(adb_run, ["shell", "rm", "-rf", src])
                        await ws.send(json.dumps({"type": "fs:result", "ok": True, "action": "delete"}))

        await asyncio.gather(send_frames(), send_telemetry(), handle_events())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--server", default="${wsUrl}")
    parser.add_argument("--room", default="${roomId}")
    parser.add_argument("--pin", required=True)
    parser.add_argument("--fps", type=float, default=2.0)
    args = parser.parse_args()
    asyncio.run(run_android_bridge(args.server, args.room, args.pin, args.fps))
`;
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rayan_android_adb_${roomId}.py"`);
    res.send(androidScript);
  });

  const httpServer = http.createServer(app);

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(
        request.url || '/',
        `http://${request.headers.host || 'localhost'}`,
      );
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const wsAny = client as WebSocket & { isAlive?: boolean };
      if (wsAny.isAlive === false) {
        client.terminate();
        continue;
      }
      wsAny.isAlive = false;
      client.ping();
    }
  }, 25000);
  heartbeatInterval.unref();

  wss.on('connection', (socket, req) => {
    const clientIp = getClientIp(req);
    const wsMeta = socket as WebSocket & { isAlive?: boolean };
    wsMeta.isAlive = true;

    let currentRoom: RoomRecord | null = null;
    let currentPeer: PeerClient | null = null;

    socket.on('pong', () => {
      wsMeta.isAlive = true;
    });

    const leaveCurrentRoom = () => {
      if (!currentRoom || !currentPeer) return;
      const room = currentRoom;
      const peer = currentPeer;
      room.peers.delete(peer.peerId);
      if (peer.role === 'host') {
        room.screenSharing = false;
      }
      broadcastToRoom(room, {
        type: 'peer:left',
        peerId: peer.peerId,
        role: peer.role,
        peers: serializePeers(room),
      });
      currentRoom = null;
      currentPeer = null;
    };

    socket.on('message', (rawBuffer) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuffer.toString('utf8')) as Record<string, unknown>;
      } catch {
        sendJson(socket, { type: 'error', message: 'فرمت پیام نامعتبر است.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') {
        sendJson(socket, { type: 'error', message: 'نوع پیام مشخص نشده است.' });
        return;
      }

      if (msg.type === 'room:join') {
        const roomId = normalizeId(msg.roomId);
        const role = msg.role === 'host' ? 'host' : msg.role === 'controller' ? 'controller' : null;
        const label = sanitizeText(msg.label, 48) || (role === 'host' ? 'سیستم میزبان' : 'کنترل‌گر');
        const isAgent = msg.isAgent === true;
        const clientPlatform = sanitizePlatform(msg.platform);
        const formFactor: 'mobile' | 'desktop' =
          msg.formFactor === 'mobile' || clientPlatform === 'android' || clientPlatform === 'ios'
            ? 'mobile'
            : 'desktop';

        if (!isValidRoomOrDeviceId(roomId) || !role) {
          sendJson(socket, { type: 'error', message: 'شناسه نشست یا نقش کاربری نامعتبر است.' });
          return;
        }

        const rateKey = getRateKey(clientIp, roomId);
        if (isRateLimited(rateKey)) {
          sendJson(socket, {
            type: 'error',
            message: 'تعداد تلاش‌های ناموفق زیاد است. لطفاً ۶۰ ثانیه صبر کنید.',
          });
          return;
        }

        const device = devices.get(roomId);
        let room = rooms.get(roomId);

        // Allow unattended room creation if a registered device has fixed password enabled
        if ((!room || Date.now() > room.expiresAt) && device && device.hasFixedPassword && device.unattendedEnabled) {
          room = ensureRoomForDevice(device);
        }

        if (!room || Date.now() > room.expiresAt) {
          sendJson(socket, {
            type: 'error',
            message: 'نشستی با این شناسه فعال نیست یا رمز ثابت روی آن تعریف نشده است.',
          });
          return;
        }

        let authMethod: 'temporary' | 'fixed' | 'host_token' | null = null;
        const suppliedToken = sanitizeText(msg.hostToken, 128);
        const suppliedSecret = sanitizeText(msg.pin, 128);

        if (role === 'host') {
          if (
            suppliedToken &&
            safeEqualBuffer(Buffer.from(hashTokenHex(suppliedToken), 'hex'), room.hostTokenHash)
          ) {
            authMethod = 'host_token';
          } else if (device && suppliedSecret && verifyDevicePassword(device, suppliedSecret)) {
            authMethod = 'fixed';
          } else if (
            suppliedSecret &&
            safeEqualBuffer(hashSecret(suppliedSecret, room.pinSalt), room.pinHash)
          ) {
            authMethod = 'temporary';
          }
        } else {
          // Controller: check permanent fixed password (if enabled) OR temporary PIN (if allowed)
          if (
            device &&
            device.hasFixedPassword &&
            device.unattendedEnabled &&
            suppliedSecret &&
            verifyDevicePassword(device, suppliedSecret)
          ) {
            authMethod = 'fixed';
          } else if (
            room.allowTempPin &&
            suppliedSecret &&
            safeEqualBuffer(hashSecret(suppliedSecret, room.pinSalt), room.pinHash)
          ) {
            authMethod = 'temporary';
          }
        }

        if (!authMethod) {
          recordFailedAttempt(rateKey);
          if (device) {
            addDeviceAudit(device, {
              event: `تلاش ناموفق برای ورود به عنوان ${role === 'host' ? 'میزبان' : 'کنترل‌گر'}`,
              status: 'blocked',
              actor: label,
            });
            saveDevicesToDisk();
            broadcastToRoom(
              room,
              { type: 'audit:updated', audit: device.audit.slice(0, 25) },
              undefined,
              'host',
            );
          }
          sendJson(socket, {
            type: 'error',
            message:
              !room.allowTempPin && device && !device.unattendedEnabled
                ? 'ورود با رمز یک‌بارمصرف توسط میزبان غیرفعال است.'
                : 'رمز عبور ثابت یا کد امنیتی (PIN) اشتباه است.',
          });
          return;
        }

        leaveCurrentRoom();

        const peerId = crypto.randomBytes(6).toString('hex');
        const peer: PeerClient = {
          peerId,
          role,
          label,
          joinedAt: Date.now(),
          isAgent,
          platform: clientPlatform,
          formFactor,
          authMethod,
          socket,
          isAlive: true,
        };
        room.peers.set(peerId, peer);
        currentRoom = room;
        currentPeer = peer;

        if (device && role === 'controller') {
          addDeviceAudit(device, {
            event:
              authMethod === 'fixed'
                ? 'اتصال موفق کنترل‌گر با رمز ثابت'
                : 'اتصال موفق کنترل‌گر با رمز یک‌بارمصرف',
            status: 'ok',
            method: authMethod,
            actor: label,
          });
          saveDevicesToDisk();
          broadcastToRoom(
            room,
            { type: 'audit:updated', audit: device.audit.slice(0, 25) },
            undefined,
            'host',
          );
        }

        sendJson(socket, {
          type: 'room:joined',
          roomId: room.roomId,
          peerId,
          role,
          authMethod,
          permissions: room.permissions,
          peers: serializePeers(room),
          lastCursor: room.lastCursor,
          lastTelemetry: room.lastTelemetry,
          screenSharing: room.screenSharing,
          expiresAt: room.expiresAt,
        });

        broadcastToRoom(
          room,
          {
            type: 'peer:joined',
            peer: {
              peerId: peer.peerId,
              role: peer.role,
              label: peer.label,
              joinedAt: peer.joinedAt,
              isAgent: peer.isAgent,
              platform: peer.platform,
              formFactor: peer.formFactor,
              authMethod: peer.authMethod,
            },
            peers: serializePeers(room),
          },
          peerId,
        );
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom();
        sendJson(socket, { type: 'room:left' });
        return;
      }

      if (msg.type === 'ping') {
        sendJson(socket, { type: 'pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      if (!currentRoom || !currentPeer) {
        sendJson(socket, { type: 'error', message: 'ابتدا باید به یک نشست متصل شوید.' });
        return;
      }

      const perms = currentRoom.permissions;

      switch (msg.type) {
        case 'peer:kick': {
          if (currentPeer.role !== 'host') return;
          const targetId = sanitizeText(msg.targetPeerId, 32);
          const targetPeer = currentRoom.peers.get(targetId);
          if (!targetPeer || targetPeer.role === 'host') return;
          sendJson(targetPeer.socket, {
            type: 'peer:kicked',
            message: 'اتصال شما توسط سیستم میزبان قطع شد.',
          });
          currentRoom.peers.delete(targetId);
          broadcastToRoom(currentRoom, {
            type: 'peer:left',
            peerId: targetId,
            role: targetPeer.role,
            peers: serializePeers(currentRoom),
          });
          const device = devices.get(currentRoom.roomId);
          if (device) {
            addDeviceAudit(device, {
              event: `قطع دسترسی کنترل‌گر (${targetPeer.label})`,
              status: 'warn',
              actor: targetPeer.label,
            });
            saveDevicesToDisk();
            broadcastToRoom(
              currentRoom,
              { type: 'audit:updated', audit: device.audit.slice(0, 25) },
              undefined,
              'host',
            );
          }
          targetPeer.socket.close(1000, 'Kicked by host');
          break;
        }
        case 'permissions:set': {
          if (currentPeer.role !== 'host') return;
          currentRoom.permissions = sanitizePermissions(msg.permissions);
          const device = devices.get(currentRoom.roomId);
          if (device) {
            device.permissions = { ...currentRoom.permissions };
            saveDevicesToDisk();
          }
          broadcastToRoom(currentRoom, {
            type: 'permissions:updated',
            permissions: currentRoom.permissions,
          });
          break;
        }
        case 'chat:message': {
          if (!perms.allowChat) {
            sendJson(socket, { type: 'error', message: 'ارسال پیام در این نشست غیرفعال است.' });
            return;
          }
          const text = sanitizeText(msg.text, 1000).trim();
          if (!text) return;
          broadcastToRoom(currentRoom, {
            type: 'chat:message',
            id: `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            fromPeerId: currentPeer.peerId,
            fromRole: currentPeer.role,
            senderLabel: currentPeer.label,
            text,
            timestamp: Date.now(),
          });
          break;
        }
        case 'mouse:move': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const x = clamp(Number(msg.x), 0, 1);
          const y = clamp(Number(msg.y), 0, 1);
          currentRoom.lastCursor = { x, y };
          broadcastToRoom(
            currentRoom,
            { type: 'mouse:move', x, y, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
          );
          break;
        }
        case 'mouse:move-rel': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const dx = clamp(Number(msg.dx), -500, 500);
          const dy = clamp(Number(msg.dy), -500, 500);
          broadcastToRoom(
            currentRoom,
            { type: 'mouse:move-rel', dx, dy, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
          );
          break;
        }
        case 'mouse:click':
        case 'mouse:down':
        case 'mouse:up': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const button =
            typeof msg.button === 'string' && ALLOWED_MOUSE_BUTTONS.has(msg.button)
              ? msg.button
              : 'left';
          const payload: Record<string, unknown> = {
            type: msg.type,
            button,
            fromPeerId: currentPeer.peerId,
          };
          if (msg.x !== undefined && msg.y !== undefined) {
            payload.x = clamp(Number(msg.x), 0, 1);
            payload.y = clamp(Number(msg.y), 0, 1);
          }
          broadcastToRoom(currentRoom, payload, currentPeer.peerId);
          break;
        }
        case 'mouse:dblclick': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const payload: Record<string, unknown> = {
            type: 'mouse:dblclick',
            fromPeerId: currentPeer.peerId,
          };
          if (msg.x !== undefined && msg.y !== undefined) {
            payload.x = clamp(Number(msg.x), 0, 1);
            payload.y = clamp(Number(msg.y), 0, 1);
          }
          broadcastToRoom(currentRoom, payload, currentPeer.peerId);
          break;
        }
        case 'mouse:scroll': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const dx = clamp(Number(msg.dx ?? 0), -1000, 1000);
          const dy = clamp(Number(msg.dy ?? 0), -1000, 1000);
          broadcastToRoom(
            currentRoom,
            { type: 'mouse:scroll', dx, dy, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
          );
          break;
        }
        case 'key:press': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const key = sanitizeText(msg.key, 32);
          if (!key) return;
          const modifiers = Array.isArray(msg.modifiers)
            ? msg.modifiers
                .filter((m): m is string => typeof m === 'string' && m.length <= 16)
                .slice(0, 4)
            : [];
          broadcastToRoom(
            currentRoom,
            { type: 'key:press', key, modifiers, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
          );
          break;
        }
        case 'key:type': {
          if (currentPeer.role !== 'controller' || !perms.allowMouseKeyboard) return;
          const text = sanitizeText(msg.text, 1000);
          if (!text) return;
          broadcastToRoom(
            currentRoom,
            { type: 'key:type', text, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
          );
          break;
        }
        case 'clipboard:push': {
          if (!perms.allowClipboard) {
            sendJson(socket, { type: 'error', message: 'همگام‌سازی کلیپ‌بورد توسط میزبان غیرفعال شده است.' });
            return;
          }
          const text = sanitizeText(msg.text, 4000);
          broadcastToRoom(
            currentRoom,
            {
              type: 'clipboard:push',
              text,
              fromRole: currentPeer.role,
              fromPeerId: currentPeer.peerId,
            },
            currentPeer.peerId,
          );
          break;
        }
        case 'system:action': {
          if (currentPeer.role !== 'controller') return;
          if (!perms.allowSystemActions) {
            sendJson(socket, { type: 'error', message: 'اجرای فرمان‌های سیستمی توسط میزبان محدود شده است.' });
            return;
          }
          const action = sanitizeText(msg.action, 32);
          if (!ALLOWED_SYSTEM_ACTIONS.has(action)) {
            sendJson(socket, { type: 'error', message: 'فرمان سیستمی مجاز نیست.' });
            return;
          }
          broadcastToRoom(
            currentRoom,
            {
              type: 'system:action',
              action,
              fromPeerId: currentPeer.peerId,
              ts: Date.now(),
            },
            currentPeer.peerId,
          );
          break;
        }
        case 'host:telemetry': {
          if (currentPeer.role !== 'host') return;
          const telemetry = {
            hostname: sanitizeText(msg.hostname, 64) || 'Desktop Host',
            os: sanitizeText(msg.os, 64) || 'Unknown OS',
            cpuPercent: clamp(Number(msg.cpuPercent ?? 0), 0, 100),
            memoryPercent: clamp(Number(msg.memoryPercent ?? 0), 0, 100),
            memoryUsedGb: clamp(Number(msg.memoryUsedGb ?? 0), 0, 2048),
            memoryTotalGb: clamp(Number(msg.memoryTotalGb ?? 0), 0, 2048),
            diskPercent:
              msg.diskPercent !== undefined ? clamp(Number(msg.diskPercent), 0, 100) : undefined,
            screenWidth:
              msg.screenWidth !== undefined ? clamp(Number(msg.screenWidth), 1, 16384) : undefined,
            screenHeight:
              msg.screenHeight !== undefined ? clamp(Number(msg.screenHeight), 1, 16384) : undefined,
            updatedAt: Date.now(),
          };
          currentRoom.lastTelemetry = telemetry;
          broadcastToRoom(
            currentRoom,
            { type: 'host:telemetry', telemetry },
            currentPeer.peerId,
            'controller',
          );
          break;
        }
        case 'host:frame': {
          if (currentPeer.role !== 'host' || !perms.allowScreenView) return;
          const dataUrl = typeof msg.dataUrl === 'string' ? msg.dataUrl : '';
          if (!dataUrl.startsWith('data:image/jpeg;base64,') || dataUrl.length > 480000) {
            return;
          }
          broadcastToRoom(
            currentRoom,
            { type: 'host:frame', dataUrl, ts: Date.now() },
            currentPeer.peerId,
            'controller',
          );
          break;
        }
        case 'rtc:state': {
          if (currentPeer.role !== 'host') return;
          const active = msg.active === true;
          currentRoom.screenSharing = active;
          broadcastToRoom(currentRoom, { type: 'rtc:state', active }, currentPeer.peerId);
          break;
        }
        case 'rtc:request': {
          if (currentPeer.role !== 'controller' || !perms.allowScreenView) return;
          broadcastToRoom(
            currentRoom,
            { type: 'rtc:request', fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
            'host',
          );
          break;
        }
        case 'rtc:offer':
        case 'rtc:answer':
        case 'rtc:ice': {
          if (!perms.allowScreenView && msg.type === 'rtc:offer') return;
          const targetPeerId = sanitizeText(msg.targetPeerId, 32);
          const payload = {
            type: msg.type,
            fromPeerId: currentPeer.peerId,
            sdp: msg.sdp,
            candidate: msg.candidate,
          };
          if (targetPeerId && currentRoom.peers.has(targetPeerId)) {
            const target = currentRoom.peers.get(targetPeerId);
            if (target) sendJson(target.socket, payload);
          } else {
            broadcastToRoom(currentRoom, payload, currentPeer.peerId);
          }
          break;
        }
        // Dedicated WebRTC Audio signaling (system audio / microphone)
        case 'rtc:audio-state': {
          if (!perms.allowAudio) return;
          broadcastToRoom(
            currentRoom,
            {
              type: 'rtc:audio-state',
              active: msg.active === true,
              source: msg.source === 'system' ? 'system' : 'mic',
              fromPeerId: currentPeer.peerId,
              fromRole: currentPeer.role,
            },
            currentPeer.peerId,
          );
          break;
        }
        case 'rtc:audio-request': {
          if (!perms.allowAudio) {
            sendJson(socket, { type: 'error', message: 'دسترسی به صدا توسط میزبان محدود شده است.' });
            return;
          }
          broadcastToRoom(
            currentRoom,
            { type: 'rtc:audio-request', fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
          );
          break;
        }
        case 'rtc:audio-offer':
        case 'rtc:audio-answer':
        case 'rtc:audio-ice': {
          if (!perms.allowAudio) return;
          const targetPeerId = sanitizeText(msg.targetPeerId, 32);
          const payload = {
            type: msg.type,
            fromPeerId: currentPeer.peerId,
            source: msg.source === 'system' ? 'system' : 'mic',
            sdp: msg.sdp,
            candidate: msg.candidate,
          };
          if (targetPeerId && currentRoom.peers.has(targetPeerId)) {
            const target = currentRoom.peers.get(targetPeerId);
            if (target) sendJson(target.socket, payload);
          } else {
            broadcastToRoom(currentRoom, payload, currentPeer.peerId);
          }
          break;
        }
        // Remote Filesystem Agent relay (strictly gated by allowFiles permission)
        case 'fs:drives-req':
        case 'fs:list-req':
        case 'fs:paste-req':
        case 'fs:mkdir-req':
        case 'fs:rename-req':
        case 'fs:delete-req': {
          if (currentPeer.role !== 'controller') return;
          if (!perms.allowFiles) {
            sendJson(socket, { type: 'error', message: 'دسترسی به درایوها و فایل‌ها توسط میزبان غیرفعال است.' });
            return;
          }
          broadcastToRoom(
            currentRoom,
            { ...msg, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
            'host',
          );
          break;
        }
        case 'fs:drives':
        case 'fs:list':
        case 'fs:result': {
          if (currentPeer.role !== 'host') return;
          broadcastToRoom(
            currentRoom,
            { ...msg, fromPeerId: currentPeer.peerId },
            currentPeer.peerId,
            'controller',
          );
          break;
        }
        default:
          break;
      }
    });

    socket.on('close', leaveCurrentRoom);
    socket.on('error', leaveCurrentRoom);
  });

  if (isProduction) {
    const distPath = process.env.RAYAN_DIST_DIR
      ? path.resolve(process.env.RAYAN_DIST_DIR)
      : path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server: httpServer,
          path: '/__vite_hmr',
        },
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  activePort = await listenOnAvailablePort(httpServer, INITIAL_PORT, BIND_HOST);
  if (activePort !== INITIAL_PORT) {
    console.log(`Port ${INITIAL_PORT} is in use; switched to port ${activePort}.`);
  }
  const displayHost = BIND_HOST === '0.0.0.0' ? 'localhost' : BIND_HOST;
  console.log(`Rayan Control server running on http://${displayHost}:${activePort}`);
}

function listenOnAvailablePort(
  server: http.Server,
  startPort: number,
  host: string,
  maxAttempts = 100,
): Promise<number> {
  return new Promise((resolve, reject) => {
    let currentPort = startPort;
    let attempts = 0;

    const cleanup = () => {
      server.removeListener('error', onError);
      server.removeListener('listening', onListening);
    };

    const onListening = () => {
      cleanup();
      const address = server.address();
      if (address && typeof address === 'object') {
        resolve(address.port);
      } else {
        resolve(currentPort);
      }
    };

    const onError = (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && attempts < maxAttempts && currentPort < 65535) {
        attempts += 1;
        currentPort += 1;
        server.listen(currentPort, host);
        return;
      }
      cleanup();
      reject(err);
    };

    server.on('error', onError);
    server.on('listening', onListening);
    server.listen(currentPort, host);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
