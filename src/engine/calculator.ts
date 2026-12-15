import type {
  AreaMetric,
  BonusRule,
  CalculationOutput,
  ConversionTable,
  DepartmentOverride,
  EligibilityRule,
  ExamStats,
  FormulaAreaKey,
  FormulaProfile,
  GradeCutoffArea,
  GradeTableRule,
  InquiryCategory,
  InquiryMetric,
  ScoreBreakdownItem,
  SingleFormulaSpec,
  StudentScore,
} from './types.ts';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isScienceII(subjectName: string): boolean {
  return subjectName.includes('Ⅱ') || subjectName.includes('II') || subjectName.endsWith('2');
}

export function lookupConversionTable(
  table: ConversionTable,
  percentile: number,
  category?: InquiryCategory
): number {
  const p = clamp(percentile, 0, 100);
  const pointMap =
    category === '과탐' && table.sciencePoints
      ? table.sciencePoints
      : category === '사탐' && table.socialPoints
        ? table.socialPoints
        : table.points;

  const keys = Object.keys(pointMap)
    .map(Number)
    .filter((k) => !Number.isNaN(k))
    .sort((a, b) => a - b);

  if (keys.length === 0) {
    return p;
  }

  if (pointMap[p] !== undefined) {
    return pointMap[p];
  }

  if (p <= keys[0]) {
    return pointMap[keys[0]];
  }
  const lastKey = keys[keys.length - 1];
  if (p >= lastKey) {
    return pointMap[lastKey];
  }

  let low = keys[0];
  let high = lastKey;
  for (let i = 0; i < keys.length - 1; i++) {
    if (keys[i] <= p && p <= keys[i + 1]) {
      low = keys[i];
      high = keys[i + 1];
      break;
    }
  }

  if (high === low) {
    return pointMap[low];
  }

  const ratio = (p - low) / (high - low);
  return round2(pointMap[low] + (pointMap[high] - pointMap[low]) * ratio);
}

export function applyDepartmentOverride(
  base: SingleFormulaSpec,
  override?: DepartmentOverride
): SingleFormulaSpec {
  if (!override) {
    return base;
  }

  const mergedEligibility: EligibilityRule | undefined =
    base.eligibility ||
    override.requiredMath ||
    override.requiredInquiryCategory ||
    override.minInquiryCategoryCount !== undefined ||
    override.minHistoryGrade !== undefined ||
    override.minEnglishGrade !== undefined ||
    override.gradeSumCutoff !== undefined
      ? {
          ...base.eligibility,
          ...(override.requiredMath ? { requiredMath: override.requiredMath } : {}),
          ...(override.requiredInquiryCategory
            ? { requiredInquiryCategory: override.requiredInquiryCategory }
            : {}),
          ...(override.minInquiryCategoryCount !== undefined
            ? { minInquiryCategoryCount: override.minInquiryCategoryCount }
            : {}),
          ...(override.minHistoryGrade !== undefined
            ? { minHistoryGrade: override.minHistoryGrade }
            : {}),
          ...(override.minEnglishGrade !== undefined
            ? { minEnglishGrade: override.minEnglishGrade }
            : {}),
          ...(override.gradeSumCutoff !== undefined
            ? { gradeSumCutoff: override.gradeSumCutoff }
            : {}),
        }
      : undefined;

  const mergedBonuses: BonusRule | undefined =
    base.bonuses || override.bonuses
      ? {
          ...base.bonuses,
          ...override.bonuses,
        }
      : undefined;

  return {
    ...base,
    inquiryCount: override.inquiryCount ?? base.inquiryCount,
    allowSecondLangReplace: override.allowSecondLangReplace ?? base.allowSecondLangReplace,
    weights: {
      ...base.weights,
      ...(override.weights ?? {}),
    },
    eligibility: mergedEligibility,
    bonuses: mergedBonuses,
  };
}

