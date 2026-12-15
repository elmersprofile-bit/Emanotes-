// Device profile: remembers this device so the workspace loads again when the
// user returns. Stored in localStorage; the work itself lives in IndexedDB.

export interface DeviceProfile {
  id: string;
  /** Short human label, e.g. "iPad · Safari". */
  name: string;
  platform: string;
  browser: string;
  /** Screen size at first visit, e.g. "820 × 1180". */
  screen: string;
  createdAt: string;
  lastSeenAt: string;
}

const DEVICE_KEY = "emanotes-device-v1";
let cachedDevice: DeviceProfile | null = null;

function newId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to the simple fallback id.
  }
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function detectPlatform(ua: string): string {
  const touchMac =
    /Macintosh/.test(ua) &&
    typeof navigator !== "undefined" &&
    (navigator.maxTouchPoints ?? 0) > 1;
  if (/iPad/.test(ua) || touchMac) return "iPad";
  if (/iPhone|iPod/.test(ua)) return "iPhone";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android phone" : "Android tablet";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return "Device";
}

function detectBrowser(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/CriOS/.test(ua)) return "Chrome";
  if (/FxiOS/.test(ua)) return "Firefox";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "Browser";
}

function currentScreen(): string {
  if (typeof window === "undefined") return "";
  return `${window.screen?.width ?? window.innerWidth} × ${window.screen?.height ?? window.innerHeight}`;
}

/** Read the stored device profile without creating one. */
export function readDevice(): DeviceProfile | null {
  if (typeof window === "undefined") return cachedDevice;
  try {
    const raw = window.localStorage.getItem(DEVICE_KEY);
    if (!raw) return cachedDevice;
    const parsed = JSON.parse(raw) as Partial<DeviceProfile> | null;
    if (!parsed || typeof parsed.id !== "string" || !parsed.id) return cachedDevice;
    const profile: DeviceProfile = {
      id: parsed.id,
      name: typeof parsed.name === "string" ? parsed.name : "Device",
      platform: typeof parsed.platform === "string" ? parsed.platform : "Device",
      browser: typeof parsed.browser === "string" ? parsed.browser : "Browser",
      screen: typeof parsed.screen === "string" ? parsed.screen : "",
      createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : new Date().toISOString(),
      lastSeenAt: typeof parsed.lastSeenAt === "string" ? parsed.lastSeenAt : new Date().toISOString(),
    };
    cachedDevice = profile;
    return profile;
  } catch {
    return cachedDevice;
  }
}

/**
 * Load the saved device for this browser, or create and save a new one.
 * Updates the last-seen time and screen size on every visit.
 */
export function initDevice(): DeviceProfile {
  const now = new Date().toISOString();
  const existing = readDevice();
  let profile: DeviceProfile;

  if (existing) {
    profile = { ...existing, screen: currentScreen() || existing.screen, lastSeenAt: now };
  } else {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const platform = detectPlatform(ua);
    const browser = detectBrowser(ua);
    profile = {
      id: newId(),
      name: `${platform} · ${browser}`,
      platform,
      browser,
      screen: currentScreen(),
      createdAt: now,
      lastSeenAt: now,
    };
  }

  cachedDevice = profile;
  try {
    window.localStorage.setItem(DEVICE_KEY, JSON.stringify(profile));
  } catch {
    // Private mode or full storage: the profile still works for this visit.
  }
  return profile;
}

/** Short, readable device id shown in Settings. */
export function shortDeviceId(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** Ask the browser to keep this site's data even under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return null;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

/** True when the browser already keeps this site's data persistently. */
export async function wasStoragePersisted(): Promise<boolean | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persisted) return null;
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}
