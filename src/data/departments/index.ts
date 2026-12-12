import type { DepartmentEntry } from '../../engine/types.ts';
import { METRO_DEPARTMENTS } from './metro.ts';
import { NATIONAL_DEPARTMENTS } from './national.ts';
import { REGIONAL_DEPARTMENTS } from './regional.ts';
import { SEOUL_MID_DEPARTMENTS } from './seoulMid.ts';
import { SEOUL_TOP_DEPARTMENTS } from './seoulTop.ts';

export const DEFAULT_DEPARTMENTS: DepartmentEntry[] = [
  ...SEOUL_TOP_DEPARTMENTS,
  ...SEOUL_MID_DEPARTMENTS,
  ...METRO_DEPARTMENTS,
  ...NATIONAL_DEPARTMENTS,
  ...REGIONAL_DEPARTMENTS,
];
