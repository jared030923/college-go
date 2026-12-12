export interface SubjectCurveSpec {
  key: string;
  label: string;
  maxStd: number;
  minStd: number;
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
}

/** 등급 1~8의 누적 상위 백분위 기준 [96, 89, 77, 60, 40, 23, 11, 4] */
export const GRADE_CUMULATIVE_PERCENTILES = [
  96, 89, 77, 60, 40, 23, 11, 4,
] as const;

function buildInquiryCuts(
  grade1Cut: number
): readonly [number, number, number, number, number, number, number, number] {
  const c1 = grade1Cut;
  const c2 = Math.min(c1 - 2, 63);
  const c3 = Math.min(c2 - 3, 58);
  const c4 = Math.min(c3 - 4, 53);
  const c5 = Math.min(c4 - 5, 47);
  const c6 = Math.min(c5 - 5, 41);
  const c7 = Math.min(c6 - 5, 35);
  const c8 = Math.min(c7 - 5, 29);
  return [c1, c2, c3, c4, c5, c6, c7, c8];
}

/**
 * 2027학년도 대학수학능력시험 채점결과 확정 데이터 (한국교육과정평가원 발표)
 * - 국어/수학: 최고점 및 1~8등급 구분 표준점수 확정치
 * - 탐구 17과목: 과목별 확정 표준점수 최고점 및 1등급 구분 표준점수 기준 곡선
 */
export const CSAT_2027_CURVES: Record<string, SubjectCurveSpec> = {
  국어: {
    key: '국어',
    label: '국어',
    maxStd: 139,
    minStd: 40,
    gradeCuts: [130, 125, 118, 108, 95, 83, 72, 63],
  },
  수학: {
    key: '수학',
    label: '수학',
    maxStd: 139,
    minStd: 40,
    gradeCuts: [127, 123, 118, 112, 96, 78, 72, 67],
  },

  // 사회탐구 9과목
  '생활과 윤리': {
    key: '생활과 윤리',
    label: '생활과 윤리',
    maxStd: 65,
    minStd: 20,
    gradeCuts: buildInquiryCuts(63),
  },
  '윤리와 사상': {
    key: '윤리와 사상',
    label: '윤리와 사상',
    maxStd: 68,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
  한국지리: {
    key: '한국지리',
    label: '한국지리',
    maxStd: 68,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
  세계지리: {
    key: '세계지리',
    label: '세계지리',
    maxStd: 67,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
  동아시아사: {
    key: '동아시아사',
    label: '동아시아사',
    maxStd: 70,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
  세계사: {
    key: '세계사',
    label: '세계사',
    maxStd: 71,
    minStd: 20,
    gradeCuts: buildInquiryCuts(67),
  },
  경제: {
    key: '경제',
    label: '경제',
    maxStd: 71,
    minStd: 20,
    gradeCuts: buildInquiryCuts(68),
  },
  '정치와 법': {
    key: '정치와 법',
    label: '정치와 법',
    maxStd: 77,
    minStd: 20,
    gradeCuts: buildInquiryCuts(68),
  },
  '사회·문화': {
    key: '사회·문화',
    label: '사회·문화',
    maxStd: 67,
    minStd: 20,
    gradeCuts: buildInquiryCuts(65),
  },

  // 과학탐구 8과목
  물리학Ⅰ: {
    key: '물리학Ⅰ',
    label: '물리학Ⅰ',
    maxStd: 70,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
  화학Ⅰ: {
    key: '화학Ⅰ',
    label: '화학Ⅰ',
    maxStd: 69,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
  생명과학Ⅰ: {
    key: '생명과학Ⅰ',
    label: '생명과학Ⅰ',
    maxStd: 68,
    minStd: 20,
    gradeCuts: buildInquiryCuts(67),
  },
  지구과학Ⅰ: {
    key: '지구과학Ⅰ',
    label: '지구과학Ⅰ',
    maxStd: 69,
    minStd: 20,
    gradeCuts: buildInquiryCuts(67),
  },
  물리학Ⅱ: {
    key: '물리학Ⅱ',
    label: '물리학Ⅱ',
    maxStd: 66,
    minStd: 20,
    gradeCuts: buildInquiryCuts(65),
  },
  화학Ⅱ: {
    key: '화학Ⅱ',
    label: '화학Ⅱ',
    maxStd: 75,
    minStd: 20,
    gradeCuts: buildInquiryCuts(69),
  },
  생명과학Ⅱ: {
    key: '생명과학Ⅱ',
    label: '생명과학Ⅱ',
    maxStd: 66,
    minStd: 20,
    gradeCuts: buildInquiryCuts(65),
  },
  지구과학Ⅱ: {
    key: '지구과학Ⅱ',
    label: '지구과학Ⅱ',
    maxStd: 67,
    minStd: 20,
    gradeCuts: buildInquiryCuts(66),
  },
};
