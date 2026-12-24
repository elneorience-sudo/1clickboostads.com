"use client";

/**
 * Best-effort, privacy-respecting client-side device fingerprint label generator.
 * Produces clear, human-readable labels separated by ` · `:
 * - iPhone:  "iPhone 16 Pro Max / 17 Pro Max · iOS 26.1 · Safari"
 * - Android: "Samsung Galaxy S24 Ultra (SM-S928B) · Android 15 · Chrome 131"
 * - Windows: "Windows 11 (x64) · Chrome 131 · NVIDIA RTX 3060 · 1920×1080"
 * - macOS:   "macOS 15 · Safari 18 · Apple M3 · 1440×900"
 *
 * NOTE: Apple Safari freezes User-Agent & hides exact model numbers when multiple
 * iPhones share identical CSS logical resolution + DPR, so paired model names are
 * shown truthfully rather than guessing wrongly.
 */

interface NavigatorUAData {
  platform?: string;
  mobile?: boolean;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
    architecture?: string;
    bitness?: string;
  }>;
}

const IPHONE_MODEL_MAP: Record<string, string> = {
  // Portrait logical width x height @ devicePixelRatio
  '320x568@2': 'iPhone SE (1st gen)',
  '375x667@2': 'iPhone SE (2nd/3rd) / 6–8',
  '414x736@3': 'iPhone 6+/7+/8+ Plus',
  '360x780@3': 'iPhone 12 mini / 13 mini',
  '375x812@3': 'iPhone 11 Pro / X / XS',
  '414x896@2': 'iPhone 11 / XR',
  '414x896@3': 'iPhone 11 Pro Max / XS Max',
  '390x844@3': 'iPhone 12 / 12 Pro / 13 / 13 Pro / 14 / 16e',
  '428x926@3': 'iPhone 12 Pro Max / 13 Pro Max / 14 Plus',
  '393x852@3': 'iPhone 14 Pro / 15 / 15 Pro / 16',
  '430x932@3': 'iPhone 14 Pro Max / 15 Pro Max / 16 Plus',
  '402x874@3': 'iPhone 16 Pro / 17 / 17 Pro',
  '420x912@3': 'iPhone Air',
  '440x956@3': 'iPhone 16 Pro Max / 17 Pro Max',
};

const IPAD_MODEL_MAP: Record<string, string> = {
  '744x1133@2': 'iPad mini (6th/7th gen)',
  '768x1024@2': 'iPad / iPad mini',
  '810x1080@2': 'iPad (7th–9th gen)',
  '820x1180@2': 'iPad Air / iPad (10th–11th gen)',
  '834x1112@2': 'iPad Pro 10.5" / Air 3',
  '834x1194@2': 'iPad Pro 11"',
  '834x1210@2': 'iPad Pro 11" (M4)',
  '1024x1366@2': 'iPad Pro 12.9" / Air 13"',
  '1032x1376@2': 'iPad Pro 13" (M4)',
};

const ANDROID_FRIENDLY_PREFIXES: Array<[RegExp, string]> = [
  [/^SM-S938/i, 'Samsung Galaxy S25 Ultra'],
  [/^SM-S936/i, 'Samsung Galaxy S25+'],
  [/^SM-S931/i, 'Samsung Galaxy S25'],
  [/^SM-S928/i, 'Samsung Galaxy S24 Ultra'],
  [/^SM-S926/i, 'Samsung Galaxy S24+'],
  [/^SM-S921/i, 'Samsung Galaxy S24'],
  [/^SM-S918/i, 'Samsung Galaxy S23 Ultra'],
  [/^SM-S916/i, 'Samsung Galaxy S23+'],
  [/^SM-S911/i, 'Samsung Galaxy S23'],
  [/^SM-S908/i, 'Samsung Galaxy S22 Ultra'],
  [/^SM-S906/i, 'Samsung Galaxy S22+'],
  [/^SM-S901/i, 'Samsung Galaxy S22'],
  [/^SM-F956/i, 'Samsung Galaxy Z Fold6'],
  [/^SM-F946/i, 'Samsung Galaxy Z Fold5'],
  [/^SM-F741/i, 'Samsung Galaxy Z Flip6'],
  [/^SM-F731/i, 'Samsung Galaxy Z Flip5'],
  [/^SM-A556/i, 'Samsung Galaxy A55'],
  [/^SM-A546/i, 'Samsung Galaxy A54'],
  [/^SM-A356/i, 'Samsung Galaxy A35'],
  [/^SM-A346/i, 'Samsung Galaxy A34'],
  [/^SM-A156/i, 'Samsung Galaxy A15 5G'],
  [/^SM-G998/i, 'Samsung Galaxy S21 Ultra'],
  [/^SM-G996/i, 'Samsung Galaxy S21+'],
  [/^SM-G991/i, 'Samsung Galaxy S21'],
  [/^SM-N986/i, 'Samsung Galaxy Note20 Ultra'],
];

