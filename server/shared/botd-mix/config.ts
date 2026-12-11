import { DEFAULT_BOTD_CONFIG } from '../botd-config';
import type { MixConfig } from './types';

export const DEFAULT_MIX_CONFIG: MixConfig = {
	thresholds: { everyday: 0.3, challenge: 0.1, long: 0.03 },
	everydayShare: 0.4,
	longShots: [1, 2],
	maxRun: 4,
	gapDays: 10,
	minVocal: DEFAULT_BOTD_CONFIG.minVocal,
	defaultVocal: DEFAULT_BOTD_CONFIG.defaultVocal,
	attempts: 300,
};
