import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AccountSessionManager } from '../electron/accountSession';
import { SqliteStore } from '../electron/db/sqliteStore';
import { LabRepository } from '../electron/db/repositories';
import { createLabApiBridge, labApi, registerMutationHook } from '../src/lib/api';
import { buildReceiptPrintHtml } from '../src/shared/printTemplates';
import {
  buildWindowsUpdaterCmdScript,
  buildWindowsUpdaterVbsScript,
  compareSemver,
  isAllowedRedirectUrl,
  isAllowedRepoAssetUrl,
  parseChecksumManifest,
  parseGitHubDigest,
  parseVersionFromAssetName,
  selectBestUpdateAsset,
} from '../src/shared/updateHelpers';

describe('v1.6 Blank-Screen ContextBridge Proxy Fix, Hardened Auto-Updater & Multi-Account Session Isolation', () => {
  it('wraps non-writable, non-configurable contextBridge-like objects cleanly and keeps fallback non-thenable', async () => {
    const raw = {} as Record<string, unknown>;
    const mockGetRuntime = vi.fn(async () => ({ isPortable: false, dataDir: 'C:\\Lab', version: '1.6.0' }));
    const mockRegister = vi.fn(async () => ({ id: 'v1' }));

    Object.defineProperty(raw, 'getRuntimeInfo', {
      value: mockGetRuntime,
      writable: false,
      configurable: false,
      enumerable: true,
    });
    Object.defineProperty(raw, 'registerVisit', {
      value: mockRegister,
      writable: false,
      configurable: false,
      enumerable: true,
    });

    const mutationHook = vi.fn();
    registerMutationHook(mutationHook);

    const api = createLabApiBridge(raw as unknown as typeof window.labApi);
    const runtime = await api.getRuntimeInfo();
    expect(runtime.version).toBe('1.6.0');
    expect(mutationHook).toHaveBeenCalledTimes(0);

    await api.registerVisit({} as never);
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mutationHook).toHaveBeenCalledTimes(1);

    // Browser fallback proxy must not masquerade as a Promise
    expect((labApi as unknown as { then?: unknown }).then).toBeUndefined();
  });

  it('enforces Hammu605/Report-X repo origin, semver selection, checksum parsing, and PowerShell single-quote escaping', () => {
    expect(compareSemver('1.6.0', '1.5.0')).toBeGreaterThan(0);
    expect(compareSemver('1.10.0', '1.6.0')).toBeGreaterThan(0);
    expect(compareSemver('1.6.0', '1.6.0')).toBe(0);
    expect(compareSemver('1.4.0', '1.6.0')).toBeLessThan(0);

    expect(parseVersionFromAssetName('Report-X-Setup-1.6.0.exe', false)).toBe('1.6.0');
    expect(parseVersionFromAssetName('Report-X-Portable-1.6.0.exe', false)).toBeNull();
    expect(parseVersionFromAssetName('Report-X-Portable-1.6.0.exe', true)).toBe('1.6.0');

    expect(
      isAllowedRepoAssetUrl('https://github.com/Hammu605/Report-X/releases/download/v1.6.0/Report-X-Setup-1.6.0.exe'),
    ).toBe(true);
    expect(
      isAllowedRepoAssetUrl('https://github.com/attacker/Report-X/releases/download/v9.9.9/Report-X-Setup-9.9.9.exe'),
    ).toBe(false);
    expect(
      isAllowedRedirectUrl('https://objects.githubusercontent.com/github-production-release-asset-123/Report-X-Setup-1.6.0.exe'),
    ).toBe(true);
    expect(isAllowedRedirectUrl('https://evil.example.com/payload.exe')).toBe(false);

    const assets = [
      {
        name: 'Report-X-Setup-9.9.9.exe',
        browser_download_url: 'https://github.com/evil/Report-X/releases/download/v9.9.9/Report-X-Setup-9.9.9.exe',
        size: 1000,
      },
      {
        name: 'Report-X-Setup-1.2.0.exe',
        browser_download_url: 'https://github.com/Hammu605/Report-X/releases/download/v1.2.0/Report-X-Setup-1.2.0.exe',
        size: 80_000_000,
      },
      {
        name: 'Report-X-Setup-1.6.0.exe',
        browser_download_url: 'https://github.com/Hammu605/Report-X/releases/download/v1.6.0/Report-X-Setup-1.6.0.exe',
        size: 85_000_000,
        digest: 'sha256:' + 'a'.repeat(64),
      },
      {
        name: 'Report-X-Portable-1.6.0.exe',
        browser_download_url: 'https://github.com/Hammu605/Report-X/releases/download/v1.6.0/Report-X-Portable-1.6.0.exe',
        size: 86_000_000,
      },
    ];

    const bestSetup = selectBestUpdateAsset(assets, false);
    expect(bestSetup?.version).toBe('1.6.0');
    expect(bestSetup?.fileName).toBe('Report-X-Setup-1.6.0.exe');
    expect(bestSetup?.sha256).toBe('a'.repeat(64));

    const bestPortable = selectBestUpdateAsset(assets, true);
    expect(bestPortable?.version).toBe('1.6.0');
    expect(bestPortable?.fileName).toBe('Report-X-Portable-1.6.0.exe');

    expect(parseGitHubDigest('SHA256:' + 'B'.repeat(64))).toBe('b'.repeat(64));
    expect(
      parseChecksumManifest(`${'c'.repeat(64)}  Report-X-Setup-1.6.0.exe\n${'d'.repeat(64)} *Report-X-Portable-1.6.0.exe`),
    ).toEqual({
      'Report-X-Setup-1.6.0.exe': 'c'.repeat(64),
      'Report-X-Portable-1.6.0.exe': 'd'.repeat(64),
    });

    const setupCmd = buildWindowsUpdaterCmdScript(4321, false);
    expect(setupCmd).toContain('PID eq 4321');
    expect(setupCmd).toContain('"%RX_DL%" /S');
    expect(setupCmd).toContain('"%RX_EXE%"');
    expect(setupCmd).not.toContain('--updated');
    expect(setupCmd).not.toContain('/D=');

    const portableCmd = buildWindowsUpdaterCmdScript(9876, true);
    expect(portableCmd).toContain('copy /Y "%RX_DL%" "%RX_TARGET%"');
    expect(portableCmd).toContain('start "" "%RX_TARGET%"');
    expect(portableCmd).toContain('start "" "%RX_DL%"');

    const setupVbs = buildWindowsUpdaterVbsScript(4321, false);
    expect(setupVbs).toContain('ProcessId=4321');
    expect(setupVbs).toContain(' /S", 0, True');
    expect(setupVbs).not.toContain('findstr');

    const portableVbs = buildWindowsUpdaterVbsScript(9876, true);
    expect(portableVbs).toContain('fso.CopyFile dl, targetPath, True');
    expect(portableVbs).not.toContain('findstr');
  });

  it('isolates local SQLite DB per signed-in Gmail UID, claims legacy DB once, and blocks access when signed out', async () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v16-acct-'));
    try {
      // Seed a pre-v1.6 legacy report-x.db containing a patient
      const legacyDbPath = path.join(tmpBase, 'report-x.db');
      const legacyStore = await SqliteStore.open(legacyDbPath, path.join(tmpBase, 'backups'));
      const legacyRepo = new LabRepository(legacyStore);
      const groups = legacyRepo.listTestGroups();
      legacyRepo.registerVisit({
        patient: {
          title: 'Mr.',
          fullName: 'Account A Legacy Patient',
          age: 35,
          ageUnit: 'Years',
          gender: 'Male',
          mobile: '9876543210',
        },
        customRefererName: 'SELF',
        doctorName: '',
        partnerPriceApplied: false,
        isHomeCollection: false,
        collectionSlot: '',
        collectionAddress: '',
        visitDiscount: 0,
        payments: [],
        visitDate: '2026-12-22',
        items: [{ kind: 'group', id: groups[0].id, itemDiscount: 0 }],
      });
      legacyStore.persist();
      legacyStore.close();

      const mgr = new AccountSessionManager(tmpBase);

      // Must reject repo/store access before authentication
      expect(() => mgr.getRepo()).toThrow(/Authentication required/i);
      expect(() => mgr.getStore()).toThrow(/Authentication required/i);

      // User A logs in -> claims legacy DB once with safety backup
      const resA = await mgr.activateSession('userUidAlpha123');
      expect(resA.migratedLegacy).toBe(true);
      expect(fs.existsSync(path.join(tmpBase, 'backups', 'report-x.pre-v1.6-backup.db'))).toBe(true);
      expect(mgr.getRepo().listPatients({}).length).toBe(1);

      // Sign out locks repo again
      mgr.clearSession();
      expect(() => mgr.getRepo()).toThrow(/Authentication required/i);

      // User B logs in on same PC -> isolated empty patient list, zero leak from User A!
      const resB = await mgr.activateSession('userUidBeta456');
      expect(resB.migratedLegacy).toBe(false);
      expect(mgr.getRepo().listPatients({}).length).toBe(0);

      mgr.clearSession();
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('rotates visit reportToken cleanly for QR collision recovery and embeds QR on receipts', async () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v161-qr-'));
    try {
      const store = await SqliteStore.open(path.join(tmpBase, 'qr.db'), path.join(tmpBase, 'backups'));
      const repo = new LabRepository(store);
      const settings = repo.getSettings();
      const group = repo.listTestGroups()[0];

      const visit = repo.registerVisit({
        patient: {
          title: 'Mrs.',
          fullName: 'QR Patient',
          age: 29,
          ageUnit: 'Years',
          gender: 'Female',
          mobile: '9876500001',
        },
        customRefererName: 'SELF',
        doctorName: '',
        partnerPriceApplied: false,
        isHomeCollection: false,
        collectionSlot: '',
        collectionAddress: '',
        visitDiscount: 0,
        payments: [],
        visitDate: '2026-12-22',
        items: [{ kind: 'group', id: group.id, itemDiscount: 0 }],
      });

      const oldToken = visit.reportToken!;
      expect(oldToken).toMatch(/^[A-Za-z0-9_-]{24,64}$/);

      const newToken = repo.rotateVisitReportToken(visit.id);
      expect(newToken).toMatch(/^[A-Za-z0-9_-]{24,64}$/);
      expect(newToken).not.toBe(oldToken);

      const refreshed = repo.getPatientDetail(visit.id);
      expect(refreshed.reportToken).toBe(newToken);

      const receiptHtml = buildReceiptPrintHtml(
        refreshed,
        { ...settings, showQrCode: true, paymentUpiId: 'labowner@okicici' },
        'a4',
      );
      expect(receiptHtml).toContain('UPI: labowner@okicici');
      expect(receiptHtml).not.toContain('Scan to Pay');
      expect(receiptHtml).not.toContain(`/?t=${newToken}`);
      expect(receiptHtml).toContain('<svg');

      store.close();
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});