export function checkEligibility(
  score: StudentScore,
  eligibility?: EligibilityRule
): string[] {
  if (!eligibility) {
    return [];
  }
  const reasons: string[] = [];

  if (eligibility.requiredMath && eligibility.requiredMath.length > 0) {
    if (!eligibility.requiredMath.includes(score.math.subject)) {
      reasons.push(
        `수학 선택과목 조건 미충족 (${eligibility.requiredMath.join('·')} 필수, 현재 ${score.math.subject})`
      );
    }
  }

  const inquiryCats = [score.inquiry1.category, score.inquiry2.category];
  if (eligibility.requiredInquiryCategory) {
    const neededCount = eligibility.minInquiryCategoryCount ?? 2;
    const actualCount = inquiryCats.filter(
      (cat) => cat === eligibility.requiredInquiryCategory
    ).length;
    if (actualCount < neededCount) {
      reasons.push(
        `탐구 지정과목 미충족 (${eligibility.requiredInquiryCategory} ${neededCount}과목 필수, 현재 ${actualCount}과목)`
      );
    }
  }

  if (
    eligibility.minHistoryGrade !== undefined &&
    score.history.grade > eligibility.minHistoryGrade
  ) {
    reasons.push(
      `한국사 최저등급 미충족 (${eligibility.minHistoryGrade}등급 이내 필수, 현재 ${score.history.grade}등급)`
    );
  }

  if (
    eligibility.minEnglishGrade !== undefined &&
    score.english.grade > eligibility.minEnglishGrade
  ) {
    reasons.push(
      `영어 최저등급 미충족 (${eligibility.minEnglishGrade}등급 이내 필수, 현재 ${score.english.grade}등급)`
    );
  }

  if (eligibility.gradeSumCutoff) {
    const c = eligibility.gradeSumCutoff;
    const inqG =
      c.inquiryMode === 'best1'
        ? Math.min(score.inquiry1.grade, score.inquiry2.grade)
        : c.inquiryMode === 'avgFloor'
          ? Math.floor((score.inquiry1.grade + score.inquiry2.grade) / 2)
          : (score.inquiry1.grade + score.inquiry2.grade) / 2;
    const areaGrade: Record<GradeCutoffArea, number> = {
      korean: score.korean.grade,
      math: score.math.grade,
      english: score.english.grade,
      inquiry: inqG,
    };
    const req = c.requiredAreas ?? [];
    const reqSum = req.reduce((acc, a) => acc + areaGrade[a], 0);
    const remainingCount = Math.max(0, c.count - req.length);
    const otherGrades = c.areas
      .filter((a) => !req.includes(a))
      .map((a) => areaGrade[a])
      .sort((a, b) => a - b)
      .slice(0, remainingCount);
    const actualSum = reqSum + otherGrades.reduce((acc, v) => acc + v, 0);
    if (actualSum > c.maxSum + 1e-9) {
      const sumText = Number.isInteger(actualSum) ? String(actualSum) : actualSum.toFixed(1);
      reasons.push(
        `수능 최저학력기준 미충족 (${c.label ?? `${c.count}개 영역 합 ${c.maxSum}등급 이내`}, 현재 ${sumText}등급)`
      );
    }
  }

  return reasons;
}

function getGradeTableDelta(rule: GradeTableRule, grade: number): number {
  const clampedGrade = clamp(Math.round(grade), 1, 9);
  const raw = rule.pointsByGrade[clampedGrade] ?? 0;
  if (rule.mode === 'deduction') {
    // Allow tables to store either negative (-0.5) or positive (0.5) deduction magnitudes
    return raw > 0 ? -raw : raw;
  }
  return raw;
}

function resolveAreaMetricValue(
  metric: AreaMetric,
  stdScore: number,
  percentile: number,
  maxStd: number
): number {
  if (metric === 'percentile') {
    return percentile;
  }
  if (metric === 'stdScoreRatio') {
    return maxStd > 0 ? (stdScore / maxStd) * 100 : 0;
  }
  return stdScore;
}

function resolveAreaNormalized100(
  metric: AreaMetric,
  stdScore: number,
  percentile: number,
  maxStd: number,
  stdDenominator?: 200 | 'maxStd'
): number {
  if (metric === 'percentile') {
    return percentile;
  }
  if (metric === 'stdScoreRatio') {
    return maxStd > 0 ? (stdScore / maxStd) * 100 : 0;
  }
  const denom = stdDenominator === 200 ? 200 : maxStd;
  return denom > 0 ? (stdScore / denom) * 100 : 0;
}

interface EffectiveInquiryResult {
  items: {
    label: string;
    category: InquiryCategory;
    subject: string;
    stdScore: number;
    percentile: number;
    value: number;
    replacedBySecondLang: boolean;
  }[];
  replacedNote?: string;
}

