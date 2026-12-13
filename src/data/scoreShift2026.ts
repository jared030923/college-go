import { DEFAULT_EXAM_STATS } from './examStats.ts';
import type { ExamStats } from '../engine/types.ts';

export interface ExactCurve2026 {
  startStd: number;
  values: readonly number[];
}

export const EXAM_STATS_2026: ExamStats = {
  yearLabel: '2026학년도 수능 (확정)',
  koreanMaxStd: 147,
  mathMaxStd: 139,
  inquiryMaxStd: 70,
  secondLangGradeToPercentile: DEFAULT_EXAM_STATS.secondLangGradeToPercentile,
};

/**
 * 2026학년도 대학수학능력시험 채점결과 확정 표준점수 도수분포 (교육부 보도자료 기반)
 * - 2026 입결 원 환산점수를 2027 수능 표점 난이도 기준으로 등가 보정(score-shift)할 때 사용
 */
export const CSAT_2026_REF_CURVES: Record<string, ExactCurve2026> = {
  국어: {
    startStd: 47,
    values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 3, 4, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 20, 21, 22, 23, 25, 26, 28, 29, 31, 32, 33, 35, 36, 38, 40, 41, 43, 44, 46, 47, 49, 51, 52, 54, 56, 57, 59, 61, 62, 64, 66, 67, 69, 71, 72, 74, 75, 77, 78, 80, 81, 83, 84, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 96, 97, 97, 98, 98, 99, 99, 99, 99, 100, 100, 100, 100, 100],
  },
  수학: {
    startStd: 61,
    values: [0, 0, 0, 0, 0, 1, 1, 2, 3, 3, 5, 7, 8, 12, 15, 17, 19, 22, 23, 25, 27, 28, 29, 31, 32, 33, 35, 36, 37, 38, 39, 40, 42, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 58, 59, 60, 62, 63, 65, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 92, 94, 96, 96, 97, 98, 98, 99, 99, 99, 100, 100, 100, 100],
  },
  '생활과 윤리': {
    startStd: 25,
    values: [0, 0, 0, 0, 0, 1, 1, 1, 3, 5, 7, 9, 12, 14, 16, 18, 21, 23, 26, 31, 36, 39, 42, 45, 48, 51, 54, 57, 60, 62, 66, 70, 73, 75, 78, 80, 83, 86, 88, 90, 92, 95, 97, 98, 99, 99, 100],
  },
  '사회·문화': {
    startStd: 26,
    values: [0, 0, 0, 1, 1, 1, 3, 4, 6, 8, 11, 14, 16, 18, 20, 23, 25, 27, 31, 34, 37, 39, 42, 44, 47, 49, 52, 56, 61, 64, 67, 70, 74, 77, 80, 85, 89, 92, 94, 95, 97, 98, 99, 99, 100],
  },
  물리학Ⅰ: {
    startStd: 29,
    values: [0, 0, 0, 1, 2, 3, 4, 7, 9, 14, 18, 21, 24, 28, 32, 34, 37, 39, 43, 46, 48, 50, 54, 57, 59, 61, 63, 67, 71, 73, 76, 79, 83, 86, 88, 90, 93, 96, 97, 98, 99, 100],
  },
  지구과학Ⅰ: {
    startStd: 30,
    values: [0, 0, 1, 1, 2, 4, 7, 11, 15, 18, 22, 26, 28, 32, 35, 37, 40, 43, 45, 48, 50, 52, 55, 58, 60, 62, 65, 69, 72, 75, 79, 81, 85, 89, 91, 95, 97, 98, 99],
  },
};

export function lookup2026StdFromPercentile(subjectKey: string, rawPercentile: number): number {
  const curve = CSAT_2026_REF_CURVES[subjectKey] ?? CSAT_2026_REF_CURVES['사회·문화'];
  const p = Math.min(100, Math.max(0, rawPercentile));
  const { startStd, values } = curve;
  if (p >= values[values.length - 1]) return startStd + values.length - 1;
  if (p <= values[0]) return startStd;
  let bestStd = startStd;
  let bestDiff = Infinity;
  for (let i = 0; i < values.length; i++) {
    const diff = Math.abs(values[i] - p);
    if (diff <= bestDiff) {
      bestDiff = diff;
      bestStd = startStd + i;
    }
  }
  return bestStd;
}
