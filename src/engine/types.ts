export type Region =
  | '서울'
  | '경기·인천'
  | '충청'
  | '영남'
  | '호남'
  | '강원·제주';

export type AdmissionGroup = '가' | '나' | '다' | '군외';
export type Track = '인문' | '자연' | '통합' | '의약학';
export type KoreanSubject = '화법과 작문' | '언어와 매체';
export type MathSubject = '확률과 통계' | '미적분' | '기하';
export type InquiryCategory = '사탐' | '과탐';
export type DataSourceTag = '공식입결' | '참고샘플' | '사용자입력';
export type RuleStatus = '2027확정' | '기존참고';

export interface StudentScore {
  korean: {
    subject: KoreanSubject;
    stdScore: number;
    percentile: number;
    grade: number;
  };
  math: {
    subject: MathSubject;
    stdScore: number;
    percentile: number;
    grade: number;
  };
  english: {
    grade: number;
  };
  history: {
    grade: number;
  };
  inquiry1: {
    category: InquiryCategory;
    subject: string;
    stdScore: number;
    percentile: number;
    grade: number;
  };
  inquiry2: {
    category: InquiryCategory;
    subject: string;
    stdScore: number;
    percentile: number;
    grade: number;
  };
  secondLang?: {
    enabled: boolean;
    subject: string;
    grade: number;
  };
}

export interface ExamStats {
  yearLabel: string;
  koreanMaxStd: number;
  mathMaxStd: number;
  inquiryMaxStd: number; // 단과목 기준 표준점수 최고점 평균/대표값
  secondLangGradeToPercentile: Record<number, number>;
}

export interface ConversionTable {
  id: string;
  label: string;
  /** 백분위(0~100) -> 변환표준점수 (단과목 기준) */
  points: Record<number, number>;
  /** 사탐/과탐 분리 변표가 있을 때 선택적 오버라이드 */
  sciencePoints?: Record<number, number>;
  socialPoints?: Record<number, number>;
}

export type AreaMetric = 'stdScore' | 'percentile' | 'stdScoreRatio' | 'grade';
export type InquiryMetric = 'stdScore' | 'percentile' | 'convertedStdScore' | 'grade';
export type FormulaAreaKey = 'korean' | 'math' | 'english' | 'inquiry' | 'history';

export interface GradeTableRule {
  mode: 'ratio' | 'deduction' | 'bonus';
  /** 1~9등급별 점수/감점(음수 또는 양수 — deduction은 감점액 양수/음수 모두 안전하게 처리: 음수면 그대로 합산, 양수면 감점 처리) */
  pointsByGrade: Record<number, number>;
}

export interface BonusRule {
  mathSubjects?: MathSubject[];
  /** 가산 비율 (예: 0.03 = 수학 환산점수의 3% 가산) */
  mathBonusRate?: number;
  /** 수학 고정 가산점 */
  mathBonusFlat?: number;
  inquiryCategory?: InquiryCategory;
  /** 탐구 가산 비율 (예: 0.03 = 탐구 환산점수의 3% 가산) */
  inquiryBonusRate?: number;
  /** 탐구 고정 가산점 */
  inquiryBonusFlat?: number;
  /** 과탐 II 과목 1개당 가산 비율 (과목 점수 기준 또는 전체 탐구 기준) */
  scienceIIBonusRate?: number;
  /** 과탐 II 과목 1개당 고정 가산점 */
  scienceIIBonusFlat?: number;
  /** 과탐 II 2과목 응시 시 고정 가산점 (예: 서울대 I+II +3점, II+II +5점) */
  scienceIIDoubleFlat?: number;
}

export type GradeCutoffArea = 'korean' | 'math' | 'english' | 'inquiry';

export interface GradeSumCutoff {
  areas: GradeCutoffArea[];
  requiredAreas?: GradeCutoffArea[];
  count: number;
  maxSum: number;
  inquiryMode?: 'best1' | 'avg' | 'avgFloor';
  label?: string;
}

export interface EligibilityRule {
  requiredMath?: MathSubject[];
  requiredInquiryCategory?: InquiryCategory;
  minInquiryCategoryCount?: number;
  minHistoryGrade?: number;
  minEnglishGrade?: number;
  gradeSumCutoff?: GradeSumCutoff;
}

