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
 * Escapes a literal value for single-quoted PowerShell strings (`'` -> `''`).
 */
export function toPowerShellSingleQuoted(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}