function getFriendlyAndroidModel(rawModel: string): string {
  const model = rawModel.trim();
  if (!model || model.toLowerCase() === 'k') return '';
  for (const [re, name] of ANDROID_FRIENDLY_PREFIXES) {
    if (re.test(model)) return `${name} (${model})`;
  }
  return model;
}

function getBrowserName(ua: string): string {
  // Check in-app browsers first
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook App';
  if (/Instagram/i.test(ua)) return 'Instagram App';
  if (/Telegram/i.test(ua)) return 'Telegram App';
  if (/BytedanceWebview|TikTok/i.test(ua)) return 'TikTok App';
  if (/Line\//i.test(ua)) return 'LINE App';

  const matchVer = (re: RegExp) => ua.match(re)?.[1] || '';

  if (/EdgA?\/|EdgiOS\//i.test(ua)) {
    const v = matchVer(/(?:EdgA?|EdgiOS)\/(\d+)/i);
    return v ? `Edge ${v}` : 'Edge';
  }
  if (/OPR\/|OPT\/|Opera/i.test(ua)) {
    const v = matchVer(/(?:OPR|OPT)\/(\d+)/i);
    return v ? `Opera ${v}` : 'Opera';
  }
  if (/SamsungBrowser\//i.test(ua)) {
    const v = matchVer(/SamsungBrowser\/(\d+)/i);
    return v ? `Samsung Browser ${v}` : 'Samsung Browser';
  }
  if (/CriOS\//i.test(ua)) {
    const v = matchVer(/CriOS\/(\d+)/i);
    return v ? `Chrome ${v}` : 'Chrome';
  }
  if (/FxiOS\//i.test(ua)) {
    const v = matchVer(/FxiOS\/(\d+)/i);
    return v ? `Firefox ${v}` : 'Firefox';
  }
  if (/Chrome\//i.test(ua) && !/Edg/i.test(ua)) {
    const v = matchVer(/Chrome\/(\d+)/i);
    return v ? `Chrome ${v}` : 'Chrome';
  }
  if (/Firefox\//i.test(ua)) {
    const v = matchVer(/Firefox\/(\d+)/i);
    return v ? `Firefox ${v}` : 'Firefox';
  }
  if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) {
    const v = matchVer(/Version\/(\d+)/i);
    return v ? `Safari ${v}` : 'Safari';
  }
  return 'Browser';
}

function getCleanGpuRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return '';
    let renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').trim();
    if (!renderer) return '';

    // Apple iOS intentionally returns generic "Apple GPU" — skip noise
    if (/^apple gpu$/i.test(renderer)) return '';

    // Strip ANGLE wrapper: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)"
    const angleInner = renderer.match(/^ANGLE\s*\((.+)\)$/i);
    if (angleInner) {
      const innerParts = angleInner[1].split(',').map((s) => s.trim());
      renderer = innerParts.length >= 2 ? innerParts[1] : innerParts[0];
    }

    renderer = renderer
      .replace(/\(0x[0-9a-f]+\)/gi, '')
      .replace(/Direct3D\d+.*$/i, '')
      .replace(/vs_\d+_\d+.*$/i, '')
      .replace(/OpenGL.*$/i, '')
      .replace(/\(R\)|\(TM\)/gi, '')
      .replace(/\bGeForce\s+/i, '')
      .replace(/\bLaptop GPU\b/i, 'Laptop')
      .replace(/\bGraphics\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return '';
    return renderer.slice(0, 34);
  } catch {
    return '';
  }
}

async function getHighEntropyHints(): Promise<{
  model: string;
  platform: string;
  platformVersion: string;
  architecture: string;
  bitness: string;
}> {
  const empty = { model: '', platform: '', platformVersion: '', architecture: '', bitness: '' };
  try {
    const nav = navigator as Navigator & { userAgentData?: NavigatorUAData };
    if (!nav.userAgentData?.getHighEntropyValues) return empty;
    const result = await Promise.race([
      nav.userAgentData.getHighEntropyValues(['model', 'platform', 'platformVersion', 'architecture', 'bitness']),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 400)),
    ]);
    if (!result) return empty;
    return {
      model: String(result.model || '').trim(),
      platform: String(result.platform || '').trim(),
      platformVersion: String(result.platformVersion || '').trim(),
      architecture: String(result.architecture || '').trim(),
      bitness: String(result.bitness || '').trim(),
    };
  } catch {
    return empty;
  }
}

function getLogicalScreenTuple(): { w: number; h: number; dpr: number; key: string; label: string } {
  const sw = Math.round(window.screen?.width || 0);
  const sh = Math.round(window.screen?.height || 0);
  const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
  const w = Math.min(sw, sh);
  const h = Math.max(sw, sh);
  const roundedDpr = Math.round(dpr);
  return {
    w,
    h,
    dpr: roundedDpr,
    key: `${w}x${h}@${roundedDpr}`,
    label: sw && sh ? `${sw}×${sh}` : '',
  };
}

