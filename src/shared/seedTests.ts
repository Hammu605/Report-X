import type { ParameterInputType, RangeGender } from './types';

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
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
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

const ALL_AGES = { ageMinDays: 0, ageMaxDays: 45000 };
const ADULT = { ageMinDays: 4380, ageMaxDays: 45000 };

export const SEED_TEST_GROUPS: SeedTestGroup[] = [
  {
    code: 'CBCCWE101',
    name: 'Complete Blood Count (CBC) / WITH ESR',
    category: 'Haematology',
    mrp: 350,
    partnerPrice: 220,
    sampleType: 'EDTA Whole Blood',
    defaultMethod: 'Automated Cell Counter & Westergren',
    parameters: [
      {
        code: 'HB',
        sectionHeading: 'RBC PARAMETERS',
        name: 'Haemoglobin',
        unit: 'g/dL',
        inputType: 'numeric',
        ranges: [
          { gender: 'Any', ageMinDays: 0, ageMaxDays: 28, low: 14.0, high: 24.0, displayText: '14.0 - 24.0' },
          { gender: 'Male', ...ADULT, low: 13.0, high: 17.0, displayText: '13.0 - 17.0' },
          { gender: 'Female', ...ADULT, low: 12.0, high: 15.0, displayText: '12.0 - 15.0' },
          { gender: 'Any', ageMinDays: 29, ageMaxDays: 4379, low: 11.0, high: 14.5, displayText: '11.0 - 14.5' },
        ],
      },
      {
        code: 'RBC',
        sectionHeading: 'RBC PARAMETERS',
        name: 'Total R.B.C Count',
        unit: '10^6/µL',
        inputType: 'numeric',
        ranges: [
          { gender: 'Male', ...ALL_AGES, low: 4.5, high: 5.9, displayText: '4.5 - 5.9' },
          { gender: 'Female', ...ALL_AGES, low: 3.5, high: 5.0, displayText: '3.5 - 5.0' },
        ],
      },
      {
        code: 'PCV',
        sectionHeading: 'RBC PARAMETERS',
        name: 'PCV (HCT)',
        unit: '%',
        inputType: 'numeric',
        ranges: [
          { gender: 'Male', ...ALL_AGES, low: 40, high: 50, displayText: '40 - 50' },
          { gender: 'Female', ...ALL_AGES, low: 35, high: 45, displayText: '35 - 45' },
        ],
      },
      {
        code: 'MCV',
        sectionHeading: 'RBC PARAMETERS',
        name: 'MCV',
        unit: 'fL',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 83, high: 101, displayText: '83 - 101' }],
      },
      {
        code: 'MCH',
        sectionHeading: 'RBC PARAMETERS',
        name: 'MCH',
        unit: 'pg',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 27, high: 32, displayText: '27 - 32' }],
      },
      {
        code: 'MCHC',
        sectionHeading: 'RBC PARAMETERS',
        name: 'MCHC',
        unit: 'g/dL',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 31.5, high: 34.5, displayText: '31.5 - 34.5' }],
      },
      {
        code: 'RDWCV',
        sectionHeading: 'RBC PARAMETERS',
        name: 'RDW-(CV)',
        unit: '%',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 11.6, high: 14.6, displayText: '11.6 - 14.6' }],
      },
      {
        code: 'TLC',
        sectionHeading: 'WBC PARAMETERS',
        name: 'Total Leukocyte Count (TLC)',
        unit: '10^3/µL',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 4.0, high: 10.0, displayText: '4.0 - 10.0' }],
      },
      {
        code: 'NEUT',
        sectionHeading: 'DIFFERENTIAL LEUCOCYTE COUNT',
        name: 'Neutrophils',
        unit: '%',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 40, high: 80, displayText: '40 - 80' }],
      },
      {
        code: 'LYMPH',
        sectionHeading: 'DIFFERENTIAL LEUCOCYTE COUNT',
        name: 'Lymphocytes',
        unit: '%',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 20, high: 40, displayText: '20 - 40' }],
      },
      {
        code: 'MONO',
        sectionHeading: 'DIFFERENTIAL LEUCOCYTE COUNT',
        name: 'Monocytes',
        unit: '%',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 2, high: 10, displayText: '2 - 10' }],
      },
      {
        code: 'EOS',
        sectionHeading: 'DIFFERENTIAL LEUCOCYTE COUNT',
        name: 'Eosinophils',
        unit: '%',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 1, high: 6, displayText: '1 - 6' }],
      },
      {
        code: 'BASO',
        sectionHeading: 'DIFFERENTIAL LEUCOCYTE COUNT',
        name: 'Basophils',
        unit: '%',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 0, high: 2, displayText: '0 - 2' }],
      },
      {
        code: 'PLT',
        sectionHeading: 'PLATELET PARAMETERS',
        name: 'Platelet Count',
        unit: '10^3/µL',
        inputType: 'numeric',
        ranges: [{ gender: 'Any', ...ALL_AGES, low: 150, high: 410, displayText: '150 - 410' }],
      },
      {
        code: 'ESR',
        sectionHeading: 'ESR',
        name: 'ESR (1st Hour)',
        unit: 'mm/hr',
        inputType: 'numeric',
        ranges: [
          { gender: 'Male', ...ALL_AGES, low: 0, high: 15, displayText: '0 - 15' },
          { gender: 'Female', ...ALL_AGES, low: 0, high: 20, displayText: '0 - 20' },
        ],
      },
    ],
  },
  {
    code: 'LFT101',
    name: 'Liver Function Test (LFT)',
    category: 'Biochemistry Report',
    mrp: 550,
    partnerPrice: 320,
    sampleType: 'Serum (SST)',
    defaultMethod: 'Photometry',
    parameters: [
      { code: 'TBIL', sectionHeading: 'BILIRUBIN', name: 'Bilirubin Total', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0.2, high: 1.2, displayText: '0.2 - 1.2' }] },
      { code: 'DBIL', sectionHeading: 'BILIRUBIN', name: 'Bilirubin Direct', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0.0, high: 0.3, displayText: '0.0 - 0.3' }] },
      { code: 'IBIL', sectionHeading: 'BILIRUBIN', name: 'Bilirubin Indirect', unit: 'mg/dL', inputType: 'numeric', formula: 'TBIL - DBIL', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0.1, high: 0.9, displayText: '0.1 - 0.9' }] },
      { code: 'SGOT', sectionHeading: 'LIVER ENZYMES', name: 'SGOT (AST)', unit: 'U/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 5, high: 40, displayText: '5 - 40' }] },
      { code: 'SGPT', sectionHeading: 'LIVER ENZYMES', name: 'SGPT (ALT)', unit: 'U/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 5, high: 45, displayText: '5 - 45' }] },
      { code: 'ALP', sectionHeading: 'LIVER ENZYMES', name: 'Alkaline Phosphatase (ALP)', unit: 'U/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 40, high: 130, displayText: '40 - 130' }] },
      { code: 'TP', sectionHeading: 'PROTEINS', name: 'Total Protein', unit: 'g/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 6.0, high: 8.3, displayText: '6.0 - 8.3' }] },
      { code: 'ALB', sectionHeading: 'PROTEINS', name: 'Serum Albumin', unit: 'g/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 3.5, high: 5.2, displayText: '3.5 - 5.2' }] },
      { code: 'GLOB', sectionHeading: 'PROTEINS', name: 'Serum Globulin', unit: 'g/dL', inputType: 'numeric', formula: 'TP - ALB', ranges: [{ gender: 'Any', ...ALL_AGES, low: 2.0, high: 3.5, displayText: '2.0 - 3.5' }] },
      { code: 'AGR', sectionHeading: 'PROTEINS', name: 'A : G Ratio', unit: '', inputType: 'numeric', formula: 'ALB / GLOB', ranges: [{ gender: 'Any', ...ALL_AGES, low: 1.0, high: 2.2, displayText: '1.0 - 2.2' }] },
    ],
  },
  {
    code: 'KFT101',
    name: 'Kidney Function Test (KFT / RFT)',
    category: 'Biochemistry Report',
    mrp: 500,
    partnerPrice: 300,
    sampleType: 'Serum (SST)',
    defaultMethod: 'Photometry / ISE',
    parameters: [
      { code: 'UREA', sectionHeading: '', name: 'Blood Urea', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 15, high: 45, displayText: '15 - 45' }] },
      { code: 'BUN', sectionHeading: '', name: 'Blood Urea Nitrogen (BUN)', unit: 'mg/dL', inputType: 'numeric', formula: 'UREA / 2.14', ranges: [{ gender: 'Any', ...ALL_AGES, low: 7, high: 21, displayText: '7 - 21' }] },
      { code: 'CREAT', sectionHeading: '', name: 'Serum Creatinine', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Male', ...ALL_AGES, low: 0.7, high: 1.3, displayText: '0.7 - 1.3' }, { gender: 'Female', ...ALL_AGES, low: 0.6, high: 1.1, displayText: '0.6 - 1.1' }] },
      { code: 'UA', sectionHeading: '', name: 'Uric Acid', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Male', ...ALL_AGES, low: 3.5, high: 7.2, displayText: '3.5 - 7.2' }, { gender: 'Female', ...ALL_AGES, low: 2.6, high: 6.0, displayText: '2.6 - 6.0' }] },
      { code: 'NA', sectionHeading: 'ELECTROLYTES', name: 'Sodium (Na+)', unit: 'mmol/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 136, high: 145, displayText: '136 - 145' }] },
      { code: 'K', sectionHeading: 'ELECTROLYTES', name: 'Potassium (K+)', unit: 'mmol/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 3.5, high: 5.1, displayText: '3.5 - 5.1' }] },
      { code: 'CL', sectionHeading: 'ELECTROLYTES', name: 'Chloride (Cl-)', unit: 'mmol/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 98, high: 107, displayText: '98 - 107' }] },
    ],
  },
  {
    code: 'LIP101',
    name: 'Lipid Profile',
    category: 'Biochemistry Report',
    mrp: 600,
    partnerPrice: 350,
    sampleType: 'Fasting Serum',
    defaultMethod: 'Enzymatic Photometry',
    parameters: [
      { code: 'TC', sectionHeading: '', name: 'Total Cholesterol', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0, high: 200, displayText: 'Desirable < 200' }] },
      { code: 'TG', sectionHeading: '', name: 'Triglycerides', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0, high: 150, displayText: 'Normal < 150' }] },
      { code: 'HDL', sectionHeading: '', name: 'HDL Cholesterol', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 40, high: 60, displayText: '40 - 60' }] },
      { code: 'VLDL', sectionHeading: '', name: 'VLDL Cholesterol', unit: 'mg/dL', inputType: 'numeric', formula: 'TG / 5', ranges: [{ gender: 'Any', ...ALL_AGES, low: 5, high: 30, displayText: '5 - 30' }] },
      { code: 'LDL', sectionHeading: '', name: 'LDL Cholesterol (Calculated)', unit: 'mg/dL', inputType: 'numeric', formula: 'TC - HDL - (TG / 5)', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0, high: 100, displayText: 'Optimal < 100' }] },
      { code: 'TCRATIO', sectionHeading: '', name: 'Total Cholesterol / HDL Ratio', unit: 'Ratio', inputType: 'numeric', formula: 'TC / HDL', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0, high: 4.5, displayText: '< 4.5' }] },
    ],
  },
  {
    code: 'THY101',
    name: 'Thyroid Profile (T3, T4, TSH)',
    category: 'Immunoassay / Endocrinology',
    mrp: 550,
    partnerPrice: 300,
    sampleType: 'Serum (SST)',
    defaultMethod: 'CLIA',
    parameters: [
      { code: 'T3', sectionHeading: '', name: 'Total T3 (Triiodothyronine)', unit: 'ng/mL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0.8, high: 2.0, displayText: '0.8 - 2.0' }] },
      { code: 'T4', sectionHeading: '', name: 'Total T4 (Thyroxine)', unit: 'µg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 5.1, high: 14.1, displayText: '5.1 - 14.1' }] },
      { code: 'TSH', sectionHeading: '', name: 'TSH (Thyroid Stimulating Hormone)', unit: 'µIU/mL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0.27, high: 4.2, displayText: '0.27 - 4.20' }] },
    ],
  },
  {
    code: 'URM101',
    name: 'Urine Routine & Microscopy (Urine R/M)',
    category: 'Clinical Pathology',
    mrp: 150,
    partnerPrice: 80,
    sampleType: 'Mid-stream Urine',
    defaultMethod: 'Dipstick & Microscopy',
    parameters: [
      { code: 'UCOL', sectionHeading: 'PHYSICAL EXAMINATION', name: 'Colour', unit: '', inputType: 'select', options: ['Pale Yellow', 'Yellow', 'Dark Yellow', 'Reddish', 'Clear'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Pale Yellow' }] },
      { code: 'UAPP', sectionHeading: 'PHYSICAL EXAMINATION', name: 'Appearance', unit: '', inputType: 'select', options: ['Clear', 'Slightly Turbid', 'Turbid'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Clear' }] },
      { code: 'UPH', sectionHeading: 'CHEMICAL EXAMINATION', name: 'pH', unit: '', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 4.5, high: 8.0, displayText: '4.5 - 8.0' }] },
      { code: 'USG', sectionHeading: 'CHEMICAL EXAMINATION', name: 'Specific Gravity', unit: '', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 1.005, high: 1.03, displayText: '1.005 - 1.030' }] },
      { code: 'UPROT', sectionHeading: 'CHEMICAL EXAMINATION', name: 'Urine Protein (Albumin)', unit: '', inputType: 'select', options: ['Absent', 'Trace', '+', '++', '+++'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Absent' }] },
      { code: 'UGLU', sectionHeading: 'CHEMICAL EXAMINATION', name: 'Urine Glucose', unit: '', inputType: 'select', options: ['Absent', 'Trace', '+', '++', '+++'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Absent' }] },
      { code: 'UPUS', sectionHeading: 'MICROSCOPIC EXAMINATION', name: 'Pus Cells', unit: '/HPF', inputType: 'text', ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '0 - 5 /HPF' }] },
      { code: 'URBC', sectionHeading: 'MICROSCOPIC EXAMINATION', name: 'Red Blood Cells', unit: '/HPF', inputType: 'text', ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Nil' }] },
      { code: 'UEPI', sectionHeading: 'MICROSCOPIC EXAMINATION', name: 'Epithelial Cells', unit: '/HPF', inputType: 'text', ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '0 - 4 /HPF' }] },
    ],
  },
  {
    code: 'WSMWT101',
    name: 'WIDAL SLIDE METHOD WITH TABLE',
    category: 'Serology',
    mrp: 200,
    partnerPrice: 120,
    sampleType: 'Serum (SST)',
    defaultMethod: 'Slide Agglutination',
    parameters: [
      { code: 'STYO', sectionHeading: 'SALMONELLA ANTIGENS', name: 'Salmonella Typhi "O"', unit: 'Titre', inputType: 'select', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '< 1:80' }] },
      { code: 'STYH', sectionHeading: 'SALMONELLA ANTIGENS', name: 'Salmonella Typhi "H"', unit: 'Titre', inputType: 'select', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '< 1:80' }] },
      { code: 'SPAH', sectionHeading: 'SALMONELLA ANTIGENS', name: 'Salmonella Paratyphi "AH"', unit: 'Titre', inputType: 'select', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '< 1:80' }] },
      { code: 'SPBH', sectionHeading: 'SALMONELLA ANTIGENS', name: 'Salmonella Paratyphi "BH"', unit: 'Titre', inputType: 'select', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '< 1:80' }] },
    ],
  },
  {
    code: 'FBS101',
    name: 'Blood Sugar Fasting (FBS)',
    category: 'Biochemistry Report',
    mrp: 80,
    partnerPrice: 40,
    sampleType: 'Fluoride Plasma',
    defaultMethod: 'GOD-POD',
    parameters: [
      { code: 'FBS', sectionHeading: '', name: 'Fasting Blood Glucose', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 70, high: 100, displayText: '70 - 100' }] },
    ],
  },
  {
    code: 'PPBS101',
    name: 'Blood Sugar Post Prandial (PPBS)',
    category: 'Biochemistry Report',
    mrp: 80,
    partnerPrice: 40,
    sampleType: 'Fluoride Plasma',
    defaultMethod: 'GOD-POD',
    parameters: [
      { code: 'PPBS', sectionHeading: '', name: 'Post Prandial Blood Glucose (2 hrs)', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 70, high: 140, displayText: '70 - 140' }] },
    ],
  },
  {
    code: 'RBS101',
    name: 'Blood Sugar Random (RBS)',
    category: 'Biochemistry Report',
    mrp: 80,
    partnerPrice: 40,
    sampleType: 'Fluoride Plasma',
    defaultMethod: 'GOD-POD',
    parameters: [
      { code: 'RBS', sectionHeading: '', name: 'Random Blood Glucose', unit: 'mg/dL', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 70, high: 140, displayText: '70 - 140' }] },
    ],
  },
  {
    code: 'HBA1C101',
    name: 'HbA1c (Glycated Haemoglobin)',
    category: 'Biochemistry Report',
    mrp: 450,
    partnerPrice: 280,
    sampleType: 'EDTA Whole Blood',
    defaultMethod: 'HPLC',
    parameters: [
      { code: 'HBA1C', sectionHeading: '', name: 'HbA1c', unit: '%', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 4.0, high: 5.6, displayText: 'Normal: < 5.7 | Prediabetes: 5.7 - 6.4 | Diabetes: >= 6.5' }] },
      { code: 'EAG', sectionHeading: '', name: 'Estimated Average Glucose (eAG)', unit: 'mg/dL', inputType: 'numeric', formula: '28.7 * HBA1C - 46.7', ranges: [{ gender: 'Any', ...ALL_AGES, low: 70, high: 126, displayText: '70 - 126' }] },
    ],
  },
  {
    code: 'ELEC101',
    name: 'Serum Electrolytes (Na, K, Cl)',
    category: 'Biochemistry Report',
    mrp: 350,
    partnerPrice: 200,
    sampleType: 'Serum (SST)',
    defaultMethod: 'ISE',
    parameters: [
      { code: 'ENA', sectionHeading: '', name: 'Sodium (Na+)', unit: 'mmol/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 136, high: 145, displayText: '136 - 145' }] },
      { code: 'EK', sectionHeading: '', name: 'Potassium (K+)', unit: 'mmol/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 3.5, high: 5.1, displayText: '3.5 - 5.1' }] },
      { code: 'ECL', sectionHeading: '', name: 'Chloride (Cl-)', unit: 'mmol/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 98, high: 107, displayText: '98 - 107' }] },
    ],
  },
  {
    code: 'EH4501',
    name: 'ESR 1hr',
    category: 'Haematology',
    mrp: 100,
    partnerPrice: 60,
    sampleType: 'EDTA Whole Blood',
    defaultMethod: 'Westergren',
    parameters: [
      { code: 'ESR1', sectionHeading: '', name: 'ESR (1st Hour)', unit: 'mm/hr', inputType: 'numeric', ranges: [{ gender: 'Male', ...ALL_AGES, low: 0, high: 15, displayText: '0 - 15' }, { gender: 'Female', ...ALL_AGES, low: 0, high: 20, displayText: '0 - 20' }] },
    ],
  },
  {
    code: 'DENG101',
    name: 'Dengue Profile (NS1, IgM, IgG)',
    category: 'Serology',
    mrp: 900,
    partnerPrice: 550,
    sampleType: 'Serum (SST)',
    defaultMethod: 'Rapid Immunochromatography',
    parameters: [
      { code: 'DNS1', sectionHeading: '', name: 'Dengue NS1 Antigen', unit: '', inputType: 'select', options: ['Negative', 'Positive'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Negative' }] },
      { code: 'DIGM', sectionHeading: '', name: 'Dengue IgM Antibody', unit: '', inputType: 'select', options: ['Negative', 'Positive'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Negative' }] },
      { code: 'DIGG', sectionHeading: '', name: 'Dengue IgG Antibody', unit: '', inputType: 'select', options: ['Negative', 'Positive'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Negative' }] },
    ],
  },
  {
    code: 'MAL101',
    name: 'Malaria Antigen & Smear (MP)',
    category: 'Haematology / Serology',
    mrp: 250,
    partnerPrice: 140,
    sampleType: 'EDTA Whole Blood',
    defaultMethod: 'Rapid Card & Microscopy',
    parameters: [
      { code: 'MPV', sectionHeading: '', name: 'Plasmodium vivax (Pv)', unit: '', inputType: 'select', options: ['Negative', 'Positive'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Negative' }] },
      { code: 'MPF', sectionHeading: '', name: 'Plasmodium falciparum (Pf)', unit: '', inputType: 'select', options: ['Negative', 'Positive'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Negative' }] },
      { code: 'MPS', sectionHeading: '', name: 'Peripheral Smear for MP', unit: '', inputType: 'text', ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'No Malarial Parasite Seen' }] },
    ],
  },
  {
    code: 'CRP101',
    name: 'C-Reactive Protein (CRP) Quantitative',
    category: 'Serology',
    mrp: 350,
    partnerPrice: 200,
    sampleType: 'Serum (SST)',
    defaultMethod: 'Immunoturbidimetry',
    parameters: [
      { code: 'CRP', sectionHeading: '', name: 'C-Reactive Protein (CRP)', unit: 'mg/L', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0, high: 6.0, displayText: '< 6.0' }] },
    ],
  },
  {
    code: 'BG101',
    name: 'Blood Group & Rh Typing',
    category: 'Haematology',
    mrp: 100,
    partnerPrice: 60,
    sampleType: 'EDTA Whole Blood',
    defaultMethod: 'Tube / Slide Agglutination',
    parameters: [
      { code: 'ABO', sectionHeading: '', name: 'ABO Blood Group', unit: '', inputType: 'select', options: ['A', 'B', 'AB', 'O'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '-' }] },
      { code: 'RH', sectionHeading: '', name: 'Rh (D) Factor', unit: '', inputType: 'select', options: ['Positive', 'Negative'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '-' }] },
    ],
  },
  {
    code: 'PTINR101',
    name: 'Prothrombin Time (PT / INR)',
    category: 'Coagulation',
    mrp: 300,
    partnerPrice: 180,
    sampleType: 'Citrate Plasma',
    defaultMethod: 'Coagulometer',
    parameters: [
      { code: 'PT', sectionHeading: '', name: 'Prothrombin Time (Patient)', unit: 'seconds', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 11.0, high: 14.5, displayText: '11.0 - 14.5' }] },
      { code: 'PTCTL', sectionHeading: '', name: 'Control Time', unit: 'seconds', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 11.0, high: 14.0, displayText: '11.0 - 14.0' }] },
      { code: 'INR', sectionHeading: '', name: 'INR (International Normalized Ratio)', unit: '', inputType: 'numeric', ranges: [{ gender: 'Any', ...ALL_AGES, low: 0.8, high: 1.2, displayText: '0.8 - 1.2' }] },
    ],
  },
  {
    code: 'STRM101',
    name: 'Stool Routine & Microscopy',
    category: 'Clinical Pathology',
    mrp: 150,
    partnerPrice: 90,
    sampleType: 'Stool Sample',
    defaultMethod: 'Microscopy',
    parameters: [
      { code: 'SCOL', sectionHeading: 'PHYSICAL', name: 'Colour', unit: '', inputType: 'select', options: ['Brown', 'Yellowish', 'Dark Brown', 'Clay', 'Reddish'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Brown' }] },
      { code: 'SCON', sectionHeading: 'PHYSICAL', name: 'Consistency', unit: '', inputType: 'select', options: ['Semi-formed', 'Formed', 'Soft', 'Loose', 'Watery'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Semi-formed' }] },
      { code: 'SMUC', sectionHeading: 'PHYSICAL', name: 'Mucus', unit: '', inputType: 'select', options: ['Absent', 'Present'], ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Absent' }] },
      { code: 'SOVA', sectionHeading: 'MICROSCOPY', name: 'Ova / Cysts', unit: '', inputType: 'text', ranges: [{ gender: 'Any', ...ALL_AGES, displayText: 'Not Seen' }] },
      { code: 'SPUS', sectionHeading: 'MICROSCOPY', name: 'Pus Cells', unit: '/HPF', inputType: 'text', ranges: [{ gender: 'Any', ...ALL_AGES, displayText: '0 - 2 /HPF' }] },
    ],
  },
];

export const SEED_TEST_PACKAGES: SeedTestPackage[] = [
  {
    code: 'PKG-BASIC',
    name: 'Basic Health Checkup',
    description: 'CBC, LFT, KFT, Blood Sugar Fasting & Urine R/M',
    mrp: 1350,
    partnerPrice: 850,
    groupCodes: ['CBCCWE101', 'LFT101', 'KFT101', 'FBS101', 'URM101'],
  },
  {
    code: 'PKG-FEVER',
    name: 'Fever Panel (CBC, Widal, Malaria, Urine)',
    description: 'Complete Fever Workup',
    mrp: 800,
    partnerPrice: 500,
    groupCodes: ['CBCCWE101', 'WSMWT101', 'MAL101', 'URM101'],
  },
  {
    code: 'PKG-DIABETIC',
    name: 'Diabetic Care Package',
    description: 'FBS, PPBS, HbA1c, KFT & Lipid Profile',
    mrp: 1450,
    partnerPrice: 920,
    groupCodes: ['FBS101', 'PPBS101', 'HBA1C101', 'KFT101', 'LIP101'],
  },
];
