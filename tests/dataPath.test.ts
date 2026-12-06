import { describe, expect, it } from 'vitest';
import { resolveDataDirectory } from '../electron/dataPath';

describe('resolveDataDirectory', () => {
  it('uses PORTABLE_EXECUTABLE_DIR/Report-X-Data when writable and falls back to userData when read-only', () => {
    const portable = resolveDataDirectory(
      { PORTABLE_EXECUTABLE_DIR: '/tmp/usb-reportx' },
      '/tmp/appdata/Report-X',
      () => true,
    );
    expect(portable.isPortable).toBe(true);
    expect(portable.dataDir).toContain('Report-X-Data');

    const ro = resolveDataDirectory(
      { PORTABLE_EXECUTABLE_DIR: '/readonly/reportx' },
      '/tmp/appdata/Report-X',
      () => false,
    );
    expect(ro).toEqual({ dataDir: '/tmp/appdata/Report-X', isPortable: false });

    const installed = resolveDataDirectory({}, '/tmp/appdata/Report-X', () => true);
    expect(installed).toEqual({ dataDir: '/tmp/appdata/Report-X', isPortable: false });
  });
});
