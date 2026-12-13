export interface ExactPercentileTable {
  startStd: number;
  values: readonly number[];
}

export interface SubjectCurveSpec {
  key: string;
  label: string;
  maxStd: number;
  minStd: number;
  maxPercentile?: number;
  /** 1~8등급 구분 표준점수 (8개 요소: [1컷, 2컷, ..., 8컷]) */
  gradeCuts: readonly [number, number, number, number, number, number, number, number];
  /** 1~8등급 구분 평가원 공식 도수분포 기반 백분위 */
  gradePercentiles?: readonly [number, number, number, number, number, number, number, number];
  /** 2027 평가원 [별첨4] 1점 단위 표준점수 도수분포 기반 공식 백분위 배열 */
  exactPercentiles?: ExactPercentileTable;
}

/** 등급 1~8의 기본 누적 상위 백분위 기준 [96, 89, 77, 60, 40, 23, 11, 4] */
export const GRADE_CUMULATIVE_PERCENTILES = [
  96, 89, 77, 60, 40, 23, 11, 4,
] as const;

/**
 * 2027학년도 대학수학능력시험 채점결과 확정 데이터 (한국교육과정평가원 2026-12-10 보도자료 [별첨2]·[별첨4])
 * - 국어·수학·사탐 9·과탐 8 전체 19과목 1점 단위 표준점수 도수분포 및 등급컷 기반
 */
