import fs from 'node:fs';
import path from 'node:path';

export function defaultIsDirWritable(dir: string): boolean {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.probe-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

export function resolveDataDirectory(
  env: Record<string, string | undefined>,
  userDataDir: string,
  isWritableFn: (dir: string) => boolean = defaultIsDirWritable,
): { dataDir: string; isPortable: boolean } {
  const portableRoot = env.PORTABLE_EXECUTABLE_DIR?.trim();
  if (portableRoot) {
    const candidate = path.join(portableRoot, 'Report-X-Data');
    if (isWritableFn(candidate)) {
      return { dataDir: candidate, isPortable: true };
    }
  }
  return { dataDir: userDataDir, isPortable: false };
}
