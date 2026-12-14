import { EXAM_STATS_2026, lookup2026StdFromPercentile } from '../data/scoreShift2026.ts';
import { calculateUniversityScore, checkEligibility } from './calculator.ts';
import { lookupStdFromPercentile } from './scoreLookup.ts';
import type {
  ConversionTable,
  DatasetBundle,
  DepartmentEntry,
  DepartmentOverride,
  ExamStats,
  FormulaProfile,
  PredictionResult,
  SingleFormulaSpec,
  StudentScore,
  Track,
  UniversityRecord,
  Verdict,
} from './types.ts';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const shiftCacheByTables = new WeakMap<ConversionTable[], Map<string, number | null>>();

function formulaUsesNonPercentile(formula: FormulaProfile): boolean {
  const checkSpec = (s: SingleFormulaSpec) =>
    s.koreanMetric !== 'percentile' ||
    s.mathMetric !== 'percentile' ||
    s.inquiryMetric !== 'percentile';
  return formula.kind === 'single'
    ? checkSpec(formula.spec)
    : formula.variants.some(checkSpec);
}

function buildMatchedSyntheticScore(
  pct: number,
  track: Track,
  use2026: boolean
): StudentScore {
  const isScience = track === '자연' || track === '의약학';
  const s1 = isScience ? '물리학Ⅰ' : '생활과 윤리';
  const s2 = isScience ? '지구과학Ⅰ' : '사회·문화';
  const cat = isScience ? '과탐' : '사탐';
  const getStd = (subj: string) =>
    use2026
      ? lookup2026StdFromPercentile(subj, pct)
      : lookupStdFromPercentile(subj, pct).stdScore;

  return {
    korean: { subject: '언어와 매체', stdScore: getStd('국어'), percentile: pct, grade: 2 },
    math: { subject: '미적분', stdScore: getStd('수학'), percentile: pct, grade: 2 },
    english: { grade: 2 },
    history: { grade: 2 },
    inquiry1: { category: cat, subject: s1, stdScore: getStd(s1), percentile: pct, grade: 2 },
    inquiry2: { category: cat, subject: s2, stdScore: getStd(s2), percentile: pct, grade: 2 },
  };
}

function computeScoreShift2026To2027(
  formula: FormulaProfile,
  override: DepartmentOverride | undefined,
  track: Track,
  cutPct: number,
  scale: number,
  examStats2027: ExamStats,
  conversionTables: ConversionTable[]
): number | null {
  if (!formulaUsesNonPercentile(formula) || scale <= 0) {
    return null;
  }
  let cache = shiftCacheByTables.get(conversionTables);
  if (!cache) {
    cache = new Map();
    shiftCacheByTables.set(conversionTables, cache);
  }
  const cacheKey = `${formula.id}|${track}|${cutPct}|${override ? JSON.stringify(override) : ''}`;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey)!;
  }

  const syn26 = buildMatchedSyntheticScore(cutPct, track, true);
  const syn27 = buildMatchedSyntheticScore(cutPct, track, false);
  const out26 = calculateUniversityScore(
    syn26,
    formula,
    override,
    EXAM_STATS_2026,
    conversionTables
  );
  const out27 = calculateUniversityScore(
    syn27,
    formula,
    override,
    examStats2027,
    conversionTables
  );
  const rawShift = round2(out27.totalScore - out26.totalScore);
  const valid =
    Number.isFinite(rawShift) &&
    Math.abs(rawShift) >= 0.5 &&
    Math.abs(rawShift) <= scale * 0.06;
  const shift = valid ? rawShift : null;
  cache.set(cacheKey, shift);
  return shift;
}

export function computeMyPercentileAvg(score: StudentScore): number {
  const inqAvg = (score.inquiry1.percentile + score.inquiry2.percentile) / 2;
  return round2((score.korean.percentile + score.math.percentile + inqAvg) / 3);
}

function classifyByCutBand(
  value: number,
  firstPassCut: number,
  cut70: number,
  finalPassCut: number,
  riskMargin: number
): Verdict {
  if (value >= firstPassCut) {
    return '최초합';
  }
  if (value >= cut70) {
    return '추합 안정';
  }
  if (value >= finalPassCut) {
    return '추합 적정';
  }
  if (value >= finalPassCut - riskMargin) {
    return '추합 소신';
  }
  return '불합격';
}

