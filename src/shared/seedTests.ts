import { SEED_GROUPS_PART_1 } from './seeds/cataloguePart1';
import { SEED_GROUPS_PART_2 } from './seeds/cataloguePart2';
import { SEED_GROUPS_PART_3 } from './seeds/cataloguePart3';
import { SEED_GROUPS_PART_4 } from './seeds/cataloguePart4';
import type { SeedTestGroup } from './seeds/types';

export type { SeedParameter, SeedRange, SeedTestGroup, SeedTestPackage } from './seeds/types';
export { SEED_TEST_PACKAGES } from './seeds/packages';

export const SEED_TEST_GROUPS: SeedTestGroup[] = [
  ...SEED_GROUPS_PART_1,
  ...SEED_GROUPS_PART_2,
  ...SEED_GROUPS_PART_3,
  ...SEED_GROUPS_PART_4,
];