function computeEffectiveInquiries(
  score: StudentScore,
  spec: SingleFormulaSpec,
  examStats: ExamStats,
  tableMap: Map<string, ConversionTable>
): EffectiveInquiryResult {
  const table = spec.conversionTableId ? tableMap.get(spec.conversionTableId) : undefined;

  const scoreForInquiry = (
    percentile: number,
    stdScore: number,
    category: InquiryCategory,
    grade: number
  ): number => {
    const metric: InquiryMetric = spec.inquiryMetric;
    if (metric === 'percentile') {
      return percentile;
    }
    if (metric === 'grade' && spec.areaGradeTable) {
      return spec.areaGradeTable[clamp(grade, 1, 9)] ?? 0;
    }
    if (metric === 'convertedStdScore' && table) {
      return lookupConversionTable(table, percentile, category);
    }
    return stdScore;
  };

  const candidates = [
    {
      label: '탐구1',
      category: score.inquiry1.category,
      subject: score.inquiry1.subject,
      stdScore: score.inquiry1.stdScore,
      percentile: score.inquiry1.percentile,
      value: scoreForInquiry(
        score.inquiry1.percentile,
        score.inquiry1.stdScore,
        score.inquiry1.category,
        score.inquiry1.grade
      ),
      replacedBySecondLang: false,
    },
    {
      label: '탐구2',
      category: score.inquiry2.category,
      subject: score.inquiry2.subject,
      stdScore: score.inquiry2.stdScore,
      percentile: score.inquiry2.percentile,
      value: scoreForInquiry(
        score.inquiry2.percentile,
        score.inquiry2.stdScore,
        score.inquiry2.category,
        score.inquiry2.grade
      ),
      replacedBySecondLang: false,
    },
  ];

  let replacedNote: string | undefined;
  if (spec.allowSecondLangReplace && score.secondLang?.enabled) {
    const secondLangPct =
      examStats.secondLangGradeToPercentile[clamp(score.secondLang.grade, 1, 9)] ?? 50;
    const secondLangValue = scoreForInquiry(
      secondLangPct,
      secondLangPct * 0.7,
      '사탐',
      score.secondLang.grade
    );

    // Only replace a 사탐 subject if secondLang yields a higher converted value
    const socialIndices = candidates
      .map((c, idx) => ({ idx, c }))
      .filter(({ c }) => c.category === '사탐')
      .sort((a, b) => a.c.value - b.c.value);

    if (socialIndices.length > 0 && secondLangValue > socialIndices[0].c.value) {
      const targetIdx = socialIndices[0].idx;
      const oldSubj = candidates[targetIdx].subject;
      candidates[targetIdx] = {
        label: `제2외국어 대체(${oldSubj})`,
        category: '사탐',
        subject: score.secondLang.subject,
        stdScore: round2(secondLangPct * 0.7),
        percentile: secondLangPct,
        value: secondLangValue,
        replacedBySecondLang: true,
      };
      replacedNote = `제2외국어(${score.secondLang.subject} ${score.secondLang.grade}등급)로 ${oldSubj} 대체 적용`;
    }
  }

  if (spec.inquiryCount === 1) {
    const best = candidates[0].value >= candidates[1].value ? candidates[0] : candidates[1];
    return {
      items: [best],
      replacedNote,
    };
  }

  return { items: candidates, replacedNote };
}

function metricLabel(metric: AreaMetric | InquiryMetric): string {
  switch (metric) {
    case 'stdScore':
      return '표준점수';
    case 'percentile':
      return '백분위';
    case 'stdScoreRatio':
      return '표점 최고점 비율';
    case 'convertedStdScore':
      return '변환표준점수';
    case 'grade':
      return '등급환산';
  }
}

