import type { ParameterInputType, RangeGender, ReportType } from '../types';

export interface SeedRange {
  gender: RangeGender;
  ageMinDays: number;
  ageMaxDays: number;
  low?: number | null;
  high?: number | null;
  displayText: string;
}

export interface SeedParameter {
  code: string;
  sectionHeading: string;
  name: string;
  unit: string;
  inputType: ParameterInputType;
  options?: string[];
  formula?: string;
  method?: string;
  ranges: SeedRange[];
}

export interface SeedTestGroup {
  code: string;
  name: string;
  nameOnReport?: string;
  reportType?: ReportType;
  defaultPlainText?: string;
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
  defaultRemarks?: string;
  parameters: SeedParameter[];
}

export interface SeedTestPackage {
  code: string;
  name: string;
  description: string;
  mrp: number;
  partnerPrice: number;
  groupCodes: string[];
}

export const ALL_AGES = { ageMinDays: 0, ageMaxDays: 45000 };
export const ADULT = { ageMinDays: 4380, ageMaxDays: 45000 };