export interface SingleFormulaSpec {
  id: string;
  label: string;
  /**
   * rawWeighted: 영역별 원점수(표점/변표/백분위) * 가중치 합산 + 영/한/가산점 (서울대·서강대 등)
   * normalizedScale: 영역별 0~100 정규화 후 반영비율(%) * (scale / 100) 합산 + 영/한/가산점 (연/고/한/중/경/외/시/건/동/홍/부산/경북 등)
   */
  scoringBase: 'rawWeighted' | 'normalizedScale';
  scale: number;
  /** normalizedScale에서 기본점수 (예: 순천향 800, 전주 700, 창원 600, 호서 500) */
  baseScore?: number;
  /** normalizedScale에서 stdScore 정규화 분모: 200(이론만점 200 기준) 또는 'maxStd'(해당연도 전국최고표점 기준, 기본값) */
  stdDenominator?: 200 | 'maxStd';
  /** fixed: 지정된 전 영역 반영, topN: 국/수/탐/(영) 중 상위 N개 영역 선택 */
  selectionMode?: 'fixed' | 'topN';
  /** topN 후보 풀: 'all'(전체), 'kme'(국·수·영 중 상위 N + 탐구 고정 비중) */
  topNPool?: 'all' | 'kme';
  /** 명시적 topN 영역 풀 (예: ['korean','math','inquiry'], ['korean','math','english','inquiry','history']) */
  topNPoolAreas?: FormulaAreaKey[];
  /** topNPoolAreas 내 필수 포함 영역 (예: ['math']는 필수 채택 후 나머지와 통합 순위 가중치 적용) */
  topNRequiredAreas?: FormulaAreaKey[];
  /** 4개 영역 평균등급 득점표 (예: 경동대 R0557) */
  avgGradeTable?: Record<number, number>;
  /** 영역별 등급 환산점수표 (metric === 'grade' 시 0~100 정규화 기준표) */
  areaGradeTable?: Record<number, number>;
  topNCount?: number;
  topNWeights?: number[]; // 상위 N개에 순서대로 부여할 가중치 (예: [40, 35, 25])
  koreanMetric: AreaMetric;
  mathMetric: AreaMetric;
  inquiryMetric: InquiryMetric;
  inquiryCount: 1 | 2;
  conversionTableId?: string;
  allowSecondLangReplace?: boolean;
  weights: {
    korean: number;
    math: number;
    inquiry: number;
    english?: number;
    history?: number;
  };
  englishScoring: GradeTableRule;
  historyScoring: GradeTableRule;
  bonuses?: BonusRule;
  eligibility?: EligibilityRule;
}

export type FormulaProfile =
  | {
      kind: 'single';
      id: string;
      universityId: string;
      label: string;
      spec: SingleFormulaSpec;
    }
  | {
      kind: 'bestOf';
      id: string;
      universityId: string;
      label: string;
      variants: SingleFormulaSpec[];
    };

export interface UniversityRecord {
  id: string;
  name: string;
  region: Region;
  shortName?: string;
}

export interface DepartmentOverride {
  requiredMath?: MathSubject[];
  requiredInquiryCategory?: InquiryCategory;
  minInquiryCategoryCount?: number;
  minHistoryGrade?: number;
  minEnglishGrade?: number;
  gradeSumCutoff?: GradeSumCutoff;
  inquiryCount?: 1 | 2;
  allowSecondLangReplace?: boolean;
  bonuses?: BonusRule;
  weights?: Partial<SingleFormulaSpec['weights']>;
}

export interface PrevYearCutline {
  year: number;
  quota: number;
  competitionRate?: number;
  additionalPassRank?: number;
  cut70Score?: number;
  cut70PercentileAvg?: number;
  estimatedFirstPassScore?: number;
  estimatedFinalPassScore?: number;
}

export interface DepartmentEntry {
  id: string;
  universityId: string;
  college: string;
  name: string;
  group: AdmissionGroup;
  track: Track;
  /** 정시 전형명 (예: '일반전형', '지역균형전형', '교과우수전형', '일반전형1(4영역)') */
  admissionType: string;
  formulaId?: string;
  override?: DepartmentOverride;
  nonCsatFactor?: string;
  isCarryoverOnly?: boolean;
  isGroupMoved?: boolean;
  convTableStatus?: '공지완료' | '미공지' | '미확인' | '불필요';
  prevYear: PrevYearCutline;
  dataSource: DataSourceTag;
  ruleStatus?: RuleStatus;
  note?: string;
}

export type Verdict =
  | '최초합'
  | '추합 안정'
  | '추합 적정'
  | '추합 소신'
  | '불합격'
  | '지원불가'
  | '입결미등록';

export type PredictionMode = 'precise' | 'percentile-approx' | 'no-cutline';

export interface ScoreBreakdownItem {
  area: string;
  rawInput: string;
  convertedValue: number;
  weightLabel: string;
  contribution: number;
  note?: string;
}

export interface CalculationOutput {
  eligible: boolean;
  ineligibleReasons: string[];
  totalScore: number;
  scale: number;
  selectedVariantLabel?: string;
  breakdown: ScoreBreakdownItem[];
  appliedRulesSummary: string[];
  advantageTags: string[];
}

export interface PredictionResult {
  department: DepartmentEntry;
  university: UniversityRecord;
  mode: PredictionMode;
  verdict: Verdict;
  eligible: boolean;
  ineligibleReasons: string[];
  myScore: number | null;
  scale: number | null;
  cut70Score: number | null;
  adjustedCut70Score?: number | null;
  cutShift2026To2027?: number | null;
  scoreDiffFrom70: number | null;
  estimatedFirstPassCut: number | null;
  estimatedFinalPassCut: number | null;
  myPercentileAvg: number;
  cut70PercentileAvg: number | null;
  percentileDiffFrom70: number | null;
  turnoverRate: number | null;
  breakdown: ScoreBreakdownItem[];
  appliedRulesSummary: string[];
  advantageTags: string[];
  nonCsatWarning?: string;
}

export interface PortfolioSlots {
  가: string | null;
  나: string | null;
  다: string | null;
}

export interface SavedPortfolio {
  id: string;
  name: string;
  createdAt: string;
  slots: PortfolioSlots;
}

export interface PortfolioDiagnosis {
  selectedCount: number;
  stableCount: number;
  moderateCount: number;
  reachCount: number;
  riskyCount: number;
  unpredictableCount: number;
  riskLevel: '미완성' | '안정형' | '균형형' | '상향공격형' | '고위험';
  headline: string;
  advice: string;
}

export interface DatasetBundle {
  version: string;
  updatedAt: string;
  examStats: ExamStats;
  conversionTables: ConversionTable[];
  universities: UniversityRecord[];
  formulas: FormulaProfile[];
  departments: DepartmentEntry[];
}
