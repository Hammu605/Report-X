export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
  digest?: string | null;
}

export interface SelectedUpdateAsset {
  version: string;
  fileName: string;
  downloadUrl: string;
  fileSizeBytes: number;
  sha256?: string;
}

const ALLOWED_REDIRECT_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'objects.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

/**
 * Extracts a semver string (e.g. "1.6.0") from a Report-X release asset filename
 * matching either the Portable or Setup Windows executable variant.
 */
export function parseVersionFromAssetName(fileName: string, isPortable: boolean): string | null {
  const prefix = isPortable ? 'Report-X-Portable-' : 'Report-X-Setup-';
  if (!fileName.startsWith(prefix) || !fileName.toLowerCase().endsWith('.exe')) {
    return null;
  }
  const inner = fileName.slice(prefix.length, -4).trim();
  return /^\d+\.\d+\.\d+$/.test(inner) ? inner : null;
}

/**
 * Compares two dot-separated semver strings (returns >0 if a > b, <0 if a < b, 0 if equal).
 */
export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

/**
 * Validates that an initial GitHub release asset URL belongs strictly to `Hammu605/Report-X`.
 */
export function isAllowedRepoAssetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname.toLowerCase() !== 'github.com') return false;
    return parsed.pathname.startsWith('/Hammu605/Report-X/releases/download/');
  } catch {
    return false;
  }
}

/**
 * Validates HTTPS redirect destinations against official GitHub & CDN hosts.
 */
export function isAllowedRedirectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_REDIRECT_HOSTS.has(host)) return false;
    if (host === 'github.com') {
      return parsed.pathname.startsWith('/Hammu605/Report-X/');
    }
    if (host === 'api.github.com') {
      return parsed.pathname.startsWith('/repos/Hammu605/Report-X/');
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts a lowercase 64-char SHA-256 hex digest from GitHub's `digest` asset field (`sha256:...`).
 */
export function parseGitHubDigest(digest?: string | null): string | undefined {
  if (!digest) return undefined;
  const match = /^sha256:([a-f0-9]{64})$/i.exec(digest.trim());
  return match ? match[1].toLowerCase() : undefined;
}

/**
 * Parses a standard sha256sum manifest (`<64-hex>  <filename>`) into a basename->hash map.
 */
export function parseChecksumManifest(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (!m) continue;
    const cleanName = m[2].trim().split(/[\\/]/).pop() || '';
    if (cleanName) {
      map[cleanName] = m[1].toLowerCase();
    }
  }
  return map;
}

/**
 * Selects the highest-semver Report-X asset belonging to `Hammu605/Report-X`
 * matching the current runtime mode (Setup vs Portable).
 */
export function selectBestUpdateAsset(
  assets: GitHubReleaseAsset[],
  isPortable: boolean,
): SelectedUpdateAsset | null {
  let best: SelectedUpdateAsset | null = null;
  for (const asset of assets) {
    const version = parseVersionFromAssetName(asset.name, isPortable);
    if (!version || !asset.browser_download_url || !isAllowedRepoAssetUrl(asset.browser_download_url)) {
      continue;
    }
    if (!best || compareSemver(version, best.version) > 0) {
      best = {
        version,
        fileName: asset.name,
        downloadUrl: asset.browser_download_url,
        fileSizeBytes: Number(asset.size) || 0,
        sha256: parseGitHubDigest(asset.digest),
      };
    }
  }
  return best;
}

/**
 * Builds a Windows `cmd.exe` self-update & restart script that reads ALL paths safely
 * from environment variables (`RX_DL`, `RX_EXE`, `RX_TARGET`, `RX_LOG`) so spaces,
 * `&`, `(`, `)`, `!`, or Unicode usernames never cause shell injection or NSIS `/D=` breaks.
 */
