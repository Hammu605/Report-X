import { describe, expect, it } from 'vitest';
import pkg from '../package.json';

describe('Report-X scaffold', () => {
  it('configures dual Windows NSIS and Portable builds', () => {
    expect(pkg.name).toBe('report-x');
    expect(pkg.build.productName).toBe('Report-X');
    const targets = pkg.build.win.target.map((t: { target: string }) => t.target);
    expect(targets).toEqual(['nsis', 'portable']);
  });
});
