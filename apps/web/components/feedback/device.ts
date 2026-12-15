/** Browser family, version, OS and screen size, read in the browser. The server cleans it again; the full user-agent is never sent. */
export function readDevice(): { browser?: string; version?: string; os?: string; screen?: string } {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const pick = (re: RegExp) => ua.match(re);
  let browser: string | undefined; let version: string | undefined;
  const edge = pick(/Edg\/([\d.]+)/), chrome = pick(/(?:Chrome|CriOS)\/([\d.]+)/), firefox = pick(/(?:Firefox|FxiOS)\/([\d.]+)/), safari = pick(/Version\/([\d.]+).*Safari/);
  if (edge) { browser = 'Edge'; version = edge[1]; } else if (chrome) { browser = 'Chrome'; version = chrome[1]; } else if (firefox) { browser = 'Firefox'; version = firefox[1]; } else if (safari) { browser = 'Safari'; version = safari[1]; }
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : undefined;
  const screen = typeof window === 'undefined' ? undefined : `${window.screen.width}x${window.screen.height}`;
  return { browser, version: version?.split('.')[0], os, screen };
}
