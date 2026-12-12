import type {
  AreaMetric,
  BonusRule,
  EligibilityRule,
  FormulaProfile,
  GradeTableRule,
  InquiryMetric,
  SingleFormulaSpec,
} from '../engine/types.ts';

export const ENG_RATIO_STRICT: GradeTableRule = {
  mode: 'ratio',
  pointsByGrade: { 1: 100, 2: 96, 3: 90, 4: 82, 5: 72, 6: 60, 7: 45, 8: 30, 9: 15 },
};

export const ENG_RATIO_MODERATE: GradeTableRule = {
  mode: 'ratio',
  pointsByGrade: { 1: 100, 2: 98, 3: 95, 4: 90, 5: 82, 6: 72, 7: 60, 8: 45, 9: 30 },
};

export const ENG_RATIO_SOFT: GradeTableRule = {
  mode: 'ratio',
  pointsByGrade: { 1: 100, 2: 99, 3: 97, 4: 92, 5: 85, 6: 76, 7: 65, 8: 50, 9: 35 },
};

export const HIST_BONUS_STD: GradeTableRule = {
  mode: 'bonus',
  pointsByGrade: { 1: 10, 2: 10, 3: 10, 4: 10, 5: 9.8, 6: 9.6, 7: 9.4, 8: 9.2, 9: 9.0 },
};

export const HIST_DEDUCT_STD: GradeTableRule = {
  mode: 'deduction',
  pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0.5, 6: 1.0, 7: 1.5, 8: 2.0, 9: 3.0 },
};

export interface StdFormulaInput {
  id: string;
  universityId: string;
  label: string;
  scale?: number;
  koreanMetric?: AreaMetric;
  mathMetric?: AreaMetric;
  inquiryMetric?: InquiryMetric;
  inquiryCount?: 1 | 2;
  conversionTableId?: string;
  allowSecondLangReplace?: boolean;
  weights: { korean: number; math: number; inquiry: number; english?: number };
  englishScoring?: GradeTableRule;
  historyScoring?: GradeTableRule;
  bonuses?: BonusRule;
  eligibility?: EligibilityRule;
}

export function makeStdFormula(p: StdFormulaInput): FormulaProfile {
  const inqMetric = p.inquiryMetric ?? 'convertedStdScore';
  return {
    kind: 'single',
    id: p.id,
    universityId: p.universityId,
    label: p.label,
    spec: {
      id: p.id,
      label: p.label,
      scoringBase: 'normalizedScale',
      scale: p.scale ?? 1000,
      koreanMetric: p.koreanMetric ?? 'stdScore',
      mathMetric: p.mathMetric ?? 'stdScore',
      inquiryMetric: inqMetric,
      conversionTableId:
        inqMetric === 'convertedStdScore'
          ? (p.conversionTableId ?? 'conv-major-integrated')
          : undefined,
      inquiryCount: p.inquiryCount ?? 2,
      allowSecondLangReplace: p.allowSecondLangReplace,
      weights: p.weights,
      englishScoring: p.englishScoring ?? ENG_RATIO_MODERATE,
      historyScoring: p.historyScoring ?? HIST_DEDUCT_STD,
      bonuses: p.bonuses,
      eligibility: p.eligibility,
    },
  };
}

export interface TopNFormulaInput {
  id: string;
  universityId: string;
  label: string;
  scale?: number;
  topNCount: number;
  topNWeights: number[];
  koreanMetric?: AreaMetric;
  mathMetric?: AreaMetric;
  inquiryMetric?: InquiryMetric;
  inquiryCount?: 1 | 2;
  includeEnglishInPool?: boolean;
  englishScoring?: GradeTableRule;
  historyScoring?: GradeTableRule;
  bonuses?: BonusRule;
  eligibility?: EligibilityRule;
}

export function makeTopNFormula(p: TopNFormulaInput): FormulaProfile {
  const inqMetric = p.inquiryMetric ?? 'percentile';
  return {
    kind: 'single',
    id: p.id,
    universityId: p.universityId,
    label: p.label,
    spec: {
      id: p.id,
      label: p.label,
      scoringBase: 'normalizedScale',
      scale: p.scale ?? 1000,
      selectionMode: 'topN',
      topNCount: p.topNCount,
      topNWeights: p.topNWeights,
      koreanMetric: p.koreanMetric ?? 'percentile',
      mathMetric: p.mathMetric ?? 'percentile',
      inquiryMetric: inqMetric,
      conversionTableId:
        inqMetric === 'convertedStdScore' ? 'conv-major-integrated' : undefined,
      inquiryCount: p.inquiryCount ?? 1,
      weights: { korean: 0, math: 0, inquiry: 0, english: 0 },
      englishScoring:
        p.englishScoring ??
        (p.includeEnglishInPool === false
          ? {
              mode: 'bonus',
              pointsByGrade: { 1: 100, 2: 98, 3: 95, 4: 90, 5: 82, 6: 72, 7: 60, 8: 45, 9: 30 },
            }
          : ENG_RATIO_MODERATE),
      historyScoring: p.historyScoring ?? HIST_BONUS_STD,
      bonuses: p.bonuses,
      eligibility: p.eligibility,
    },
  };
}

export function makeBestOfFormula(
  id: string,
  universityId: string,
  label: string,
  variants: SingleFormulaSpec[]
): FormulaProfile {
  return {
    kind: 'bestOf',
    id,
    universityId,
    label,
    variants,
  };
}