export function evaluateSingleFormula(
  score: StudentScore,
  spec: SingleFormulaSpec,
  examStats: ExamStats,
  conversionTables: ConversionTable[]
): CalculationOutput {
  const tableMap = new Map(conversionTables.map((t) => [t.id, t]));
  const ineligibleReasons = checkEligibility(score, spec.eligibility);
  const eligible = ineligibleReasons.length === 0;

  const effectiveInq = computeEffectiveInquiries(score, spec, examStats, tableMap);
  const inqAvgValue =
    effectiveInq.items.reduce((acc, item) => acc + item.value, 0) /
    effectiveInq.items.length;
  const inqSumValue = effectiveInq.items.reduce((acc, item) => acc + item.value, 0);
  const inqAvgPercentile =
    effectiveInq.items.reduce((acc, item) => acc + item.percentile, 0) /
    effectiveInq.items.length;

  const breakdown: ScoreBreakdownItem[] = [];
  const appliedRulesSummary: string[] = [];
  const advantageTags: string[] = [];

  let koreanContrib = 0;
  let mathContrib = 0;
  let inquiryContrib = 0;
  let englishContrib = 0;
  let historyContrib = 0;

  if (spec.scoringBase === 'rawWeighted') {
    const korVal = resolveAreaMetricValue(
      spec.koreanMetric,
      score.korean.stdScore,
      score.korean.percentile,
      examStats.koreanMaxStd
    );
    const mathVal = resolveAreaMetricValue(
      spec.mathMetric,
      score.math.stdScore,
      score.math.percentile,
      examStats.mathMaxStd
    );
    // For rawWeighted, inquiryMetric uses sum of effective inquiries (scaled by 2 if inquiryCount === 1 to stay comparable, or direct if weight expects 1-subject)
    const inqVal = spec.inquiryCount === 2 ? inqSumValue : inqAvgValue;

    koreanContrib = round2(korVal * spec.weights.korean);
    mathContrib = round2(mathVal * spec.weights.math);
    inquiryContrib = round2(inqVal * spec.weights.inquiry);

    breakdown.push({
      area: '국어',
      rawInput: `${score.korean.subject} · 표점 ${score.korean.stdScore} / 백 ${score.korean.percentile}`,
      convertedValue: round2(korVal),
      weightLabel: `× ${spec.weights.korean}`,
      contribution: koreanContrib,
    });
    breakdown.push({
      area: '수학',
      rawInput: `${score.math.subject} · 표점 ${score.math.stdScore} / 백 ${score.math.percentile}`,
      convertedValue: round2(mathVal),
      weightLabel: `× ${spec.weights.math}`,
      contribution: mathContrib,
    });
    breakdown.push({
      area: `탐구(${spec.inquiryCount}과목)`,
      rawInput: effectiveInq.items.map((i) => `${i.subject}(${i.percentile})`).join(', '),
      convertedValue: round2(inqVal),
      weightLabel: `× ${spec.weights.inquiry}`,
      contribution: inquiryContrib,
      note: effectiveInq.replacedNote,
    });

    appliedRulesSummary.push(
      `산출 방식: 원점수 가중 합산 (국 ×${spec.weights.korean}, 수 ×${spec.weights.math}, 탐 ×${spec.weights.inquiry})`
    );
  } else {
    // normalizedScale
    const korNorm =
      spec.koreanMetric === 'grade' && spec.areaGradeTable
        ? (spec.areaGradeTable[clamp(score.korean.grade, 1, 9)] ?? 0)
        : resolveAreaNormalized100(
            spec.koreanMetric,
            score.korean.stdScore,
            score.korean.percentile,
            examStats.koreanMaxStd,
            spec.stdDenominator
          );
    const mathNorm =
      spec.mathMetric === 'grade' && spec.areaGradeTable
        ? (spec.areaGradeTable[clamp(score.math.grade, 1, 9)] ?? 0)
        : resolveAreaNormalized100(
            spec.mathMetric,
            score.math.stdScore,
            score.math.percentile,
            examStats.mathMaxStd,
            spec.stdDenominator
          );

    const table = spec.conversionTableId ? tableMap.get(spec.conversionTableId) : undefined;
    let inqMax = examStats.inquiryMaxStd;
    let inqNormOverride: number | undefined;
    if (spec.inquiryMetric === 'grade' && spec.areaGradeTable) {
      inqMax = 100;
    } else if (spec.inquiryMetric === 'percentile') {
      inqMax = 100;
    } else if (
      spec.stdDenominator === 200 &&
      (spec.inquiryMetric === 'stdScore' || spec.inquiryMetric === 'convertedStdScore')
    ) {
      // 200점 고정 분모 체계에서는 탐구 1과목 평균 만점 100점 (= 2과목 합 200점) 기준
      inqMax = 100;
    } else if (spec.inquiryMetric === 'convertedStdScore' && table) {
      if (table.socialPoints || table.sciencePoints) {
        const getCatMax = (cat: InquiryCategory): number => {
          const map =
            cat === '과탐' && table.sciencePoints
              ? table.sciencePoints
              : cat === '사탐' && table.socialPoints
                ? table.socialPoints
                : table.points;
          const vals = Object.values(map);
          const m = vals.length > 0 ? Math.max(...vals) : 0;
          return m > 0 ? m : examStats.inquiryMaxStd;
        };
        const normSum = effectiveInq.items.reduce(
          (acc, item) => acc + (item.value / getCatMax(item.category)) * 100,
          0
        );
        inqNormOverride = normSum / effectiveInq.items.length;
      } else {
        const vals = Object.values(table.points);
        const maxTablePoint = vals.length > 0 ? Math.max(...vals) : 0;
        inqMax = maxTablePoint > 0 ? maxTablePoint : examStats.inquiryMaxStd;
      }
    }
    const inqNorm = inqNormOverride ?? (inqMax > 0 ? (inqAvgValue / inqMax) * 100 : 0);

    const baseScore = spec.baseScore && spec.baseScore > 0 && spec.baseScore < spec.scale ? spec.baseScore : 0;
    const effectiveScale = spec.scale - baseScore;
    const scaleFactor = effectiveScale / 100;

    if (baseScore > 0) {
      breakdown.push({
        area: '기본점수',
        rawInput: '대학 고정 기본점수',
        convertedValue: baseScore,
        weightLabel: '기본 부여',
        contribution: baseScore,
      });
      appliedRulesSummary.push(
        `기본점수 ${baseScore}점 + 실질반영 ${effectiveScale}점 (총 ${spec.scale}점)`
      );
    }

    if (spec.avgGradeTable && Object.keys(spec.avgGradeTable).length > 0) {
      const inqGradeVal =
        spec.inquiryCount === 1
          ? Math.min(score.inquiry1.grade, score.inquiry2.grade)
          : (score.inquiry1.grade + score.inquiry2.grade) / 2;
      const avgGrade = clamp(
        (score.korean.grade + score.math.grade + score.english.grade + inqGradeVal) / 4,
        1,
        9
      );
      const lo = Math.floor(avgGrade);
      const hi = Math.ceil(avgGrade);
      const ptsLo = spec.avgGradeTable[lo] ?? 0;
      const ptsHi = spec.avgGradeTable[hi] ?? ptsLo;
      const pts = round2(ptsLo + (ptsHi - ptsLo) * (avgGrade - lo));
      breakdown.push({
        area: '4영역 평균등급 환산',
        rawInput: `국${score.korean.grade}·수${score.math.grade}·영${score.english.grade}·탐${inqGradeVal} (평균 ${round2(avgGrade)}등급)`,
        convertedValue: round2(avgGrade),
        weightLabel: '평균등급 득점표',
        contribution: pts,
      });
      appliedRulesSummary.push(
        `4개 영역 평균등급(${round2(avgGrade)}등급) 득점표 환산 (${spec.scale}점 만점)`
      );
    } else if (spec.selectionMode === 'topN' && spec.topNCount && spec.topNWeights) {
      if (spec.topNPool === 'kme') {
        const engPts =
          spec.englishScoring.pointsByGrade[clamp(score.english.grade, 1, 9)] ?? 0;
        const kmeCandidates = [
          {
            area: '국어',
            rawInput: `${score.korean.subject} · 표점 ${score.korean.stdScore} / 백 ${score.korean.percentile}`,
            norm: korNorm,
          },
          {
            area: '수학',
            rawInput: `${score.math.subject} · 표점 ${score.math.stdScore} / 백 ${score.math.percentile}`,
            norm: mathNorm,
          },
          {
            area: '영어',
            rawInput: `${score.english.grade}등급`,
            norm: engPts,
          },
        ].sort((a, b) => b.norm - a.norm);

        kmeCandidates.forEach((cand, index) => {
          const w = index < spec.topNCount! ? (spec.topNWeights![index] ?? 0) : 0;
          const contrib = round2(cand.norm * (w / 100) * scaleFactor);
          if (cand.area === '국어') koreanContrib = contrib;
          else if (cand.area === '수학') mathContrib = contrib;
          else if (cand.area === '영어') englishContrib = contrib;

          breakdown.push({
            area: cand.area,
            rawInput: cand.rawInput,
            convertedValue: round2(cand.norm),
            weightLabel: w > 0 ? `${w}% (국수영 ${index + 1}위)` : '미반영 (국수영 3위 제외)',
            contribution: contrib,
          });
        });

        const inqW = spec.weights.inquiry;
        inquiryContrib = round2(inqNorm * (inqW / 100) * scaleFactor);
        breakdown.push({
          area: `탐구(${spec.inquiryCount}과목)`,
          rawInput: effectiveInq.items.map((i) => `${i.subject}(${i.percentile})`).join(', '),
          convertedValue: round2(inqNorm),
          weightLabel: `${inqW}% (고정)`,
          contribution: inquiryContrib,
          note: effectiveInq.replacedNote,
        });

        appliedRulesSummary.push(
          `국·수·영 중 우수 ${spec.topNCount}개(${spec.topNWeights.slice(0, spec.topNCount).join('/')}%) + 탐구 ${inqW}% 고정`
        );
      } else if (spec.topNPoolAreas && spec.topNPoolAreas.length > 0) {
        const engPts =
          spec.englishScoring.pointsByGrade[clamp(score.english.grade, 1, 9)] ?? 0;
        const histPts =
          spec.historyScoring.pointsByGrade[clamp(score.history.grade, 1, 9)] ?? 0;
        const areaInfo: Record<
          FormulaAreaKey,
          { area: string; rawInput: string; norm: number; note?: string }
        > = {
          korean: {
            area: '국어',
            rawInput: `${score.korean.subject} · 표점 ${score.korean.stdScore} / 백 ${score.korean.percentile}`,
            norm: korNorm,
          },
          math: {
            area: '수학',
            rawInput: `${score.math.subject} · 표점 ${score.math.stdScore} / 백 ${score.math.percentile}`,
            norm: mathNorm,
          },
          inquiry: {
            area: `탐구(${spec.inquiryCount}과목)`,
            rawInput: effectiveInq.items.map((i) => `${i.subject}(${i.percentile})`).join(', '),
            norm: inqNorm,
            note: effectiveInq.replacedNote,
          },
          english: {
            area: '영어',
            rawInput: `${score.english.grade}등급`,
            norm: engPts,
          },
          history: {
            area: '한국사',
            rawInput: `${score.history.grade}등급`,
            norm: histPts,
          },
        };
        const assignContrib = (key: FormulaAreaKey, contrib: number) => {
          if (key === 'korean') koreanContrib = contrib;
          else if (key === 'math') mathContrib = contrib;
          else if (key === 'inquiry') inquiryContrib = contrib;
          else if (key === 'english') englishContrib = contrib;
          else if (key === 'history') historyContrib = contrib;
        };

        const poolSet = new Set(spec.topNPoolAreas);
        const fixedParts: string[] = [];
        for (const key of ['korean', 'math', 'inquiry', 'english', 'history'] as FormulaAreaKey[]) {
          if (poolSet.has(key)) continue;
          const fw = spec.weights[key] ?? 0;
          if (fw <= 0) continue;
          const info = areaInfo[key];
          const contrib = round2(info.norm * (fw / 100) * scaleFactor);
          assignContrib(key, contrib);
          breakdown.push({
            area: info.area,
            rawInput: info.rawInput,
            convertedValue: round2(info.norm),
            weightLabel: `${fw}% (고정)`,
            contribution: contrib,
            note: info.note,
          });
          fixedParts.push(`${info.area.replace(/\([^)]*\)/, '')} ${fw}%`);
        }

        const poolItems = spec.topNPoolAreas.map((key) => ({ key, ...areaInfo[key] }));
        const reqSet = new Set(spec.topNRequiredAreas ?? []);
        let orderedSelected: typeof poolItems;
        let droppedItems: typeof poolItems;
        if (reqSet.size > 0) {
          const reqItems = poolItems.filter((p) => reqSet.has(p.key));
          const optSorted = poolItems
            .filter((p) => !reqSet.has(p.key))
            .sort((a, b) => b.norm - a.norm);
          const optTake = Math.max(0, spec.topNCount - reqItems.length);
          orderedSelected = [...reqItems, ...optSorted.slice(0, optTake)].sort(
            (a, b) => b.norm - a.norm
          );
          droppedItems = optSorted.slice(optTake);
        } else {
          const sortedPool = [...poolItems].sort((a, b) => b.norm - a.norm);
          orderedSelected = sortedPool.slice(0, spec.topNCount);
          droppedItems = sortedPool.slice(spec.topNCount);
        }

        orderedSelected.forEach((cand, idx) => {
          const w = spec.topNWeights![idx] ?? 0;
          const contrib = round2(cand.norm * (w / 100) * scaleFactor);
          assignContrib(cand.key, contrib);
          breakdown.push({
            area: cand.area,
            rawInput: cand.rawInput,
            convertedValue: round2(cand.norm),
            weightLabel: `${w}% (${reqSet.has(cand.key) ? '필수·' : ''}상위 ${idx + 1}위)`,
            contribution: contrib,
            note: cand.note,
          });
        });
        for (const cand of droppedItems) {
          breakdown.push({
            area: cand.area,
            rawInput: cand.rawInput,
            convertedValue: round2(cand.norm),
            weightLabel: '미반영 (하위 영역 제외)',
            contribution: 0,
            note: cand.note,
          });
        }

        const poolNames = spec.topNPoolAreas
          .map((k) => areaInfo[k].area.replace(/\([^)]*\)/, ''))
          .join('·');
        const poolText = `${poolNames} 중 ${reqSet.size > 0 ? '필수 포함 ' : ''}상위 ${spec.topNCount}개(${spec.topNWeights.join('/')}%)`;
        appliedRulesSummary.push(
          fixedParts.length > 0 ? `${fixedParts.join(' + ')} 고정 + ${poolText}` : poolText
        );
      } else {
        const areaCandidates = [
          {
            key: 'korean' as const,
            area: '국어',
            rawInput: `${score.korean.subject} · 표점 ${score.korean.stdScore} / 백 ${score.korean.percentile}`,
            norm: korNorm,
            note: undefined as string | undefined,
          },
          {
            key: 'math' as const,
            area: '수학',
            rawInput: `${score.math.subject} · 표점 ${score.math.stdScore} / 백 ${score.math.percentile}`,
            norm: mathNorm,
            note: undefined as string | undefined,
          },
          {
            key: 'inquiry' as const,
            area: `탐구(${spec.inquiryCount}과목)`,
            rawInput: effectiveInq.items.map((i) => `${i.subject}(${i.percentile})`).join(', '),
            norm: inqNorm,
            note: effectiveInq.replacedNote,
          },
        ];

        if (spec.englishScoring.mode === 'ratio') {
          const engPts =
            spec.englishScoring.pointsByGrade[clamp(score.english.grade, 1, 9)] ?? 0;
          areaCandidates.push({
            key: 'english' as never,
            area: '영어',
            rawInput: `${score.english.grade}등급`,
            norm: engPts,
            note: undefined,
          });
        }

        const sorted = [...areaCandidates].sort((a, b) => b.norm - a.norm);
        const weights = spec.topNWeights;

        sorted.forEach((cand, index) => {
          const w = index < spec.topNCount! ? (weights[index] ?? 0) : 0;
          const contrib = round2(cand.norm * (w / 100) * scaleFactor);
          if (cand.area === '국어') koreanContrib = contrib;
          else if (cand.area === '수학') mathContrib = contrib;
          else if (cand.area.startsWith('탐구')) inquiryContrib = contrib;
          else if (cand.area === '영어') englishContrib = contrib;

          breakdown.push({
            area: cand.area,
            rawInput: cand.rawInput,
            convertedValue: round2(cand.norm),
            weightLabel: w > 0 ? `${w}% (상위 ${index + 1}위)` : '미반영 (하위 영역 제외)',
            contribution: contrib,
            note: cand.note,
          });
        });

        appliedRulesSummary.push(
          `우수 ${spec.topNCount}개 영역 자동 선택 (${spec.topNWeights.join('/')}% 순차 반영)`
        );
      }
    } else {
      koreanContrib = round2(korNorm * (spec.weights.korean / 100) * scaleFactor);
      mathContrib = round2(mathNorm * (spec.weights.math / 100) * scaleFactor);
      inquiryContrib = round2(inqNorm * (spec.weights.inquiry / 100) * scaleFactor);

      breakdown.push({
        area: '국어',
        rawInput: `${score.korean.subject} · 표점 ${score.korean.stdScore} / 백 ${score.korean.percentile}`,
        convertedValue: round2(korNorm),
        weightLabel: `${spec.weights.korean}%`,
        contribution: koreanContrib,
      });
      breakdown.push({
        area: '수학',
        rawInput: `${score.math.subject} · 표점 ${score.math.stdScore} / 백 ${score.math.percentile}`,
        convertedValue: round2(mathNorm),
        weightLabel: `${spec.weights.math}%`,
        contribution: mathContrib,
      });
      breakdown.push({
        area: `탐구(${spec.inquiryCount}과목)`,
        rawInput: effectiveInq.items.map((i) => `${i.subject}(${i.percentile})`).join(', '),
        convertedValue: round2(inqNorm),
        weightLabel: `${spec.weights.inquiry}%`,
        contribution: inquiryContrib,
        note: effectiveInq.replacedNote,
      });

      const weightText = spec.weights.english
        ? `국 ${spec.weights.korean}% · 수 ${spec.weights.math}% · 탐 ${spec.weights.inquiry}% · 영 ${spec.weights.english}%`
        : `국 ${spec.weights.korean}% · 수 ${spec.weights.math}% · 탐 ${spec.weights.inquiry}%`;
      appliedRulesSummary.push(`반영 비율: ${weightText} (${spec.scale}점 만점)`);
    }
  }

  // English scoring (if not already applied inside topN or avgGradeTable)
  const engAlreadyHandled =
    Boolean(spec.avgGradeTable && Object.keys(spec.avgGradeTable).length > 0) ||
    (spec.selectionMode === 'topN' &&
      (spec.topNPool === 'kme' ||
        Boolean(
          spec.topNPoolAreas &&
            (spec.topNPoolAreas.includes('english') || (spec.weights.english ?? 0) > 0)
        ) ||
        (!spec.topNPoolAreas && spec.englishScoring.mode === 'ratio')));
  if (!engAlreadyHandled) {
    const engRaw = getGradeTableDelta(spec.englishScoring, score.english.grade);
    if (spec.englishScoring.mode === 'ratio') {
      const engWeight = spec.weights.english ?? 0;
      const baseScore =
        spec.scoringBase === 'normalizedScale' &&
        spec.baseScore &&
        spec.baseScore > 0 &&
        spec.baseScore < spec.scale
          ? spec.baseScore
          : 0;
      const scaleFactor =
        spec.scoringBase === 'normalizedScale' ? (spec.scale - baseScore) / 100 : 1;
      englishContrib = round2(engRaw * (engWeight / 100) * scaleFactor);
      breakdown.push({
        area: '영어',
        rawInput: `${score.english.grade}등급`,
        convertedValue: engRaw,
        weightLabel: `${engWeight}% (등급환산 ${engRaw}점)`,
        contribution: englishContrib,
      });
      appliedRulesSummary.push(`영어 비율 반영 (${engWeight}%)`);
    } else {
      englishContrib = round2(engRaw);
      breakdown.push({
        area: '영어',
        rawInput: `${score.english.grade}등급`,
        convertedValue: engRaw,
        weightLabel: spec.englishScoring.mode === 'deduction' ? '등급 감점' : '등급 가산',
        contribution: englishContrib,
      });
      appliedRulesSummary.push(
        `영어 ${spec.englishScoring.mode === 'deduction' ? '감점' : '가산'} 적용 (${score.english.grade}등급: ${englishContrib >= 0 ? '+' : ''}${englishContrib}점)`
      );
    }
  }

  // Korean history scoring
  const histHandledInPool = Boolean(
    spec.selectionMode === 'topN' &&
      spec.topNPoolAreas &&
      (spec.topNPoolAreas.includes('history') || (spec.weights.history ?? 0) > 0)
  );
  if (!histHandledInPool) {
    historyContrib = round2(getGradeTableDelta(spec.historyScoring, score.history.grade));
    breakdown.push({
      area: '한국사',
      rawInput: `${score.history.grade}등급`,
      convertedValue: historyContrib,
      weightLabel: spec.historyScoring.mode === 'deduction' ? '등급 감점' : '등급 가산',
      contribution: historyContrib,
    });
  }

  // Bonuses
  let bonusContrib = 0;
  const bonusNotes: string[] = [];
  if (spec.bonuses) {
    const b = spec.bonuses;
    if (b.mathSubjects?.includes(score.math.subject)) {
      let mathBonus = 0;
      if (b.mathBonusRate) {
        mathBonus += mathContrib * b.mathBonusRate;
      }
      if (b.mathBonusFlat) {
        mathBonus += b.mathBonusFlat;
      }
      mathBonus = round2(mathBonus);
      if (mathBonus !== 0) {
        bonusContrib += mathBonus;
        const label = `${score.math.subject} 가산 (${b.mathBonusRate ? `${round2(b.mathBonusRate * 100)}%` : `${b.mathBonusFlat}점`})`;
        bonusNotes.push(label);
        advantageTags.push(`${score.math.subject} 가산`);
      }
    }

    if (b.inquiryCategory) {
      const matchingCount = effectiveInq.items.filter(
        (i) => i.category === b.inquiryCategory
      ).length;
      if (matchingCount > 0) {
        const matchRatio = matchingCount / effectiveInq.items.length;
        let inqBonus = 0;
        if (b.inquiryBonusRate) {
          inqBonus += inquiryContrib * b.inquiryBonusRate * matchRatio;
        }
        if (b.inquiryBonusFlat) {
          inqBonus += b.inquiryBonusFlat * matchRatio;
        }
        inqBonus = round2(inqBonus);
        if (inqBonus !== 0) {
          bonusContrib += inqBonus;
          const label = `${b.inquiryCategory} 가산 (${matchingCount}과목)`;
          bonusNotes.push(label);
          advantageTags.push(`${b.inquiryCategory} 가산`);
        }
      }
    }

    const sciIICount = effectiveInq.items.filter(
      (i) => i.category === '과탐' && isScienceII(i.subject)
    ).length;
    if (sciIICount > 0 && (b.scienceIIBonusRate || b.scienceIIBonusFlat || b.scienceIIDoubleFlat)) {
      let sci2Bonus = 0;
      if (b.scienceIIBonusRate) {
        sci2Bonus += inquiryContrib * b.scienceIIBonusRate * (sciIICount / effectiveInq.items.length);
      }
      if (sciIICount >= 2 && b.scienceIIDoubleFlat !== undefined) {
        sci2Bonus += b.scienceIIDoubleFlat;
      } else if (b.scienceIIBonusFlat) {
        sci2Bonus += b.scienceIIBonusFlat * sciIICount;
      }
      sci2Bonus = round2(sci2Bonus);
      if (sci2Bonus !== 0) {
        bonusContrib += sci2Bonus;
        bonusNotes.push(`과탐Ⅱ 가산 (${sciIICount}과목)`);
        advantageTags.push(`과탐Ⅱ 가산 ×${sciIICount}`);
      }
    }
  }

  bonusContrib = round2(bonusContrib);
  if (bonusContrib !== 0) {
    breakdown.push({
      area: '가산점',
      rawInput: bonusNotes.join(', '),
      convertedValue: bonusContrib,
      weightLabel: '선택과목 가산',
      contribution: bonusContrib,
    });
  }

  // Descriptive rules & advantage tags
  appliedRulesSummary.push(
    `반영 지표: 국어(${metricLabel(spec.koreanMetric)}) · 수학(${metricLabel(spec.mathMetric)}) · 탐구(${metricLabel(spec.inquiryMetric)}, ${spec.inquiryCount === 1 ? '우수 1과목' : '2과목'})`
  );
  if (effectiveInq.replacedNote) {
    appliedRulesSummary.push(effectiveInq.replacedNote);
    advantageTags.push('제2외국어 대체');
  }

  if (spec.weights.math >= 35 && score.math.percentile >= score.korean.percentile) {
    advantageTags.push('수학 고비중 유리');
  }
  if (spec.weights.korean >= 32 && score.korean.percentile > score.math.percentile) {
    advantageTags.push('국어 고비중 유리');
  }
  if (spec.weights.inquiry >= 28 && inqAvgPercentile >= 90) {
    advantageTags.push('탐구 반영 유리');
  }
  if (score.english.grade >= 3 && englishContrib <= -3) {
    advantageTags.push('영어 감점 주의');
  }

  const totalScore = round2(
    breakdown.reduce((sum, item) => sum + item.contribution, 0)
  );

  return {
    eligible,
    ineligibleReasons,
    totalScore,
    scale: spec.scale,
    breakdown,
    appliedRulesSummary,
    advantageTags,
  };
}