export const CSAT_2027_CURVES: Record<string, SubjectCurveSpec> = {
  국어: {
    key: '국어',
    label: '국어',
    maxStd: 139,
    minStd: 42,
    maxPercentile: 100,
    gradeCuts: [130, 125, 118, 108, 95, 83, 72, 63],
    gradePercentiles: [96, 89, 78, 60, 39, 23, 11, 4],
    exactPercentiles: {
      startStd: 42,
      values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 27, 28, 29, 31, 32, 34, 35, 36, 38, 39, 41, 42, 44, 45, 47, 48, 50, 52, 53, 55, 57, 58, 60, 62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81, 83, 85, 86, 88, 89, 91, 92, 93, 95, 96, 97, 98, 98, 99, 100, 100, 100, 100, 100],
    },
  },
  수학: {
    key: '수학',
    label: '수학',
    maxStd: 139,
    minStd: 59,
    maxPercentile: 100,
    gradeCuts: [127, 123, 118, 112, 96, 78, 72, 67],
    gradePercentiles: [95, 89, 78, 62, 40, 23, 11, 4],
    exactPercentiles: {
      startStd: 59,
      values: [0, 0, 0, 0, 1, 1, 1, 2, 4, 5, 6, 8, 10, 11, 13, 15, 17, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 50, 51, 53, 54, 55, 58, 59, 62, 65, 66, 69, 73, 74, 78, 81, 82, 85, 88, 89, 92, 93, 94, 95, 97, 97, 98, 99, 99, 99, 100, 100, 100, 100, 100, 100],
    },
  },
  '생활과 윤리': {
    key: '생활과 윤리',
    label: '생활과 윤리',
    maxStd: 65,
    minStd: 25,
    maxPercentile: 98,
    gradeCuts: [63, 62, 59, 55, 47, 41, 36, 32],
    gradePercentiles: [93, 89, 76, 60, 39, 24, 12, 3],
    exactPercentiles: {
      startStd: 25,
      values: [0, 0, 0, 0, 1, 1, 2, 3, 5, 7, 9, 12, 14, 16, 18, 21, 24, 26, 28, 31, 34, 36, 39, 41, 43, 45, 48, 51, 54, 56, 60, 64, 68, 71, 76, 82, 86, 89, 93, 97, 98],
    },
  },
  '윤리와 사상': {
    key: '윤리와 사상',
    label: '윤리와 사상',
    maxStd: 67,
    minStd: 32,
    maxPercentile: 100,
    gradeCuts: [66, 63, 60, 54, 45, 40, 37, 36],
    gradePercentiles: [98, 88, 76, 60, 41, 21, 8, 4],
    exactPercentiles: {
      startStd: 32,
      values: [0, 0, 1, 2, 4, 8, 12, 15, 21, 26, 31, 35, 37, 41, 44, 46, 49, 50, 53, 55, 57, 59, 60, 62, 65, 67, 70, 72, 76, 80, 84, 88, 90, 94, 98, 100],
    },
  },
  한국지리: {
    key: '한국지리',
    label: '한국지리',
    maxStd: 67,
    minStd: 29,
    maxPercentile: 99,
    gradeCuts: [66, 63, 60, 54, 46, 40, 38, 35],
    gradePercentiles: [96, 89, 78, 60, 41, 22, 14, 4],
    exactPercentiles: {
      startStd: 29,
      values: [0, 0, 0, 1, 2, 2, 4, 7, 9, 14, 19, 22, 25, 28, 32, 34, 38, 41, 43, 46, 48, 50, 53, 55, 57, 60, 63, 65, 69, 72, 74, 78, 82, 85, 89, 92, 94, 96, 99],
    },
  },
  세계지리: {
    key: '세계지리',
    label: '세계지리',
    maxStd: 67,
    minStd: 30,
    maxPercentile: 99,
    gradeCuts: [66, 63, 60, 54, 45, 40, 37, 35],
    gradePercentiles: [96, 88, 78, 60, 38, 22, 10, 3],
    exactPercentiles: {
      startStd: 30,
      values: [0, 0, 0, 1, 2, 3, 6, 10, 12, 17, 22, 25, 29, 33, 35, 38, 41, 43, 46, 48, 50, 53, 55, 57, 60, 63, 65, 68, 72, 74, 78, 82, 84, 88, 91, 93, 96, 99],
    },
  },
  동아시아사: {
    key: '동아시아사',
    label: '동아시아사',
    maxStd: 69,
    minStd: 27,
    maxPercentile: 99,
    gradeCuts: [66, 62, 59, 55, 47, 41, 37, 33],
    gradePercentiles: [97, 89, 76, 63, 40, 24, 11, 3],
    exactPercentiles: {
      startStd: 27,
      values: [0, 0, 0, 1, 1, 2, 3, 6, 7, 9, 11, 15, 19, 22, 24, 26, 29, 32, 36, 38, 40, 42, 46, 49, 51, 54, 56, 59, 63, 67, 70, 73, 76, 80, 85, 89, 90, 92, 95, 97, 99, 99, 99],
    },
  },
  세계사: {
    key: '세계사',
    label: '세계사',
    maxStd: 72,
    minStd: 30,
    maxPercentile: 100,
    gradeCuts: [67, 64, 59, 53, 45, 41, 38, 35],
    gradePercentiles: [95, 90, 77, 61, 39, 23, 11, 5],
    exactPercentiles: {
      startStd: 30,
      values: [0, 0, 0, 1, 2, 5, 6, 8, 11, 16, 20, 23, 26, 30, 35, 39, 42, 44, 48, 51, 53, 55, 57, 61, 64, 66, 68, 70, 74, 77, 79, 82, 84, 87, 90, 92, 93, 95, 97, 98, 99, 99, 100],
    },
  },
  경제: {
    key: '경제',
    label: '경제',
    maxStd: 68,
    minStd: 29,
    maxPercentile: 99,
    gradeCuts: [66, 63, 60, 54, 46, 40, 37, 35],
    gradePercentiles: [96, 89, 78, 61, 41, 22, 9, 4],
    exactPercentiles: {
      startStd: 29,
      values: [0, 0, 0, 1, 1, 2, 4, 6, 9, 13, 17, 22, 25, 29, 33, 35, 38, 41, 44, 46, 49, 52, 53, 55, 58, 61, 63, 66, 70, 72, 75, 78, 82, 85, 89, 92, 94, 96, 97, 99],
    },
  },
  '정치와 법': {
    key: '정치와 법',
    label: '정치와 법',
    maxStd: 77,
    minStd: 28,
    maxPercentile: 100,
    gradeCuts: [68, 63, 58, 52, 46, 41, 38, 35],
    gradePercentiles: [96, 88, 76, 59, 39, 22, 11, 4],
    exactPercentiles: {
      startStd: 28,
      values: [0, 0, 0, 1, 1, 2, 3, 4, 7, 9, 11, 14, 18, 22, 25, 29, 32, 35, 39, 42, 45, 48, 52, 57, 59, 62, 65, 68, 71, 73, 76, 79, 81, 84, 86, 88, 91, 92, 94, 95, 96, 97, 98, 99, 99, 100, 100, 100, 100, 100],
    },
  },
  '사회·문화': {
    key: '사회·문화',
    label: '사회·문화',
    maxStd: 67,
    minStd: 24,
    maxPercentile: 99,
    gradeCuts: [64, 62, 58, 55, 49, 40, 35, 32],
    gradePercentiles: [96, 90, 74, 60, 40, 21, 11, 4],
    exactPercentiles: {
      startStd: 24,
      values: [0, 0, 0, 0, 1, 1, 2, 3, 4, 5, 8, 11, 13, 15, 17, 19, 21, 24, 26, 27, 29, 31, 33, 36, 38, 40, 43, 45, 49, 54, 57, 60, 65, 69, 74, 80, 84, 87, 90, 93, 96, 98, 99, 99],
    },
  },
  물리학Ⅰ: {
    key: '물리학Ⅰ',
    label: '물리학Ⅰ',
    maxStd: 69,
    minStd: 30,
    maxPercentile: 100,
    gradeCuts: [65, 63, 60, 54, 46, 40, 38, 35],
    gradePercentiles: [95, 89, 78, 60, 40, 22, 14, 5],
    exactPercentiles: {
      startStd: 30,
      values: [0, 1, 1, 1, 3, 5, 7, 10, 14, 19, 22, 26, 29, 32, 34, 37, 40, 42, 44, 47, 50, 52, 55, 58, 60, 62, 66, 69, 71, 74, 78, 83, 86, 89, 93, 95, 97, 98, 99, 100],
    },
  },
  화학Ⅰ: {
    key: '화학Ⅰ',
    label: '화학Ⅰ',
    maxStd: 70,
    minStd: 29,
    maxPercentile: 99,
    gradeCuts: [67, 64, 59, 53, 45, 41, 38, 36],
    gradePercentiles: [95, 89, 76, 61, 39, 24, 11, 4],
    exactPercentiles: {
      startStd: 29,
      values: [0, 0, 0, 0, 1, 2, 3, 4, 7, 11, 15, 19, 24, 29, 32, 35, 39, 43, 46, 48, 51, 55, 57, 59, 61, 63, 66, 69, 71, 73, 76, 79, 81, 84, 87, 89, 91, 93, 95, 97, 98, 99],
    },
  },
  생명과학Ⅰ: {
    key: '생명과학Ⅰ',
    label: '생명과학Ⅰ',
    maxStd: 70,
    minStd: 26,
    maxPercentile: 99,
    gradeCuts: [67, 63, 59, 54, 46, 41, 37, 34],
    gradePercentiles: [96, 89, 78, 61, 39, 24, 10, 4],
    exactPercentiles: {
      startStd: 26,
      values: [0, 0, 0, 0, 1, 1, 1, 3, 4, 5, 7, 10, 12, 15, 20, 24, 28, 31, 34, 36, 39, 41, 45, 48, 50, 53, 55, 58, 61, 65, 69, 72, 75, 78, 80, 83, 87, 89, 91, 93, 95, 96, 98, 98, 99],
    },
  },
  지구과학Ⅰ: {
    key: '지구과학Ⅰ',
    label: '지구과학Ⅰ',
    maxStd: 69,
    minStd: 28,
    maxPercentile: 100,
    gradeCuts: [66, 62, 59, 54, 47, 40, 36, 34],
    gradePercentiles: [96, 87, 77, 61, 40, 22, 10, 4],
    exactPercentiles: {
      startStd: 28,
      values: [0, 0, 0, 1, 2, 2, 4, 7, 10, 13, 15, 19, 22, 25, 27, 29, 32, 35, 38, 40, 42, 45, 49, 51, 53, 57, 61, 64, 66, 69, 73, 77, 80, 83, 87, 91, 93, 94, 96, 98, 99, 100],
    },
  },
  물리학Ⅱ: {
    key: '물리학Ⅱ',
    label: '물리학Ⅱ',
    maxStd: 70,
    minStd: 31,
    maxPercentile: 100,
    gradeCuts: [66, 64, 60, 54, 44, 41, 38, 36],
    gradePercentiles: [96, 90, 76, 61, 38, 25, 11, 4],
    exactPercentiles: {
      startStd: 31,
      values: [0, 1, 1, 1, 2, 4, 6, 11, 17, 20, 25, 30, 34, 38, 41, 44, 46, 48, 51, 52, 55, 57, 59, 61, 64, 66, 68, 72, 74, 76, 80, 84, 86, 90, 93, 96, 98, 99, 100, 100],
    },
  },
  화학Ⅱ: {
    key: '화학Ⅱ',
    label: '화학Ⅱ',
    maxStd: 75,
    minStd: 29,
    maxPercentile: 100,
    gradeCuts: [69, 64, 59, 52, 46, 41, 38, 36],
    gradePercentiles: [96, 89, 79, 61, 41, 21, 10, 4],
    exactPercentiles: {
      startStd: 29,
      values: [0, 1, 1, 1, 1, 2, 3, 4, 7, 10, 14, 18, 21, 25, 29, 33, 37, 41, 44, 48, 52, 56, 58, 61, 63, 66, 68, 71, 73, 76, 79, 82, 84, 86, 88, 89, 91, 92, 93, 95, 96, 98, 98, 99, 99, 99, 100],
    },
  },
  생명과학Ⅱ: {
    key: '생명과학Ⅱ',
    label: '생명과학Ⅱ',
    maxStd: 68,
    minStd: 32,
    maxPercentile: 99,
    gradeCuts: [66, 63, 60, 54, 44, 41, 38, 36],
    gradePercentiles: [96, 89, 77, 60, 39, 25, 10, 4],
    exactPercentiles: {
      startStd: 32,
      values: [0, 1, 1, 3, 4, 6, 10, 15, 20, 25, 30, 35, 39, 41, 44, 47, 49, 51, 53, 55, 57, 58, 60, 62, 64, 67, 70, 73, 77, 81, 85, 89, 91, 94, 96, 98, 99],
    },
  },
  지구과학Ⅱ: {
    key: '지구과학Ⅱ',
    label: '지구과학Ⅱ',
    maxStd: 67,
    minStd: 33,
    maxPercentile: 98,
    gradeCuts: [67, 65, 61, 52, 44, 41, 38, 37],
    gradePercentiles: [98, 91, 78, 60, 38, 25, 8, 4],
    exactPercentiles: {
      startStd: 33,
      values: [0, 1, 1, 2, 4, 8, 13, 18, 25, 28, 33, 38, 43, 47, 50, 53, 55, 57, 58, 60, 62, 63, 65, 67, 69, 71, 73, 75, 78, 81, 83, 87, 91, 94, 98],
    },
  },
};
