import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateTestGroupInput } from '../src/lib/catalogueValidation';

describe('catalogue validation and Windows CI workflow', () => {
  it('validates test group codes and reference range bounds', () => {
    expect(
      validateTestGroupInput({
        code: '',
        name: 'Test',
        parameters: [],
      }),
    ).toBe('Test Group Code is required.');

    expect(
      validateTestGroupInput({
        code: 'T1',
        name: 'Test',
        parameters: [
          {
            code: 'P1',
            name: 'Param 1',
            ranges: [{ ageMinDays: 100, ageMaxDays: 10, low: 5, high: 10 }],
          },
        ],
      }),
    ).toContain('Age min');

    expect(
      validateTestGroupInput({
        code: 'T1',
        name: 'Test',
        parameters: [
          {
            code: 'P1',
            name: 'Param 1',
            ranges: [{ ageMinDays: 0, ageMaxDays: 45000, low: 20, high: 10 }],
          },
        ],
      }),
    ).toContain('Low reference');

    expect(
      validateTestGroupInput({
        code: 'T1',
        name: 'Test',
        parameters: [
          {
            code: 'P1',
            name: 'Param 1',
            ranges: [{ ageMinDays: 0, ageMaxDays: 45000, low: 10, high: 20 }],
          },
        ],
      }),
    ).toBeNull();
  });

  it('configures Windows CI workflow with pnpm, test, build, dist, and .exe release upload', () => {
    const wfPath = path.join(process.cwd(), '.github', 'workflows', 'build-windows-exe.yml');
    expect(fs.existsSync(wfPath)).toBe(true);
    const content = fs.readFileSync(wfPath, 'utf8');
    expect(content).toContain('windows-latest');
    expect(content).toContain('pnpm');
    expect(content).toContain('pnpm test');
    expect(content).toContain('pnpm run build');
    expect(content).toContain('pnpm run dist');
    expect(content).toContain('dist-electron/*.exe');
  });
});
