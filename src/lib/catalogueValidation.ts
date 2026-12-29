import type { ReportType } from '../shared/types';

export interface TestGroupValidationInput {
  code: string;
  name: string;
  reportType?: ReportType;
  mrp?: number;
  partnerPrice?: number;
  parameters: Array<{
    code: string;
    name: string;
    isSectionLabel?: boolean;
    ranges: Array<{
      ageMinDays: number;
      ageMaxDays: number;
      low?: number | null;
      high?: number | null;
    }>;
  }>;
}

export function validateTestGroupInput(input: TestGroupValidationInput): string | null {
  if (!input.code.trim()) return 'Test Group Code is required.';
  if (!input.name.trim()) return 'Test Group Name is required.';
  if (input.mrp !== undefined && (!Number.isFinite(input.mrp) || input.mrp < 0)) {
    return 'MRP must be 0 or greater.';
  }
  if (input.partnerPrice !== undefined && (!Number.isFinite(input.partnerPrice) || input.partnerPrice < 0)) {
    return 'Partner Rate must be 0 or greater.';
  }
  if (input.reportType !== 'PLAIN_TEXT' && input.parameters.length === 0) {
    return 'Add at least 1 parameter (or switch Report Type to Plain Text / Narrative).';
  }

  const seenParamCodes = new Set<string>();
  for (const p of input.parameters) {
    if (!p.code.trim()) return 'Every parameter must have a Code.';
    if (!p.name.trim()) return 'Every parameter must have a Name.';
    const upper = p.code.trim().toUpperCase();
    if (seenParamCodes.has(upper)) {
      return `Duplicate parameter code: ${upper}`;
    }
    seenParamCodes.add(upper);

    if (p.isSectionLabel) continue;

    for (const r of p.ranges) {
      if (!Number.isFinite(r.ageMinDays) || r.ageMinDays < 0) {
        return `Invalid Age min (${r.ageMinDays}) in ${p.name}.`;
      }
      if (!Number.isFinite(r.ageMaxDays) || r.ageMaxDays < 0) {
        return `Invalid Age max (${r.ageMaxDays}) in ${p.name}.`;
      }
      if (r.ageMinDays > r.ageMaxDays) {
        return `Age min (${r.ageMinDays}d) cannot exceed Age max (${r.ageMaxDays}d) in ${p.name}.`;
      }
      if (r.low !== null && r.low !== undefined && !Number.isFinite(r.low)) {
        return `Invalid Low reference bound in ${p.name}.`;
      }
      if (r.high !== null && r.high !== undefined && !Number.isFinite(r.high)) {
        return `Invalid High reference bound in ${p.name}.`;
      }
      if (
        r.low !== null &&
        r.low !== undefined &&
        r.high !== null &&
        r.high !== undefined &&
        r.low > r.high
      ) {
        return `Low reference (${r.low}) cannot exceed High reference (${r.high}) in ${p.name}.`;
      }
    }
  }
  return null;
}