export async function collectClientDeviceLabel(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;

  try {
    const ua = navigator.userAgent || '';
    const browser = getBrowserName(ua);
    const scr = getLogicalScreenTuple();
    const hints = await getHighEntropyHints();
    const parts: string[] = [];

    // 1. iPhone
    if (/iPhone/i.test(ua)) {
      const model = IPHONE_MODEL_MAP[scr.key] || `iPhone (${scr.w}×${scr.h} @${scr.dpr}x)`;
      const iosMatch = ua.match(/OS (\d+)[_.](\d+)/i);
      const iosVer = iosMatch ? `iOS ${iosMatch[1]}.${iosMatch[2]}` : 'iOS';
      parts.push(model, iosVer, browser);
      return parts.join(' · ').slice(0, 140);
    }

    // 2. iPad (including iPadOS 13+ reporting Macintosh with touch)
    const isIpad =
      /iPad/i.test(ua) ||
      (/Macintosh/i.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
    if (isIpad) {
      const model = IPAD_MODEL_MAP[scr.key] || `iPad (${scr.w}×${scr.h})`;
      const osMatch = ua.match(/OS (\d+)[_.](\d+)/i);
      const osVer = osMatch ? `iPadOS ${osMatch[1]}.${osMatch[2]}` : 'iPadOS';
      parts.push(model, osVer, browser);
      return parts.join(' · ').slice(0, 140);
    }

    // 3. Android
    if (/Android/i.test(ua)) {
      const uaModelMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
      const rawModel = hints.model || (uaModelMatch ? uaModelMatch[1] : '');
      const friendlyModel = getFriendlyAndroidModel(rawModel) || 'Android Phone';
      const hintMajor = hints.platformVersion ? hints.platformVersion.split('.')[0] : '';
      const uaVer = ua.match(/Android\s+(\d+(?:\.\d+)?)/i)?.[1] || '';
      const androidVer = hintMajor && Number(hintMajor) > 0 ? `Android ${hintMajor}` : uaVer ? `Android ${uaVer}` : 'Android';
      parts.push(friendlyModel, androidVer, browser);
      return parts.join(' · ').slice(0, 140);
    }

    // 4. Windows PC (Client Hints distinguishes Windows 11 vs Windows 10!)
    if (/Windows NT/i.test(ua) || hints.platform.toLowerCase() === 'windows') {
      let winVer = 'Windows PC';
      const major = hints.platformVersion ? Number(hints.platformVersion.split('.')[0]) : NaN;
      if (Number.isFinite(major) && major >= 13) {
        winVer = 'Windows 11';
      } else if (Number.isFinite(major) && major >= 1) {
        winVer = 'Windows 10';
      } else if (/Windows NT 6\.3/i.test(ua)) {
        winVer = 'Windows 8.1';
      } else if (/Windows NT 6\.1/i.test(ua)) {
        winVer = 'Windows 7';
      } else if (/Windows NT 10\.0/i.test(ua)) {
        winVer = 'Windows 10/11';
      }

      const archLabel =
        hints.architecture.toLowerCase() === 'arm'
          ? 'ARM64'
          : hints.bitness === '64' || /Win64|x64|WOW64/i.test(ua)
            ? 'x64'
            : '';
      parts.push(archLabel ? `${winVer} (${archLabel})` : winVer);
      parts.push(browser);
      const gpu = getCleanGpuRenderer();
      if (gpu) parts.push(gpu);
      if (scr.label) parts.push(scr.label);
      return parts.join(' · ').slice(0, 140);
    }

    // 5. macOS
    if (/Macintosh|Mac OS X/i.test(ua) || hints.platform.toLowerCase() === 'macos') {
      const macMatch = ua.match(/Mac OS X (\d+)[_.](\d+)/i);
      const hintMajor = hints.platformVersion ? hints.platformVersion.split('.')[0] : '';
      const osVer =
        hintMajor && Number(hintMajor) >= 11
          ? `macOS ${hintMajor}`
          : macMatch
            ? `macOS ${macMatch[1]}.${macMatch[2]}`
            : 'Mac';
      const gpu = getCleanGpuRenderer();
      parts.push(osVer, browser);
      if (gpu) parts.push(gpu);
      if (scr.label) parts.push(scr.label);
      return parts.join(' · ').slice(0, 140);
    }

    // 6. ChromeOS / Linux
    if (/CrOS/i.test(ua)) {
      parts.push('Chromebook', browser);
      if (scr.label) parts.push(scr.label);
      return parts.join(' · ').slice(0, 140);
    }
    if (/Linux/i.test(ua)) {
      parts.push('Linux PC', browser);
      const gpu = getCleanGpuRenderer();
      if (gpu) parts.push(gpu);
      if (scr.label) parts.push(scr.label);
      return parts.join(' · ').slice(0, 140);
    }

    return null;
  } catch {
    return null;
  }
}