export function calculateUniversityScore(
  score: StudentScore,
  formula: FormulaProfile,
  override: DepartmentOverride | undefined,
  examStats: ExamStats,
  conversionTables: ConversionTable[]
): CalculationOutput {
  if (formula.kind === 'single') {
    const merged = applyDepartmentOverride(formula.spec, override);
    return evaluateSingleFormula(score, merged, examStats, conversionTables);
  }

  const evaluated = formula.variants.map((variant) => {
    const merged = applyDepartmentOverride(variant, override);
    return {
      variant: merged,
      output: evaluateSingleFormula(score, merged, examStats, conversionTables),
    };
  });

  const eligibleOnes = evaluated.filter((e) => e.output.eligible);
  const pool = eligibleOnes.length > 0 ? eligibleOnes : evaluated;
  const sorted = [...pool].sort((a, b) => b.output.totalScore - a.output.totalScore);
  const best = sorted[0];

  const runnerUp = sorted[1];
  const diff =
    runnerUp && best.output.eligible && runnerUp.output.eligible
      ? round2(best.output.totalScore - runnerUp.output.totalScore)
      : 0;

  const variantNote =
    diff > 0
      ? `복수 산출식 중 '${best.variant.label}' 자동 채택 (+${diff}점 유리)`
      : `복수 산출식 중 '${best.variant.label}' 자동 채택`;

  return {
    ...best.output,
    selectedVariantLabel: best.variant.label,
    appliedRulesSummary: [variantNote, ...best.output.appliedRulesSummary],
  };
}
