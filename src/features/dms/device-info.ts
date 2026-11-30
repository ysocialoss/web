export type DeviceKind = "phone" | "tablet" | "desktop";

export type DeviceEnvironment = {
  userAgent: string;
  platform?: string;
  mobile?: boolean;
  maxTouchPoints?: number;
};

const defaultLabel = /^Browser [0-9A-F]{6}$/;

export const isDefaultLabel = (label: string) => defaultLabel.test(label);

function browserOf(userAgent: string) {
  if (/\bEdg(?:e|A|iOS)?\//.test(userAgent)) return "Edge";
  if (/\bOPR\/|\bOpera\b/.test(userAgent)) return "Opera";
  if (/SamsungBrowser\//.test(userAgent)) return "Samsung Internet";
  if (/\bFirefox\/|\bFxiOS\//.test(userAgent)) return "Firefox";
  if (/Chrome\/|\bCriOS\//.test(userAgent)) return "Chrome";
  if (/\bSafari\//.test(userAgent)) return "Safari";
  return "Browser";
}

function systemOf(userAgent: string, platform: string, touch: boolean) {
  if (/iPhone|iPod/.test(userAgent)) return { name: "iPhone", kind: "phone" as const };
  if (/iPad/.test(userAgent) || (/Mac/.test(platform) && touch)) return { name: "iPad", kind: "tablet" as const };
  if (/Android/.test(userAgent)) {
    return { name: "Android", kind: /Mobile/.test(userAgent) ? "phone" as const : "tablet" as const };
  }
  if (/CrOS/.test(userAgent)) return { name: "ChromeOS", kind: "desktop" as const };
  if (/Windows/.test(userAgent) || /Win/.test(platform)) return { name: "Windows", kind: "desktop" as const };
  if (/Mac/.test(userAgent) || /Mac/.test(platform)) return { name: "macOS", kind: "desktop" as const };
  if (/Linux|X11/.test(userAgent) || /Linux/.test(platform)) return { name: "Linux", kind: "desktop" as const };
  return { name: "", kind: "desktop" as const };
}

export function describeDevice(environment: DeviceEnvironment): { kind: DeviceKind; label: string } {
  const { userAgent, platform = "", mobile, maxTouchPoints = 0 } = environment;
  const system = systemOf(userAgent, platform, maxTouchPoints > 1);
  const kind = system.kind === "desktop" && mobile ? "phone" : system.kind;
  const browser = browserOf(userAgent);
  const label = system.name ? `${browser} on ${system.name}` : browser;
  return { kind, label };
}

type NavigatorWithData = Navigator & { userAgentData?: { mobile?: boolean; platform?: string } };

export function detectDevice() {
  const data = navigator as NavigatorWithData;
  return describeDevice({
    userAgent: navigator.userAgent,
    platform: data.userAgentData?.platform ?? navigator.platform,
    mobile: data.userAgentData?.mobile,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}
