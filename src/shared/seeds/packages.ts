import type { SeedTestPackage } from './types';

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
  {
    code: 'PKG-THYROID',
    name: 'Complete Thyroid & Vitamin Check',
    description: 'Free Thyroid Profile (FT3, FT4, TSH), Vitamin D & Vitamin B12',
    mrp: 2400,
    partnerPrice: 1550,
    groupCodes: ['FTHY101', 'VITD101', 'VITB12101'],
  },
  {
    code: 'PKG-CARDIAC',
    name: 'Heart & Wellness Executive Package',
    description: 'CBC, Lipid Profile, HbA1c, hs-CRP, LFT & KFT',
    mrp: 2300,
    partnerPrice: 1480,
    groupCodes: ['CBCCWE101', 'LIP101', 'HBA1C101', 'HSCRP101', 'LFT101', 'KFT101'],
  },
  {
    code: 'PKG-SENIOR',
    name: 'Master Executive Health Package (70+ Params)',
    description: 'CBC, LFT, KFT, Lipid, Thyroid, HbA1c, Electrolytes, Calcium, Iron, Vit D, B12, Urine R/M',
    mrp: 3999,
    partnerPrice: 2600,
    groupCodes: ['CBCCWE101', 'LFT101', 'KFT101', 'LIP101', 'THY101', 'HBA1C101', 'CA101', 'IRON101', 'VITD101', 'VITB12101', 'URM101'],
  },
];