export function predictDepartment(
  score: StudentScore,
  dept: DepartmentEntry,
  univ: UniversityRecord,
  formula: FormulaProfile | undefined,
  examStats: ExamStats,
  conversionTables: ConversionTable[]
): PredictionResult {
  const myPercentileAvg = computeMyPercentileAvg(score);
  const { prevYear } = dept;
  const turnoverRate =
    prevYear.quota > 0 && prevYear.additionalPassRank !== undefined
      ? round2((prevYear.additionalPassRank / prevYear.quota) * 100)
      : null;

  const nonCsatWarning = dept.nonCsatFactor
    ? `수능 외 요소 반영: ${dept.nonCsatFactor}`
    : undefined;

  // 1) Formula exists -> calculate exact university converted score
  const calc = formula
    ? calculateUniversityScore(
        score,
        formula,
        dept.override,
        examStats,
        conversionTables
      )
    : null;

  // Even without a formula, department-level overrides (e.g. requiredMath, requiredInquiryCategory) must still be checked!
  const overrideOnlyReasons = !formula
    ? checkEligibility(score, {
        requiredMath: dept.override?.requiredMath,
        requiredInquiryCategory: dept.override?.requiredInquiryCategory,
        minInquiryCategoryCount: dept.override?.minInquiryCategoryCount,
        minHistoryGrade: dept.override?.minHistoryGrade,
        minEnglishGrade: dept.override?.minEnglishGrade,
      })
    : [];

  const eligible = calc ? calc.eligible : overrideOnlyReasons.length === 0;
  const ineligibleReasons = calc ? calc.ineligibleReasons : overrideOnlyReasons;

  const cut70PercentileAvg = prevYear.cut70PercentileAvg ?? null;
  const percentileDiffFrom70 =
    cut70PercentileAvg !== null
      ? round2(myPercentileAvg - cut70PercentileAvg)
      : null;

  // 2) Precise mode: valid formula AND prevYear.cut70Score present
  if (calc && prevYear.cut70Score !== undefined) {
    const cut70 = prevYear.cut70Score;
    const scale = calc.scale;
    const cutShift2026To2027 =
      formula && prevYear.year === 2026 && cut70PercentileAvg !== null
        ? computeScoreShift2026To2027(
            formula,
            dept.override,
            dept.track,
            cut70PercentileAvg,
            scale,
            examStats,
            conversionTables
          )
        : null;
    const adjustedCut70Score =
      cutShift2026To2027 !== null ? round2(cut70 + cutShift2026To2027) : null;
    const effectiveCut70 = adjustedCut70Score ?? cut70;

    const turnoverRatio =
      prevYear.quota > 0 && prevYear.additionalPassRank !== undefined
        ? prevYear.additionalPassRank / prevYear.quota
        : 0.5;

    // Calibrated cut spreads relative to effective scoring band (scale - baseScore) & turnover rate
    const primarySpec = formula
      ? formula.kind === 'single'
        ? formula.spec
        : formula.variants[0]
      : undefined;
    const baseScore =
      primarySpec?.baseScore && primarySpec.baseScore > 0 && primarySpec.baseScore < scale
        ? primarySpec.baseScore
        : 0;
    const effectiveScale = Math.max(scale - baseScore, 1);

    const spreadFirst = round2(
      effectiveScale * (0.0025 + Math.min(turnoverRatio, 2.5) * 0.0022)
    );
    const spreadFinal = round2(
      effectiveScale * (0.002 + Math.min(turnoverRatio, 2.5) * 0.0018)
    );
    const riskMargin = round2(effectiveScale * 0.0075);

    const estimatedFirstPassCut =
      prevYear.estimatedFirstPassScore ?? round2(effectiveCut70 + spreadFirst);
    const estimatedFinalPassCut =
      prevYear.estimatedFinalPassScore ?? round2(effectiveCut70 - spreadFinal);

    const scoreDiffFrom70 = round2(calc.totalScore - effectiveCut70);
    const verdict: Verdict = !eligible
      ? '지원불가'
      : classifyByCutBand(
          calc.totalScore,
          estimatedFirstPassCut,
          effectiveCut70,
          estimatedFinalPassCut,
          riskMargin
        );

    return {
      department: dept,
      university: univ,
      mode: 'precise',
      verdict,
      eligible,
      ineligibleReasons,
      myScore: calc.totalScore,
      scale,
      cut70Score: cut70,
      adjustedCut70Score,
      cutShift2026To2027,
      scoreDiffFrom70,
      estimatedFirstPassCut,
      estimatedFinalPassCut,
      myPercentileAvg,
      cut70PercentileAvg,
      percentileDiffFrom70,
      turnoverRate,
      breakdown: calc.breakdown,
      appliedRulesSummary:
        cutShift2026To2027 !== null
          ? [
              ...calc.appliedRulesSummary,
              `2026→2027 표점 난이도 보정 적용 (2026 원 컷 ${cut70} → 보정 ${adjustedCut70Score}, ${cutShift2026To2027 > 0 ? '+' : ''}${cutShift2026To2027}점)`,
            ]
          : calc.appliedRulesSummary,
      advantageTags: calc.advantageTags,
      nonCsatWarning,
    };
  }

  // 3) Percentile-approx mode: formula or cut70Score missing, but cut70PercentileAvg exists
  if (cut70PercentileAvg !== null) {
    const turnoverRatio =
      prevYear.quota > 0 && prevYear.additionalPassRank !== undefined
        ? prevYear.additionalPassRank / prevYear.quota
        : 0.5;
    const spreadFirstPct = round2(0.8 + Math.min(turnoverRatio, 2.5) * 0.5);
    const spreadFinalPct = round2(0.7 + Math.min(turnoverRatio, 2.5) * 0.4);
    const riskMarginPct = 2.0;

    const estFirstPct = round2(cut70PercentileAvg + spreadFirstPct);
    const estFinalPct = round2(cut70PercentileAvg - spreadFinalPct);

    const verdict: Verdict = !eligible
      ? '지원불가'
      : classifyByCutBand(
          myPercentileAvg,
          estFirstPct,
          cut70PercentileAvg,
          estFinalPct,
          riskMarginPct
        );

    const baseRules = calc ? calc.appliedRulesSummary : [];
    const approxNotice = calc
      ? '환산점수 70% 컷 미등록 — 국·수·탐 백분위 70% 컷 기준 근사 예측'
      : '세부 환산식 미등록 — 국·수·탐 백분위 70% 컷 기준 근사 예측';

    return {
      department: dept,
      university: univ,
      mode: 'percentile-approx',
      verdict,
      eligible,
      ineligibleReasons,
      myScore: calc ? calc.totalScore : null,
      scale: calc ? calc.scale : null,
      cut70Score: null,
      scoreDiffFrom70: null,
      estimatedFirstPassCut: null,
      estimatedFinalPassCut: null,
      myPercentileAvg,
      cut70PercentileAvg,
      percentileDiffFrom70,
      turnoverRate,
      breakdown: calc ? calc.breakdown : [],
      appliedRulesSummary: [approxNotice, ...baseRules],
      advantageTags: calc ? calc.advantageTags : [],
      nonCsatWarning,
    };
  }

  // 4) No-cutline mode: neither score cutline nor percentile cutline exists
  return {
    department: dept,
    university: univ,
    mode: 'no-cutline',
    verdict: !eligible ? '지원불가' : '입결미등록',
    eligible,
    ineligibleReasons,
    myScore: calc ? calc.totalScore : null,
    scale: calc ? calc.scale : null,
    cut70Score: null,
    scoreDiffFrom70: null,
    estimatedFirstPassCut: null,
    estimatedFinalPassCut: null,
    myPercentileAvg,
    cut70PercentileAvg: null,
    percentileDiffFrom70: null,
    turnoverRate,
    breakdown: calc ? calc.breakdown : [],
    appliedRulesSummary: [
      ...(calc ? calc.appliedRulesSummary : []),
      '전년도 입결 미등록 — 학과 편집에서 70% 컷 또는 백분위 컷을 입력하면 예측이 활성화됩니다.',
    ],
    advantageTags: calc ? calc.advantageTags : [],
    nonCsatWarning,
  };
}

export function predictAll(
  score: StudentScore,
  dataset: DatasetBundle
): PredictionResult[] {
  const univMap = new Map(dataset.universities.map((u) => [u.id, u]));
  const formulaMap = new Map(dataset.formulas.map((f) => [f.id, f]));

  return dataset.departments.map((dept) => {
    const univ: UniversityRecord = univMap.get(dept.universityId) ?? {
      id: dept.universityId,
      name: dept.universityId,
      region: '서울',
    };
    const formula = dept.formulaId ? formulaMap.get(dept.formulaId) : undefined;
    return predictDepartment(
      score,
      dept,
      univ,
      formula,
      dataset.examStats,
      dataset.conversionTables
    );
  });
}