export function buildWindowsUpdaterCmdScript(pid: number, isPortableExe: boolean): string {
  const safePid = Math.max(1, Math.floor(Number(pid) || 1));
  const lines: string[] = [
    '@echo off',
    'setlocal DisableDelayedExpansion',
    'chcp 65001 >NUL',
    'echo [%DATE% %TIME%] Starting Report-X updater > "%RX_LOG%" 2>&1',
    'set waitcount=0',
    ':waitloop',
    `tasklist /FI "PID eq ${safePid}" 2>NUL | findstr /R "\\<${safePid}\\>" >NUL`,
    'if %ERRORLEVEL%==0 (',
    '  set /a waitcount+=1',
    '  if %waitcount% GEQ 25 goto proceed',
    '  ping -n 2 127.0.0.1 >NUL',
    '  goto waitloop',
    ')',
    ':proceed',
    'ping -n 2 127.0.0.1 >NUL',
  ];

  if (isPortableExe) {
    lines.push(
      'set tries=0',
      ':copyloop',
      'copy /Y "%RX_DL%" "%RX_TARGET%" >> "%RX_LOG%" 2>&1',
      'if %ERRORLEVEL%==0 (',
      '  echo [%DATE% %TIME%] Portable EXE replaced >> "%RX_LOG%" 2>&1',
      '  start "" "%RX_TARGET%"',
      '  del /Q "%RX_DL%" >NUL 2>&1',
      '  goto cleanup',
      ')',
      'set /a tries+=1',
      'if %tries% GEQ 12 (',
      '  echo [%DATE% %TIME%] Target locked, launching downloaded Portable EXE directly >> "%RX_LOG%" 2>&1',
      '  start "" "%RX_DL%"',
      '  goto cleanup',
      ')',
      'ping -n 2 127.0.0.1 >NUL',
      'goto copyloop',
    );
  } else {
    lines.push(
      'echo [%DATE% %TIME%] Running silent Setup installer >> "%RX_LOG%" 2>&1',
      'start "" /wait "%RX_DL%" /S',
      'if %ERRORLEVEL% EQU 0 (',
      '  echo [%DATE% %TIME%] Silent Setup completed, launching app >> "%RX_LOG%" 2>&1',
      '  if exist "%RX_EXE%" (',
      '    start "" "%RX_EXE%"',
      '  ) else if exist "%LOCALAPPDATA%\\Programs\\Report-X\\Report-X.exe" (',
      '    start "" "%LOCALAPPDATA%\\Programs\\Report-X\\Report-X.exe"',
      '  ) else (',
      '    start "" "%RX_DL%"',
      '  )',
      ') else (',
      '  echo [%DATE% %TIME%] Silent Setup returned non-zero (%ERRORLEVEL%), launching interactive installer >> "%RX_LOG%" 2>&1',
      '  start "" "%RX_DL%"',
      ')',
    );
  }

  lines.push(':cleanup', 'del /Q "%~f0" >NUL 2>&1');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Builds a Windows GUI-subsystem VBScript (`wscript.exe //B //Nologo`) self-update & restart
 * helper. Unlike `cmd.exe` + `tasklist | findstr`, `wscript.exe` NEVER triggers Windows 11's
 * visible Windows Terminal popup or hangs on console pipes.
 */
export function buildWindowsUpdaterVbsScript(pid: number, isPortableExe: boolean): string {
  const safePid = Math.max(1, Math.floor(Number(pid) || 1));
  const lines: string[] = [
    'On Error Resume Next',
    'Set sh = CreateObject("WScript.Shell")',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'Set env = sh.Environment("PROCESS")',
    'dl = env("RX_DL")',
    'exePath = env("RX_EXE")',
    'targetPath = env("RX_TARGET")',
    'logPath = env("RX_LOG")',
    'Sub WriteLog(msg)',
    '  On Error Resume Next',
    '  If logPath <> "" Then',
    '    Set ts = fso.OpenTextFile(logPath, 8, True)',
    '    ts.WriteLine "[" & Now & "] " & msg',
    '    ts.Close',
    '  End If',
    'End Sub',
    'WriteLog "Starting Report-X silent updater (GUI host)"',
    'Set wmi = GetObject("winmgmts:\\\\.\\root\\cimv2")',
    'If Err.Number = 0 And IsObject(wmi) Then',
    '  For i = 1 To 25',
    `    Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE ProcessId=${safePid}")`,
    '    If Err.Number <> 0 Or procs.Count = 0 Then Exit For',
    '    WScript.Sleep 700',
    '  Next',
    'Else',
    '  Err.Clear',
    '  WScript.Sleep 2200',
    'End If',
    'WScript.Sleep 800',
  ];

  if (isPortableExe) {
    lines.push(
      'copied = False',
      'For t = 1 To 15',
      '  Err.Clear',
      '  fso.CopyFile dl, targetPath, True',
      '  If Err.Number = 0 Then',
      '    copied = True',
      '    Exit For',
      '  End If',
      '  WScript.Sleep 800',
      'Next',
      'If copied Then',
      '  WriteLog "Portable EXE replaced"',
      '  sh.Run """" & targetPath & """", 1, False',
      '  fso.DeleteFile dl, True',
      'Else',
      '  WriteLog "Target locked, launching downloaded Portable EXE directly"',
      '  sh.Run """" & dl & """", 1, False',
      'End If',
    );
  } else {
    lines.push(
      'WriteLog "Running silent Setup installer"',
      'Err.Clear',
      'rc = sh.Run("""" & dl & """ /S", 0, True)',
      'If Err.Number = 0 And rc = 0 Then',
      '  WriteLog "Silent Setup completed, launching app"',
      '  localExe = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\\Programs\\Report-X\\Report-X.exe")',
      '  If exePath <> "" And fso.FileExists(exePath) Then',
      '    sh.Run """" & exePath & """", 1, False',
      '  ElseIf fso.FileExists(localExe) Then',
      '    sh.Run """" & localExe & """", 1, False',
      '  Else',
      '    sh.Run """" & dl & """", 1, False',
      '  End If',
      'Else',
      '  WriteLog "Silent Setup returned non-zero (" & rc & "), launching interactive installer"',
      '  sh.Run """" & dl & """", 1, False',
      'End If',
    );
  }

  lines.push('fso.DeleteFile WScript.ScriptFullName, True');
  return `${lines.join('\r\n')}\r\n`;
}
