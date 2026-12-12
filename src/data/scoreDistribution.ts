export interface SubjectCurveSpec {
  key: string;
  label: string;
  maxStd: number;
  minStd: number;
  maxPercentile?: number;
  /** 1~8등급 구분 표준점수 (8개 요소: [1컷, 2컷, ..., 8컷]) */
  gradeCuts: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  /** 1~8등급 구분 실제 누적 백분위 */
  gradePercentiles?: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
}

/** 등급 1~8의 기본 누적 상위 백분위 기준 [96, 89, 77, 60, 40, 23, 11, 4] */
export const GRADE_CUMULATIVE_PERCENTILES = [
  96, 89, 77, 60, 40, 23, 11, 4,
] as const;

/**
 * 2027학년도 대학수학능력시험 채점결과 확정 데이터 (한국교육과정평가원 발표)
 * - 국어/수학/탐구 17과목: 과목별 확정 최고점, 최고점 백분위, 1~8등급 구분 표준점수 및 백분위
 */
export const CSAT_2027_CURVES: Record<string, SubjectCurveSpec> = {
  국어: {
    key: '국어',
    label: '국어',
    maxStd: 139,
    minStd: 40,
    maxPercentile: 100,
    gradeCuts: [130, 125, 118, 108, 95, 83, 72, 63],
    gradePercentiles: [96, 89, 78, 60, 39, 23, 11, 4],
  },
  수학: {
    key: '수학',
    label: '수학',
    maxStd: 139,
    minStd: 40,
    maxPercentile: 100,
    gradeCuts: [127, 123, 118, 112, 96, 78, 72, 67],
    gradePercentiles: [96, 89, 77, 60, 40, 23, 11, 4],
  },

  // 사회탐구 9과목
  '생활과 윤리': {
    key: '생활과 윤리',
    label: '생활과 윤리',
    maxStd: 65,
    minStd: 20,
    maxPercentile: 98,
    gradeCuts: [63, 62, 59, 56, 49, 42, 35, 32],
    gradePercentiles: [93, 91, 79, 62, 41, 24, 12, 5],
  },
  '윤리와 사상': {
    key: '윤리와 사상',
    label: '윤리와 사상',
    maxStd: 67,
    minStd: 20,
    maxPercentile: 100,
    gradeCuts: [66, 63, 60, 55, 45, 41, 38, 35],
    gradePercentiles: [98, 90, 78, 61, 41, 24, 13, 5],
  },
  한국지리: {
    key: '한국지리',
    label: '한국지리',
    maxStd: 67,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [66, 63, 60, 54, 46, 41, 37, 34],
    gradePercentiles: [96, 90, 78, 61, 41, 24, 12, 5],
  },
  세계지리: {
    key: '세계지리',
    label: '세계지리',
    maxStd: 67,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [66, 63, 59, 54, 47, 42, 37, 34],
    gradePercentiles: [96, 90, 78, 61, 41, 24, 12, 5],
  },
  동아시아사: {
    key: '동아시아사',
    label: '동아시아사',
    maxStd: 69,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [66, 62, 59, 55, 47, 41, 37, 33],
    gradePercentiles: [97, 89, 76, 63, 40, 24, 12, 5],
  },
  세계사: {
    key: '세계사',
    label: '세계사',
    maxStd: 72,
    minStd: 20,
    maxPercentile: 100,
    gradeCuts: [67, 64, 59, 53, 46, 41, 38, 36],
    gradePercentiles: [95, 90, 77, 61, 41, 24, 12, 6],
  },
  경제: {
    key: '경제',
    label: '경제',
    maxStd: 68,
    minStd: 20,
    maxPercentile: 100,
    gradeCuts: [66, 63, 59, 54, 46, 41, 37, 33],
    gradePercentiles: [97, 90, 77, 61, 40, 23, 11, 5],
  },
  '정치와 법': {
    key: '정치와 법',
    label: '정치와 법',
    maxStd: 77,
    minStd: 20,
    maxPercentile: 100,
    gradeCuts: [68, 64, 58, 54, 47, 41, 38, 34],
    gradePercentiles: [96, 90, 78, 62, 41, 24, 12, 5],
  },
  '사회·문화': {
    key: '사회·문화',
    label: '사회·문화',
    maxStd: 67,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [64, 62, 58, 55, 49, 40, 35, 32],
    gradePercentiles: [96, 90, 78, 61, 41, 24, 12, 5],
  },

  // 과학탐구 8과목
  물리학Ⅰ: {
    key: '물리학Ⅰ',
    label: '물리학Ⅰ',
    maxStd: 69,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [65, 63, 60, 54, 47, 41, 38, 35],
    gradePercentiles: [96, 90, 78, 61, 41, 24, 13, 5],
  },
  화학Ⅰ: {
    key: '화학Ⅰ',
    label: '화학Ⅰ',
    maxStd: 70,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [67, 64, 59, 53, 45, 41, 38, 36],
    gradePercentiles: [95, 90, 78, 61, 41, 24, 12, 5],
  },
  생명과학Ⅰ: {
    key: '생명과학Ⅰ',
    label: '생명과학Ⅰ',
    maxStd: 70,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [67, 63, 59, 54, 46, 41, 37, 34],
    gradePercentiles: [96, 90, 78, 61, 42, 24, 12, 5],
  },
  지구과학Ⅰ: {
    key: '지구과학Ⅰ',
    label: '지구과학Ⅰ',
    maxStd: 69,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [66, 64, 59, 54, 47, 42, 38, 34],
    gradePercentiles: [97, 90, 78, 61, 41, 24, 12, 5],
  },
  물리학Ⅱ: {
    key: '물리학Ⅱ',
    label: '물리학Ⅱ',
    maxStd: 70,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [66, 63, 60, 54, 47, 41, 38, 35],
    gradePercentiles: [98, 90, 78, 61, 41, 24, 12, 5],
  },
  화학Ⅱ: {
    key: '화학Ⅱ',
    label: '화학Ⅱ',
    maxStd: 75,
    minStd: 20,
    maxPercentile: 100,
    gradeCuts: [69, 66, 61, 54, 46, 41, 38, 35],
    gradePercentiles: [98, 90, 78, 61, 41, 24, 12, 5],
  },
  생명과학Ⅱ: {
    key: '생명과학Ⅱ',
    label: '생명과학Ⅱ',
    maxStd: 68,
    minStd: 20,
    maxPercentile: 99,
    gradeCuts: [66, 64, 60, 54, 46, 41, 38, 35],
    gradePercentiles: [99, 90, 78, 61, 41, 24, 12, 5],
  },
  지구과학Ⅱ: {
    key: '지구과학Ⅱ',
    label: '지구과학Ⅱ',
    maxStd: 67,
    minStd: 20,
    maxPercentile: 98,
    gradeCuts: [67, 65, 61, 52, 44, 41, 38, 37],
    gradePercentiles: [98, 90, 78, 61, 41, 24, 12, 5],
  },
};
