import type { DatasetBundle } from '../engine/types.ts';
import masterDatasetJson from './generated/masterDataset.json' with { type: 'json' };

export const DEFAULT_DATASET: DatasetBundle =
  masterDatasetJson as unknown as DatasetBundle;
