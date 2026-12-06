export interface TestGroupValidationInput {
  code: string;
  name: string;
  parameters: Array<{
    code: string;
    name: string;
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

  const seenParamCodes = new Set<string>();
  for (const p of input.parameters) {
    if (!p.code.trim()) return 'Every parameter must have a Code.';
    if (!p.name.trim()) return 'Every parameter must have a Name.';
    const upper = p.code.trim().toUpperCase();
    if (seenParamCodes.has(upper)) {
      return `Duplicate parameter code: ${upper}`;
    }
    seenParamCodes.add(upper);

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
