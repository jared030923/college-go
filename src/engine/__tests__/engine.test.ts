import { describe, expect, it } from 'vitest';
import { DEFAULT_CONVERSION_TABLES } from '../../data/conversionTables.ts';
import { CSAT_2027_CURVES } from '../../data/scoreDistribution.ts';
import { DEFAULT_EXAM_STATS, SCORE_PRESETS } from '../../data/examStats.ts';
import { DEFAULT_FORMULAS } from '../../data/formulas.ts';
import { DEFAULT_DATASET } from '../../data/index.ts';
import {
  calculateUniversityScore,
  lookupConversionTable,
} from '../calculator.ts';
import {
  generateCutlineTemplateCsv,
  importCutlineCsv,
  importPublicCatalogCsv,
  parseCsv,
} from '../csvAdapter.ts';
import { diagnosePortfolio } from '../portfolio.ts';
import { predictAll, predictDepartment } from '../predictor.ts';
import { pickBalancedCombo, recommendByGroup } from '../recommender.ts';
import {
  lookupScoreFromStd,
  lookupStdFromPercentile,
} from '../scoreLookup.ts';
import {
  SHARE_DATASET_VERSION,
  SHARE_HASH_PREFIX,
  decodeShareHash,
  encodeSharePayload,
} from '../shareUrl.ts';
import type {
  DepartmentEntry,
  PortfolioSlots,
  StudentScore,
  UniversityRecord,
} from '../types.ts';
import { validateDataset } from '../validator.ts';

const topNat = SCORE_PRESETS[0].score;
const upperHum = SCORE_PRESETS[1].score;
const midBal = SCORE_PRESETS[2].score;

describe('2027 CSAT lookupScoreFromStd & lookupStdFromPercentile', () => {
  it('maps 2027 official Korean and Math maxStd and grade cuts accurately', () => {
    expect(lookupScoreFromStd('국어', 139)).toMatchObject({
      stdScore: 139,
      percentile: 100,
      grade: 1,
    });
    expect(lookupScoreFromStd('국어', 130)).toMatchObject({
      stdScore: 130,
      percentile: 96,
      grade: 1,
    });
    expect(lookupScoreFromStd('국어', 125)).toMatchObject({
      percentile: 89,
      grade: 2,
    });
    expect(lookupScoreFromStd('수학', 139)).toMatchObject({
      percentile: 100,
      grade: 1,
    });
    expect(lookupScoreFromStd('수학', 127)).toMatchObject({
      percentile: 95,
      grade: 1,
    });
  });

  it('maps 2027 inquiry subjects using exact KICE 1-point distribution tables', () => {
    expect(lookupScoreFromStd('생활과 윤리', 65)).toMatchObject({
      stdScore: 65,
      percentile: 98,
      grade: 1,
    });
    expect(lookupScoreFromStd('생활과 윤리', 63)).toMatchObject({
      percentile: 93,
      grade: 1,
    });
    expect(lookupScoreFromStd('정치와 법', 77)).toMatchObject({
      stdScore: 77,
      percentile: 100,
      grade: 1,
    });
    expect(lookupScoreFromStd('정치와 법', 68)).toMatchObject({
      percentile: 96,
      grade: 1,
    });
    expect(lookupScoreFromStd('화학Ⅱ', 75)).toMatchObject({
      percentile: 100,
      grade: 1,
    });
    expect(lookupScoreFromStd('화학Ⅱ', 69)).toMatchObject({
      percentile: 96,
      grade: 1,
    });

    // User-reported regression against official 2027 KICE [별첨2]·[별첨4]:
    // 국어 106 (5등급, 57%), 수학 123 (2등급, 89%), 생윤 55 (4등급, 60%), 지구과학Ⅰ 57 (4등급, 69%)
    expect(lookupScoreFromStd('국어', 106)).toMatchObject({ grade: 5, percentile: 57 });
    expect(lookupScoreFromStd('수학', 123)).toMatchObject({ grade: 2, percentile: 89 });
    expect(lookupScoreFromStd('생활과 윤리', 55)).toMatchObject({ grade: 4, percentile: 60 });
    expect(lookupScoreFromStd('지구과학Ⅰ', 57)).toMatchObject({ grade: 4, percentile: 69 });

    // All 19 subjects have monotone 1-point percentiles ending at maxPercentile
    const curves = Object.values(CSAT_2027_CURVES);
    expect(curves.length).toBe(19);
    for (const c of curves) {
      expect(c.exactPercentiles).toBeDefined();
      const vals = c.exactPercentiles!.values;
      expect(vals[vals.length - 1]).toBe(c.maxPercentile);
      for (let i = 1; i < vals.length; i++) {
        expect(vals[i]).toBeGreaterThanOrEqual(vals[i - 1]);
      }
    }
  });

  it('inverse-maps percentile to monotonic stdScore', () => {
    const p80 = lookupStdFromPercentile('국어', 80);
    const p95 = lookupStdFromPercentile('국어', 95);
    const p99 = lookupStdFromPercentile('국어', 99);
    expect(p80.stdScore).toBeLessThan(p95.stdScore);
    expect(p95.stdScore).toBeLessThanOrEqual(p99.stdScore);
  });
});

describe('lookupConversionTable', () => {
  it('returns exact anchor points, split social/science tables, and linearly interpolates intermediate percentiles', () => {
    const table = DEFAULT_CONVERSION_TABLES[0];
    expect(lookupConversionTable(table, 95)).toBe(67.1);
    expect(lookupConversionTable(table, 97)).toBe(68.0);
    expect(lookupConversionTable(table, 96)).toBe(67.55);
    expect(lookupConversionTable(table, 95.5)).toBeCloseTo(67.32, 2);

    const splitTable = {
      id: 'split-test',
      label: 'Split Test',
      points: { 0: 30, 100: 70 },
      socialPoints: { 0: 30, 100: 68 },
      sciencePoints: { 0: 31, 100: 72 },
    };
    expect(lookupConversionTable(splitTable, 100, '사탐')).toBe(68);
    expect(lookupConversionTable(splitTable, 100, '과탐')).toBe(72);
    expect(lookupConversionTable(splitTable, 50, '과탐')).toBe(51.5);
  });
});

describe('calculateUniversityScore — 8 rule types', () => {
  it('computes SNU rawWeighted with science II bonus and checks eligibility', () => {
    const snuNat = DEFAULT_FORMULAS.find((f) => f.id === 'snu-nat')!;
    const out = calculateUniversityScore(
      topNat,
      snuNat,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(out.eligible).toBe(true);
    // 2027 topNat: 133*1 + 134*1.2 (160.8) + (67+65)*0.8 (105.6) + 3.0 (생II) = 402.4
    expect(out.totalScore).toBe(402.4);
    expect(out.advantageTags).toContain('과탐Ⅱ 가산 ×1');

    const ineligibleOut = calculateUniversityScore(
      upperHum,
      snuNat,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(ineligibleOut.eligible).toBe(false);
    expect(ineligibleOut.ineligibleReasons.length).toBeGreaterThanOrEqual(2);
  });

  it('auto-selects the higher variant in bestOf formula (SKKU 2027 가군 인문)', () => {
    const skkuHum = DEFAULT_FORMULAS.find((f) => f.id === 'skku-ga-hum')!;
    const mathHeavyScore: StudentScore = {
      ...upperHum,
      korean: { subject: '화법과 작문', stdScore: 118, percentile: 77, grade: 3 },
      math: { subject: '확률과 통계', stdScore: 137, percentile: 99, grade: 1 },
    };
    const out = calculateUniversityScore(
      mathHeavyScore,
      skkuHum,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(out.selectedVariantLabel).toContain('수학 우수형');
    expect(out.appliedRulesSummary[0]).toContain('수학 우수형');
  });

  it('selects top N areas in topN formula (Hallym 일반 top 3)', () => {
    const hallymTop3 = DEFAULT_FORMULAS.find((f) => f.id === 'hallym-top3')!;
    const weakKorScore: StudentScore = {
      ...midBal,
      korean: { subject: '화법과 작문', stdScore: 95, percentile: 40, grade: 5 },
      english: { grade: 1 },
    };
    const out = calculateUniversityScore(
      weakKorScore,
      hallymTop3,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    const korItem = out.breakdown.find((b) => b.area === '국어');
    expect(korItem?.contribution).toBe(0);
    expect(korItem?.weightLabel).toContain('미반영');
  });

  it('verifies 2027 top-15 rules: SNU II+II(+5), Yonsei 통합형, SKKU 군별/미적3%, KHU 영어감점·과탐+8, Konkuk A/B, Sogang 다군', () => {
    // 1. SNU II+II = +5점 (vs I+II = +3점)
    const snuNat = DEFAULT_FORMULAS.find((f) => f.id === 'snu-nat')!;
    const doubleSci2: StudentScore = {
      ...topNat,
      inquiry1: { category: '과탐', subject: '물리학Ⅱ', stdScore: 66, percentile: 98, grade: 1 },
      inquiry2: { category: '과탐', subject: '생명과학Ⅱ', stdScore: 65, percentile: 96, grade: 1 },
    };
    const snuOut = calculateUniversityScore(
      doubleSci2,
      snuNat,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    const bonusRow = snuOut.breakdown.find((b) => b.area === '가산점');
    expect(bonusRow?.contribution).toBe(5);

    // 2. Yonsei 2027 상경 통합형: no 사탐 가산 (whereas 인문형 has 사탐 3% 가산)
    const yonseiInt = DEFAULT_FORMULAS.find((f) => f.id === 'yonsei-integrated')!;
    const yonseiHum = DEFAULT_FORMULAS.find((f) => f.id === 'yonsei-hum')!;
    const yIntOut = calculateUniversityScore(upperHum, yonseiInt, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    const yHumOut = calculateUniversityScore(upperHum, yonseiHum, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(yIntOut.advantageTags).not.toContain('사탐 가산');
    expect(yHumOut.advantageTags).toContain('사탐 가산');

    // 3. SKKU 2027: 나군은 백분위, 다군은 탐구 1과목, 미적분 3% 가산, 사범대 제외
    const skkuDaHum = DEFAULT_FORMULAS.find((f) => f.id === 'skku-da-hum')!;
    const calcInHum: StudentScore = {
      ...upperHum,
      math: { subject: '미적분', stdScore: 130, percentile: 97, grade: 1 },
    };
    const skkuDaOut = calculateUniversityScore(calcInHum, skkuDaHum, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(skkuDaOut.advantageTags).toContain('미적분 가산');
    expect(skkuDaOut.breakdown.some((b) => b.area === '탐구(1과목)')).toBe(true);
    expect(DEFAULT_DATASET.departments.some((d) => d.universityId === 'skku' && d.college === '사범대학')).toBe(false);

    // 4. Kyung Hee 2027: 영어 2등급 감점 0점, 3등급 -2점, 과탐 2과목 +8점
    const khuNat = DEFAULT_FORMULAS.find((f) => f.id === 'khu-nat')!;
    const khuEng2 = calculateUniversityScore(
      { ...topNat, english: { grade: 2 } },
      khuNat,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    const khuEng3 = calculateUniversityScore(
      { ...topNat, english: { grade: 3 } },
      khuNat,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(khuEng2.breakdown.find((b) => b.area === '영어')?.contribution).toBe(0);
    expect(khuEng3.breakdown.find((b) => b.area === '영어')?.contribution).toBe(-2);
    expect(khuEng2.breakdown.find((b) => b.area === '가산점')?.contribution).toBe(8);

    // 5. Konkuk 2027: A/B형, 과탐 가산 폐지, KU자유전공 bestOf
    const konkukFree = DEFAULT_FORMULAS.find((f) => f.id === 'konkuk-ab-free')!;
    const kuOut = calculateUniversityScore(topNat, konkukFree, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(kuOut.advantageTags).not.toContain('과탐 가산');

    // 6. Sogang 다군 자유전공 3종 & 15개교 ruleStatus === '2027확정'
    const sogangDa = DEFAULT_DATASET.departments.filter((d) => d.universityId === 'sogang' && d.group === '다');
    expect(sogangDa.length).toBe(3);
    const verifiedCount = DEFAULT_DATASET.departments.filter((d) => d.ruleStatus === '2027확정').length;
    expect(verifiedCount).toBeGreaterThanOrEqual(200);
  });

  it('handles inquiryCount=1 (Gachon), 2027 HUFS second-lang disallowance, and override toggle', () => {
    const gachon1 = DEFAULT_FORMULAS.find((f) => f.id === 'gachon-gen1-nat')!;
    const out1 = calculateUniversityScore(
      midBal,
      gachon1,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    const inqRow = out1.breakdown.find((b) => b.area.startsWith('탐구'));
    expect(inqRow?.area).toBe('탐구(1과목)');

    const hufs = DEFAULT_FORMULAS.find((f) => f.id === 'hufs-soc')!;
    const outWith2ndLang = calculateUniversityScore(
      upperHum,
      hufs,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    const outWithout2ndLang = calculateUniversityScore(
      { ...upperHum, secondLang: { enabled: false, subject: '아랍어Ⅰ', grade: 1 } },
      hufs,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(outWith2ndLang.totalScore).toBe(outWithout2ndLang.totalScore);
    expect(outWith2ndLang.advantageTags).not.toContain('제2외국어 대체');

    const outOverride2ndLang = calculateUniversityScore(
      upperHum,
      hufs,
      { allowSecondLangReplace: true },
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(outOverride2ndLang.totalScore).toBeGreaterThan(outWithout2ndLang.totalScore);
    expect(outOverride2ndLang.advantageTags).toContain('제2외국어 대체');
  });

  it('verifies Stage 1 2027 master-CSV corrections & expanded 수도권 sync', () => {
    // SKKU 가군 의예과: 30/30/20/20 분리 확인
    const skkuMed = DEFAULT_FORMULAS.find((f) => f.id === 'skku-ga-med')!;
    const skkuMedOut = calculateUniversityScore(topNat, skkuMed, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(skkuMedOut.appliedRulesSummary.some((s) => s.includes('국 30% · 수 30%'))).toBe(true);

    // 홍익대: 만점 200점 체계 + 탐구 표준점수
    const hongikNat = DEFAULT_FORMULAS.find((f) => f.id === 'hongik-nat')!;
    const hongikOut = calculateUniversityScore(topNat, hongikNat, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(hongikOut.totalScore).toBeGreaterThan(150);
    expect(hongikOut.totalScore).toBeLessThanOrEqual(220);

    // 숙명여대: 인문 사탐 3% 가산 vs 나군 자유전공 가산 없음
    const smHum = DEFAULT_FORMULAS.find((f) => f.id === 'sookmyung-hum')!;
    const smFree = DEFAULT_FORMULAS.find((f) => f.id === 'sookmyung-free')!;
    expect(calculateUniversityScore(upperHum, smHum, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).advantageTags).toContain('사탐 가산');
    expect(calculateUniversityScore(upperHum, smFree, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).advantageTags).not.toContain('사탐 가산');

    // 국민대 미래융합전공(C): 수학 미반영 (0%)
    const kmFusionC = DEFAULT_FORMULAS.find((f) => f.id === 'kookmin-fusion-c')!;
    const kmOut = calculateUniversityScore(upperHum, kmFusionC, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(kmOut.breakdown.find((b) => b.area === '수학')?.contribution).toBe(0);

    // 숭실대 인문: 영어 1·2등급 만점 동일 + 사탐 6% 가산
    const ssuHum = DEFAULT_FORMULAS.find((f) => f.id === 'ssu-hum')!;
    const ssuG1 = calculateUniversityScore({ ...upperHum, english: { grade: 1 } }, ssuHum, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    const ssuG2 = calculateUniversityScore({ ...upperHum, english: { grade: 2 } }, ssuHum, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(ssuG1.totalScore).toBe(ssuG2.totalScore);
    expect(ssuG1.advantageTags).toContain('사탐 가산');

    // 세종대 다군 자유전공: 35/35/10/20
    const sejongFree = DEFAULT_FORMULAS.find((f) => f.id === 'sejong-free')!;
    const sjOut = calculateUniversityScore(upperHum, sejongFree, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(sjOut.appliedRulesSummary.some((s) => s.includes('국 35% · 수 35% · 탐 10% · 영 20%'))).toBe(true);

    // 인하대 융합 A/B형 bestOf
    const inhaFusionNat = DEFAULT_FORMULAS.find((f) => f.id === 'inha-fusion-nat')!;
    const inhaOut = calculateUniversityScore(topNat, inhaFusionNat, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(inhaOut.selectedVariantLabel).toMatch(/^[AB]형/);

    // 상명대 자연: 4영역 우수순 + 미적분·과탐 가산
    const smuNat = DEFAULT_FORMULAS.find((f) => f.id === 'smu-nat')!;
    const smuOut = calculateUniversityScore(topNat, smuNat, undefined, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES);
    expect(smuOut.advantageTags).toContain('미적분 가산');
    expect(smuOut.advantageTags).toContain('과탐 가산');

    // 2027확정 전국 대학 150개교+ 확인 + 제주국제대(u-050)도 2027 어디가 공식 요강 반영 완료 확인
    const verifiedDepts = DEFAULT_DATASET.departments.filter((d) => d.ruleStatus === '2027확정');
    const verifiedUnivCount = new Set(verifiedDepts.map((d) => d.universityId)).size;
    expect(verifiedUnivCount).toBeGreaterThanOrEqual(150);
    expect(verifiedDepts.length).toBeGreaterThanOrEqual(5000);
    expect(
      DEFAULT_DATASET.departments.find((d) => d.universityId === 'sungshin')?.ruleStatus
    ).toBe('2027확정');
    expect(
      DEFAULT_DATASET.departments.find((d) => d.universityId === 'hansung')?.ruleStatus
    ).toBe('2027확정');
    expect(
      DEFAULT_DATASET.departments.find((d) => d.universityId === 'u-050')?.ruleStatus
    ).toBe('2027확정');
  });
});

describe('predictDepartment — precise, percentile-approx, no-cutline, and multi-admissionType', () => {
  const univ: UniversityRecord = { id: 'test-u', name: '테스트대', region: '서울' };
  const formula = DEFAULT_FORMULAS.find((f) => f.id === 'yonsei-hum')!;

  it('classifies 5 verdicts accurately in precise mode', () => {
    const calc = calculateUniversityScore(
      upperHum,
      formula,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    const my = calc.totalScore;

    const makeDept = (cut70Score: number): DepartmentEntry => ({
      id: `d-${cut70Score}`,
      universityId: 'test-u',
      college: '문과대',
      name: '테스트과',
      group: '가',
      track: '인문',
      admissionType: '일반전형',
      formulaId: formula.id,
      prevYear: {
        year: 2026,
        quota: 40,
        additionalPassRank: 20,
        cut70Score,
      },
      dataSource: '참고샘플',
    });

    expect(
      predictDepartment(upperHum, makeDept(my - 10), univ, formula, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).verdict
    ).toBe('최초합');
    expect(
      predictDepartment(upperHum, makeDept(my - 1), univ, formula, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).verdict
    ).toBe('추합 안정');
    expect(
      predictDepartment(upperHum, makeDept(my + 1.5), univ, formula, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).verdict
    ).toBe('추합 적정');
    expect(
      predictDepartment(upperHum, makeDept(my + 6), univ, formula, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).verdict
    ).toBe('추합 소신');
    expect(
      predictDepartment(upperHum, makeDept(my + 20), univ, formula, DEFAULT_EXAM_STATS, DEFAULT_CONVERSION_TABLES).verdict
    ).toBe('불합격');
  });

  it('uses distinct admissionTypes and formulas for same department (Gachon)', () => {
    const gachonCsEntries = DEFAULT_DATASET.departments.filter(
      (d) => d.universityId === 'gachon' && d.name === '컴퓨터공학과'
    );
    expect(gachonCsEntries.length).toBe(2);
    expect(gachonCsEntries[0].admissionType).not.toBe(gachonCsEntries[1].admissionType);
    expect(gachonCsEntries[0].formulaId).not.toBe(gachonCsEntries[1].formulaId);
  });

  it('returns 입결미등록 when no cutlines exist', () => {
    const emptyDept: DepartmentEntry = {
      id: 'empty',
      universityId: 'test-u',
      college: '공대',
      name: '신설학과',
      group: '다',
      track: '자연',
      admissionType: '일반전형',
      prevYear: { year: 2026, quota: 20 },
      dataSource: '사용자입력',
    };
    const res = predictDepartment(
      topNat,
      emptyDept,
      univ,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(res.mode).toBe('no-cutline');
    expect(res.verdict).toBe('입결미등록');
  });
});

describe('diagnosePortfolio', () => {
  it('diagnoses balanced vs high-risk 3-card combinations', () => {
    const results = predictAll(upperHum, DEFAULT_DATASET);
    const map = new Map(results.map((r) => [r.department.id, r]));

    const stableDept = results.find(
      (r) =>
        r.department.group === '가' &&
        (r.verdict === '최초합' || r.verdict === '추합 안정')
    );
    const modDept = results.find(
      (r) => r.department.group === '나' && r.verdict === '추합 적정'
    );
    const reachDept = results.find(
      (r) =>
        r.department.group === '다' &&
        (r.verdict === '추합 소신' ||
          r.verdict === '추합 안정' ||
          r.verdict === '최초합')
    );

    if (stableDept && modDept && reachDept) {
      const slots: PortfolioSlots = {
        가: stableDept.department.id,
        나: modDept.department.id,
        다: reachDept.department.id,
      };
      const diag = diagnosePortfolio(slots, map);
      expect(diag.selectedCount).toBe(3);
      expect(['안정형', '균형형']).toContain(diag.riskLevel);
    }

    const riskyIds = results.filter((r) => r.verdict === '불합격');
    const gaRisk = riskyIds.find((r) => r.department.group === '가');
    const naRisk = riskyIds.find((r) => r.department.group === '나');
    const daRisk = riskyIds.find((r) => r.department.group === '다');
    if (gaRisk && naRisk && daRisk) {
      const diagRisk = diagnosePortfolio(
        {
          가: gaRisk.department.id,
          나: naRisk.department.id,
          다: daRisk.department.id,
        },
        map
      );
      expect(diagRisk.riskLevel).toBe('고위험');
    }
  });
});

describe('csvAdapter and nationwide dataset validation', () => {
  it('parses RFC-4180 quoted CSV and round-trips cutline template', () => {
    const parsed = parseCsv('a,"b,c","d""e"\n1,2,3');
    expect(parsed).toEqual([
      ['a', 'b,c', 'd"e'],
      ['1', '2', '3'],
    ]);

    const template = generateCutlineTemplateCsv();
    const res = importCutlineCsv(template, DEFAULT_DATASET);
    expect(res.addedCount).toBe(2);
    expect(validateDataset(res.bundle).valid).toBe(true);
  });

  it('excludes 실기/예체능 and keeps pure CSAT departments when importing 공공데이터포털 CSV', () => {
    const samplePublicCsv = [
      '학교명,대학구분명,시도명,단과대학명,학과명,학과상태명,입학정원수,표준분류대계열명',
      '서울대학교,대학,서울특별시,공과대학,컴퓨터공학부,기존,27,공학계열',
      '충남대학교,대학,대전광역시,경상대학,회계학과,기존,60,사회계열',
      '충남대학교,대학,대전광역시,예술대학,음악학과,기존,30,예체능계열',
      '충남대학교,대학,대전광역시,예술대학,실기디자인전공,기존,30,공학계열',
      '한국전문대학교,전문대학,경기도,공과,기계과,기존,40,공학계열',
    ].join('\n');

    const res = importPublicCatalogCsv(samplePublicCsv, DEFAULT_DATASET);
    expect(res.addedCount).toBe(1);
    expect(
      res.bundle.departments.some(
        (d) => d.universityId === 'cnu' && d.name === '회계학과'
      )
    ).toBe(true);
    expect(
      res.bundle.departments.some(
        (d) => d.name === '음악학과' || d.name === '실기디자인전공'
      )
    ).toBe(false);
    expect(validateDataset(res.bundle).valid).toBe(true);
  });

  it('validates 150+ nationwide universities, 5000+ pure CSAT departments, 군외, isCarryoverOnly, and verdict diversity', () => {
    const report = validateDataset(DEFAULT_DATASET);
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.stats.universities).toBeGreaterThanOrEqual(150);
    expect(report.stats.departments).toBeGreaterThanOrEqual(5000);

    const outGroupDepts = DEFAULT_DATASET.departments.filter((d) => d.group === '군외');
    expect(outGroupDepts.length).toBeGreaterThanOrEqual(3);

    const carryoverDepts = DEFAULT_DATASET.departments.filter((d) => d.isCarryoverOnly);
    expect(carryoverDepts.length).toBeGreaterThan(100);
    // Only 제주국제대(미확인 요약행) may emit a quota=0 warning
    expect(report.warnings.length).toBeLessThanOrEqual(1);

    const topResults = predictAll(topNat, DEFAULT_DATASET);
    expect(topResults.every((r) => r.myScore !== null && Number.isFinite(r.myScore))).toBe(true);
    const topVerdicts = new Set(topResults.map((r) => r.verdict));
    expect(topVerdicts.has('최초합')).toBe(true);
    expect(topVerdicts.has('불합격')).toBe(true);

    const midResults = predictAll(midBal, DEFAULT_DATASET);
    expect(midResults.every((r) => r.myScore !== null && Number.isFinite(r.myScore))).toBe(true);
    const midVerdicts = new Set(midResults.map((r) => r.verdict));
    expect(midVerdicts.has('최초합')).toBe(true);
    expect(midVerdicts.has('추합 적정')).toBe(true);
    expect(midVerdicts.has('불합격')).toBe(true);
  });

  it('parses slash-list, space-grade English tables, flexible weights, and topN rules in masterDataset', () => {
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));
    // 1. Slash-separated English table & flexible 3-area weights: 연세대(R0003), 고려대(R0006, 2등급 감점), 단국대(R0086), 덕성여대(R0263)
    for (const rid of ['R0003', 'R0086', 'R0263']) {
      const f = formulaMap.get(rid)!;
      expect(f).toBeDefined();
      const res = calculateUniversityScore(
        { ...midBal, english: { grade: 2 } },
        f,
        undefined,
        DEFAULT_EXAM_STATS,
        DEFAULT_CONVERSION_TABLES
      );
      const engContrib = res.breakdown.find((b) => b.area === '영어')?.contribution ?? 0;
      expect(engContrib).toBeGreaterThan(0);
    }

    const ku = formulaMap.get('R0006')!;
    const kuOut = calculateUniversityScore(
      { ...midBal, english: { grade: 2 } },
      ku,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_CONVERSION_TABLES
    );
    expect(kuOut.breakdown.find((b) => b.area === '영어')?.contribution).toBe(-3);
    expect(kuOut.totalScore).toBeGreaterThan(600);

    // 2. Space-separated "1등급 100 / 2등급 97" English table: 한성대(R0530), 한국공학대(R0550)
    for (const rid of ['R0530', 'R0550']) {
      const f = formulaMap.get(rid)!;
      const res = calculateUniversityScore(
        { ...midBal, english: { grade: 2 } },
        f,
        undefined,
        DEFAULT_EXAM_STATS,
        DEFAULT_CONVERSION_TABLES
      );
      expect(res.breakdown.find((b) => b.area === '영어')?.contribution ?? 0).toBeGreaterThan(0);
    }

    // 3. topN/bestOf rules previously missed when calc_mode='percentile': 신한대(R0543) bestOf(국/수1 50+잔여1 50), 한세대(R0553) bestOf(국/수1 40+영30+탐30)
    const r0543 = formulaMap.get('R0543')!;
    expect(r0543.kind).toBe('bestOf');
    const r0553 = formulaMap.get('R0553')!;
    expect(r0553.kind).toBe('bestOf');
    for (const f of [r0543, r0553]) {
      const res = calculateUniversityScore(
        { ...midBal, english: { grade: 2 } },
        f,
        undefined,
        DEFAULT_EXAM_STATS,
        DEFAULT_CONVERSION_TABLES
      );
      expect(res.totalScore).toBeGreaterThan(700);
    }

    // 4. bestOf/rawWeighted/topN-history regression checks: 서강대(R0023), KAIST(R0583), 건국대자전(R0500), 원광대(R0645), 목원대(R0860), 평택대(R0529), 화성의과학대(R0953)
    const sogang = calculateUniversityScore(topNat, formulaMap.get('R0023')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(sogang.totalScore).toBeGreaterThan(450);
    expect(sogang.totalScore).toBeLessThan(600);

    const kaist = calculateUniversityScore(topNat, formulaMap.get('R0583')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(kaist.totalScore).toBeGreaterThan(450);
    expect(kaist.totalScore).toBeLessThan(600);

    const konkukFreeM = calculateUniversityScore(topNat, formulaMap.get('R0500')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(konkukFreeM.totalScore).toBeGreaterThan(640);
    expect(konkukFreeM.totalScore).toBeLessThanOrEqual(800);

    // 5. All 42 conversion tables must have 101 points (0..100), and stdDenominator=200 + Sejong AI Robot regression
    for (const ct of DEFAULT_DATASET.conversionTables) {
      expect(Object.keys(ct.points).length).toBe(101);
    }

    const repKor = lookupScoreFromStd('국어', 106);
    const repMath = lookupScoreFromStd('수학', 123);
    const repInq1 = lookupScoreFromStd('생활과 윤리', 55);
    const repInq2 = lookupScoreFromStd('지구과학Ⅰ', 57);
    const repScore: StudentScore = {
      korean: { subject: '화법과 작문', stdScore: repKor.stdScore, percentile: repKor.percentile, grade: repKor.grade },
      math: { subject: '미적분', stdScore: repMath.stdScore, percentile: repMath.percentile, grade: repMath.grade },
      english: { grade: 2 },
      history: { grade: 3 },
      inquiry1: { category: '사탐', subject: '생활과 윤리', stdScore: repInq1.stdScore, percentile: repInq1.percentile, grade: repInq1.grade },
      inquiry2: { category: '과탐', subject: '지구과학Ⅰ', stdScore: repInq2.stdScore, percentile: repInq2.percentile, grade: repInq2.grade },
    };
    const sejongAiRobot = DEFAULT_DATASET.departments.find((d) => d.id === 'D0840')!;
    const sejongUniv = DEFAULT_DATASET.universities.find((u) => u.id === sejongAiRobot.universityId)!;
    const sejongPred = predictDepartment(
      repScore,
      sejongAiRobot,
      sejongUniv,
      formulaMap.get(sejongAiRobot.formulaId!)!,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(sejongPred.verdict).toBe('불합격');
    expect(sejongPred.myScore).toBeGreaterThan(640);
    expect(sejongPred.myScore).toBeLessThan(690);

    for (const rid of ['R0006', 'R0028', 'R0031', 'R0045', 'R0052']) {
      const out = calculateUniversityScore(topNat, formulaMap.get(rid)!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
      expect(out.totalScore).toBeGreaterThan(630);
      expect(out.totalScore).toBeLessThan(760);
    }
    const khuNatOut = calculateUniversityScore(topNat, formulaMap.get('R0018')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(khuNatOut.totalScore).toBeGreaterThan(360);
    expect(khuNatOut.totalScore).toBeLessThan(460);

    const hanyangNatOut = calculateUniversityScore(topNat, formulaMap.get('R0013')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(hanyangNatOut.scale).toBe(900);
    expect(hanyangNatOut.totalScore).toBeGreaterThan(780);
    expect(hanyangNatOut.totalScore).toBeLessThanOrEqual(900);

    const wku = calculateUniversityScore(topNat, formulaMap.get('R0645')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(wku.totalScore).toBeGreaterThan(290);
    expect(wku.totalScore).toBeLessThanOrEqual(350);

    for (const rid of ['R0860', 'R0529']) {
      const out = calculateUniversityScore(topNat, formulaMap.get(rid)!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
      expect(out.totalScore).toBeLessThanOrEqual(1000);
    }

    const hwaseong = calculateUniversityScore(topNat, formulaMap.get('R0953')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(hwaseong.totalScore).toBeGreaterThan(500);
    expect(hwaseong.totalScore).toBeLessThanOrEqual(730);

    // 6. Restored precise cutlines (200-scale univs), R0601 Dankook Med maxStd, isGroupMoved, and DEU 2027 convTable
    const preciseDepts = DEFAULT_DATASET.departments.filter((d) => d.prevYear.cut70Score !== undefined && d.formulaId);
    expect(preciseDepts.length).toBeGreaterThanOrEqual(2650);

    const dankookMed = DEFAULT_DATASET.departments.find((d) => d.id === 'D1976')!;
    const dankookUniv = DEFAULT_DATASET.universities.find((u) => u.id === dankookMed.universityId)!;
    const dankookPred = predictDepartment(topNat, dankookMed, dankookUniv, formulaMap.get(dankookMed.formulaId!)!, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(dankookPred.mode).toBe('precise');
    expect(dankookPred.myScore).toBeGreaterThan(900);

    const cauMoved = DEFAULT_DATASET.departments.find((d) => d.id === 'D0336')!;
    expect(cauMoved.isGroupMoved).toBe(true);

    const deuConv = DEFAULT_DATASET.conversionTables.find((c) => c.id === 'conv-u036');
    expect(deuConv?.label).toContain('2027 변표');

    // 7. Phase 1 special formulas (baseScore, topNPool='kme', SNU rawWeighted, CAU std200) & 2026->2027 score-shift
    expect(preciseDepts.length).toBeGreaterThanOrEqual(2950);
    const totalPredictable = DEFAULT_DATASET.departments.filter(
      (d) => d.prevYear.cut70Score !== undefined || d.prevYear.cut70PercentileAvg !== undefined
    ).length;
    expect(totalPredictable).toBeGreaterThanOrEqual(3650);

    // SNU (D0001, R0001): rawWeighted precise prediction + negative 2026->2027 score-shift
    const snuDept = DEFAULT_DATASET.departments.find((d) => d.id === 'D0001')!;
    const snuUnivRec = DEFAULT_DATASET.universities.find((u) => u.id === snuDept.universityId)!;
    const snuPred = predictDepartment(
      topNat,
      snuDept,
      snuUnivRec,
      formulaMap.get(snuDept.formulaId!)!,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(snuPred.mode).toBe('precise');
    expect(snuPred.myScore).toBe(402.4);
    expect(snuPred.cutShift2026To2027).toBeLessThan(-5);
    expect(snuPred.adjustedCut70Score).toBeLessThan(snuPred.cut70Score!);

    // Chung-Ang (R0015 / R0017): std200 + 900 scale stays realistic (<850 for 98%ile preset)
    const cauHum = calculateUniversityScore(upperHum, formulaMap.get('R0015')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(cauHum.scale).toBe(900);
    expect(cauHum.totalScore).toBeGreaterThan(640);
    expect(cauHum.totalScore).toBeLessThan(820);

    // Base-score + topNPool='kme' (순천향 R0594): inquiry cannot steal top-2 40% slots even if math is weak
    const schWeakMath: StudentScore = {
      ...midBal,
      korean: { subject: '화법과 작문', stdScore: 120, percentile: 80, grade: 3 },
      math: { subject: '미적분', stdScore: 95, percentile: 40, grade: 5 },
      english: { grade: 2 }, // 92/96 normalized ~ 95.83
      inquiry1: { category: '과탐', subject: '지구과학Ⅰ', stdScore: 67, percentile: 98, grade: 1 },
    };
    const schOut = calculateUniversityScore(schWeakMath, formulaMap.get('R0594')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(schOut.totalScore).toBeGreaterThan(950);
    expect(schOut.totalScore).toBeLessThanOrEqual(1010);
    expect(schOut.breakdown.find((b) => b.area === '기본점수')?.contribution).toBe(800);
    expect(schOut.breakdown.find((b) => b.area.startsWith('탐구'))?.weightLabel).toContain('고정');

    // Percentile univs (창원 R0718): no score-shift applied
    const cwnDept = DEFAULT_DATASET.departments.find((d) => d.id === 'D3576')!;
    const cwnPred = predictDepartment(
      midBal,
      cwnDept,
      DEFAULT_DATASET.universities.find((u) => u.id === cwnDept.universityId)!,
      formulaMap.get(cwnDept.formulaId!)!,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(cwnPred.mode).toBe('precise');
    expect(cwnPred.cutShift2026To2027).toBeNull();
  });

  it('supports KD R0557 avgGradeTable, Hongik 200-scale rawWeighted, Batch 1-G, and all 168 4-year universities', () => {
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));
    const univMap = new Map(DEFAULT_DATASET.universities.map((u) => [u.id, u]));
    const report = validateDataset(DEFAULT_DATASET);

    expect(report.valid).toBe(true);
    expect(report.stats.universities).toBe(168);
    expect(report.stats.departments).toBeGreaterThanOrEqual(5500);
    expect(report.stats.preciseReadyCount).toBeGreaterThanOrEqual(3200);
    expect(report.stats.preciseReadyCount + report.stats.percentileApproxCount).toBeGreaterThanOrEqual(4000);

    // 1. 경동대 양주 (R0557) avgGradeTable + restored precise cutlines
    const kdFormula = formulaMap.get('R0557')!;
    expect(kdFormula.kind).toBe('single');
    if (kdFormula.kind === 'single') {
      expect(kdFormula.spec.avgGradeTable?.[1]).toBe(700);
      expect(kdFormula.spec.avgGradeTable?.[9]).toBe(630);
    }
    const kdDept = DEFAULT_DATASET.departments.find((d) => d.formulaId === 'R0557' && d.prevYear?.cut70Score !== undefined)!;
    const kdPred = predictDepartment(midBal, kdDept, univMap.get(kdDept.universityId)!, kdFormula, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(kdPred.mode).toBe('precise');
    expect(kdPred.breakdown.some((b) => b.area === '4영역 평균등급 환산')).toBe(true);

    // 2. 홍익대(서울·세종) 200-scale: English contributes 15% of 100 (<=15pt), not 30pt
    const hiSejongArt = formulaMap.get('R0962')!;
    expect(hiSejongArt.kind).toBe('bestOf');
    if (hiSejongArt.kind === 'bestOf') {
      expect(hiSejongArt.variants.length).toBe(3);
    }
    const hiSejongNatOut = calculateUniversityScore(topNat, formulaMap.get('R0961')!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(hiSejongNatOut.totalScore).toBeGreaterThan(130);
    expect(hiSejongNatOut.totalScore).toBeLessThan(150);

    // 3. 16 newly added universities present & scoring cleanly (Sejong campuses, KNUE, Kunsan, 9 Edu univs, UNIST/DGIST/KENTECH)
    const newIds = [
      'korea-sejong', 'hongik-sejong', 'knue', 'kunsan',
      'snue', 'ginue', 'cnue', 'cjue', 'gnue', 'jnue', 'gjue', 'dnue', 'jinjue',
      'unist', 'dgist', 'kentech',
    ];
    for (const uid of newIds) {
      expect(univMap.has(uid)).toBe(true);
      expect(DEFAULT_DATASET.departments.some((d) => d.universityId === uid)).toBe(true);
    }

    // KENTECH (에너지공학부, 2026 cut 393.13) precise prediction & eligibility guard
    const kentechDept = DEFAULT_DATASET.departments.find((d) => d.universityId === 'kentech')!;
    const kentechPred = predictDepartment(topNat, kentechDept, univMap.get('kentech')!, formulaMap.get(kentechDept.formulaId!)!, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(kentechPred.mode).toBe('precise');
    expect(kentechPred.cut70Score).toBe(393.13);
    const unistDept = DEFAULT_DATASET.departments.find((d) => d.universityId === 'unist')!;
    const unistHumOut = calculateUniversityScore(upperHum, formulaMap.get(unistDept.formulaId!)!, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(unistHumOut.eligible).toBe(false);
  });

  it('recommends balanced 가/나/다 tiers and encodes/decodes share URLs safely', () => {
    const allResults = predictAll(midBal, DEFAULT_DATASET);
    const recs = recommendByGroup(
      allResults,
      { region: '전체', track: '전체', onlyPrecise: true, excludeCarryover: true },
      5
    );

    expect(recs.map((r) => r.group)).toEqual(['가', '나', '다']);
    for (const grp of recs) {
      for (const tier of ['안정', '적정', '소신'] as const) {
        expect(grp.tiers[tier].length).toBeLessThanOrEqual(5);
        for (const item of grp.tiers[tier]) {
          expect(item.department.group).toBe(grp.group);
          expect(item.mode).toBe('precise');
          expect(item.eligible).toBe(true);
          expect(item.department.isCarryoverOnly).not.toBe(true);
        }
      }
    }

    const combo = pickBalancedCombo(recs);
    expect(combo.가 || combo.나 || combo.다).toBeTruthy();

    // URL share: portfolio-only (without score)
    const tokenNoScore = encodeSharePayload({
      v: 1,
      dv: SHARE_DATASET_VERSION,
      slots: combo,
    });
    const decodedNoScore = decodeShareHash(`${SHARE_HASH_PREFIX}${tokenNoScore}`);
    expect(decodedNoScore?.ok).toBe(true);
    if (decodedNoScore?.ok) {
      expect(decodedNoScore.payload.slots).toEqual(combo);
      expect(decodedNoScore.payload.score).toBeUndefined();
    }

    // URL share: with score + compareIds
    const tokenWithScore = encodeSharePayload({
      v: 1,
      dv: SHARE_DATASET_VERSION,
      slots: combo,
      score: topNat,
      compareIds: ['D0001', 'D0002'],
    });
    const decodedWithScore = decodeShareHash(`${SHARE_HASH_PREFIX}${tokenWithScore}`);
    expect(decodedWithScore?.ok).toBe(true);
    if (decodedWithScore?.ok) {
      expect(decodedWithScore.payload.score).toEqual(topNat);
      expect(decodedWithScore.payload.compareIds).toEqual(['D0001', 'D0002']);
    }

    // Tampered / malformed hash handling
    expect(decodeShareHash('')).toBeNull();
    expect(decodeShareHash('#s=not-valid-base64!!!')?.ok).toBe(false);
  });

  it('enforces English/History eligibility cutoffs (SNUE/GINUE) and validates 0-warning dataset with Jeju Int\'l Univ', () => {
    const report = validateDataset(DEFAULT_DATASET);
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.stats.departments).toBe(5509);

    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));
    const univMap = new Map(DEFAULT_DATASET.universities.map((u) => [u.id, u]));

    for (const fid of ['R0974', 'R0975']) {
      const f = formulaMap.get(fid)!;
      const passScore: StudentScore = {
        ...midBal,
        english: { grade: 3 },
        history: { grade: 4 },
      };
      const failEngScore: StudentScore = {
        ...midBal,
        english: { grade: 4 },
        history: { grade: 4 },
      };
      const failHistScore: StudentScore = {
        ...midBal,
        english: { grade: 3 },
        history: { grade: 5 },
      };

      const passOut = calculateUniversityScore(passScore, f, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
      expect(passOut.eligible).toBe(true);

      const failEngOut = calculateUniversityScore(failEngScore, f, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
      expect(failEngOut.eligible).toBe(false);
      expect(failEngOut.ineligibleReasons.some((r) => r.includes('영어 최저등급 미충족'))).toBe(true);

      const failHistOut = calculateUniversityScore(failHistScore, f, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
      expect(failHistOut.eligible).toBe(false);
      expect(failHistOut.ineligibleReasons.some((r) => r.includes('한국사 최저등급 미충족'))).toBe(true);
    }

    const jejuDepts = DEFAULT_DATASET.departments.filter((d) => d.universityId === 'u-050');
    expect(jejuDepts.length).toBe(8);
    expect(jejuDepts.reduce((s, d) => s + d.prevYear.quota, 0)).toBe(61);
    const jejuOut = calculateUniversityScore(
      midBal,
      formulaMap.get('R0883')!,
      jejuDepts[0].override,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(jejuOut.eligible).toBe(true);
    expect(jejuOut.scale).toBe(860);
    expect(univMap.get('u-050')?.name).toBe('제주국제대학교');
  });

  it('enforces combined grade-sum (N합 M) CSAT cutoffs accurately without false positives on special-admission notes', () => {
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));

    // 1. 경북대 모바일AI공학 (R0677): 수학 + 과탐(평균절사) 합 3 이내
    const knuAi = formulaMap.get('R0677')!;
    const knuPass: StudentScore = {
      ...topNat,
      math: { ...topNat.math, grade: 1 },
      inquiry1: { ...topNat.inquiry1, grade: 2 },
      inquiry2: { ...topNat.inquiry2, grade: 3 }, // avg 2.5 -> floor 2 -> 1+2=3 (pass)
    };
    expect(calculateUniversityScore(knuPass, knuAi, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(true);
    const knuFail: StudentScore = {
      ...knuPass,
      inquiry1: { ...topNat.inquiry1, grade: 3 },
      inquiry2: { ...topNat.inquiry2, grade: 3 }, // 1+3=4 > 3 (fail)
    };
    const knuFailOut = calculateUniversityScore(knuFail, knuAi, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables);
    expect(knuFailOut.eligible).toBe(false);
    expect(knuFailOut.ineligibleReasons.some((r) => r.includes('수학+과탐(평균절사) 합 3 이내'))).toBe(true);

    // 2. 춘천교육대학교 (R0977): 국·수·영·탐1 중 3합 14 이내
    const cnue = formulaMap.get('R0977')!;
    const cnuePass: StudentScore = {
      ...midBal,
      korean: { ...midBal.korean, grade: 5 },
      math: { ...midBal.math, grade: 4 },
      english: { grade: 5 },
      inquiry1: { ...midBal.inquiry1, grade: 6 },
      inquiry2: { ...midBal.inquiry2, grade: 7 }, // best 3 of [5,4,5,6] = 4+5+5 = 14 (pass)
    };
    expect(calculateUniversityScore(cnuePass, cnue, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(true);
    const cnueFail: StudentScore = {
      ...cnuePass,
      korean: { ...midBal.korean, grade: 6 }, // best 3 of [6,4,5,6] = 4+5+6 = 15 (fail)
    };
    expect(calculateUniversityScore(cnueFail, cnue, undefined, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(false);

    // 3. 부산대 의예(D3472: 수포함 3합4) vs 치의예(D3475: 수포함 3합5 + 한국사4)
    const pnuMed = DEFAULT_DATASET.departments.find((d) => d.id === 'D3472')!;
    const pnuDent = DEFAULT_DATASET.departments.find((d) => d.id === 'D3475')!;
    const pnuFormula = formulaMap.get('R0705')!;
    const scoreSum5: StudentScore = {
      ...topNat,
      korean: { ...topNat.korean, grade: 2 },
      math: { ...topNat.math, grade: 2 },
      english: { grade: 1 },
      history: { grade: 3 }, // sum = math(2) + eng(1) + kor(2) = 5
    };
    expect(calculateUniversityScore(scoreSum5, pnuFormula, pnuMed.override, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(false);
    expect(calculateUniversityScore(scoreSum5, pnuFormula, pnuDent.override, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(true);

    // 4. 화성의과학대 간호(D5357: 국수영 2합10) vs 의료경영(D5351: 무최저)
    const hwNursing = DEFAULT_DATASET.departments.find((d) => d.id === 'D5357')!;
    const hwMgmt = DEFAULT_DATASET.departments.find((d) => d.id === 'D5351')!;
    const hwFormula = formulaMap.get('R0953')!;
    const lowGrades: StudentScore = {
      ...midBal,
      korean: { ...midBal.korean, grade: 6 },
      math: { ...midBal.math, grade: 5 },
      english: { grade: 6 }, // best 2 of [6,5,6] = 11 > 10
    };
    expect(calculateUniversityScore(lowGrades, hwFormula, hwNursing.override, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(false);
    expect(calculateUniversityScore(lowGrades, hwFormula, hwMgmt.override, DEFAULT_EXAM_STATS, DEFAULT_DATASET.conversionTables).eligible).toBe(true);

    // 5. 울산대 의예 일반(R0717): 3합5는 지역의사 전용이므로 일반전형은 gradeSumCutoff 미적용 확인
    const ulsanSpec = formulaMap.get('R0717')!;
    if (ulsanSpec.kind === 'single') {
      expect(ulsanSpec.spec.eligibility?.gradeSumCutoff).toBeUndefined();
    }
  });

  it('prevents midBal (~80%) from passing med/oriental schools and faithfully compiles Gachon/KU/SKKU/flexible formulas', () => {
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));
    const univMap = new Map(DEFAULT_DATASET.universities.map((u) => [u.id, u]));

    // 1. 한림대 의학과(R0892: scale 900), 고신대 의예(R0903: rawWeighted 700), 충북대 의예(D1660: effectiveScale 200), 상지대 한의(D4465: 976점)
    for (const deptId of ['D4744', 'D4873', 'D1660', 'D4465']) {
      const dept = DEFAULT_DATASET.departments.find((d) => d.id === deptId)!;
      const pred = predictDepartment(
        midBal,
        dept,
        univMap.get(dept.universityId)!,
        formulaMap.get(dept.formulaId!)!,
        DEFAULT_EXAM_STATS,
        DEFAULT_DATASET.conversionTables
      );
      expect(pred.verdict).toBe('불합격');
    }

    // 2. 가천대 일반1(R0077) 40/30·20/10 4-variant bestOf & 의약(R0078) 탐구 2과목
    const gachonGen1 = formulaMap.get('R0077')!;
    expect(gachonGen1.kind).toBe('bestOf');
    if (gachonGen1.kind === 'bestOf') {
      expect(gachonGen1.variants.length).toBe(4);
      expect(gachonGen1.variants.map((v) => v.weights)).toContainEqual({
        korean: 40,
        math: 30,
        english: 20,
        inquiry: 10,
      });
    }
    const gachonMed = formulaMap.get('R0078')!;
    if (gachonMed.kind === 'single') {
      expect(gachonMed.spec.inquiryCount).toBe(2);
    }

    // 3. 고려대(R0006/R0007), 성균관대(R0009/R0483), 이화여대(R0491), 인하대(R0058), 한성대(R0533)
    const kuHum = formulaMap.get('R0006')!;
    if (kuHum.kind === 'single') {
      expect(kuHum.spec.weights).toEqual({ korean: 35.7, math: 35.7, inquiry: 28.6 });
    }
    const skkuHum = formulaMap.get('R0009')!;
    expect(skkuHum.kind).toBe('bestOf');
    const inhaA = formulaMap.get('R0058')!;
    expect(inhaA.kind).toBe('bestOf');
    const hansung = formulaMap.get('R0533')!;
    if (hansung.kind === 'single') {
      expect(hansung.spec.topNWeights).toEqual([40, 30, 20, 10]);
    }

    // 4. 맞춤 추천: midBal 기준 의약학 일반/특별 학과 미추천 확인
    const midPreds = predictAll(midBal, DEFAULT_DATASET);
    const recs = recommendByGroup(
      midPreds,
      { region: '전체', track: '전체', onlyPrecise: false, excludeCarryover: true },
      5
    );
    const allRecItems = recs.flatMap((g) => [...g.tiers.안정, ...g.tiers.적정, ...g.tiers.소신]);
    expect(allRecItems.some((r) => /의예|의학과|치의|한의|약학|수의/.test(r.department.name))).toBe(false);
  });

  it('keeps English/Inquiry weights fixed in Kor/Math-pool rules like Catholic Gen1/Gen2 (v13)', () => {
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));

    // 1. 모든 국/수 상위 풀 + 고정 영어·탐구 9개 규칙이 2-변형 bestOf(topN 미사용)로 컴파일되는지 검증
    for (const id of ['R0528', 'R0534', 'R0537', 'R0553', 'R0690', 'R0861', 'R0862', 'R0893', 'R0937']) {
      const f = formulaMap.get(id)!;
      expect(f.kind).toBe('bestOf');
      if (f.kind === 'bestOf') {
        expect(f.variants.length).toBe(2);
        for (const v of f.variants) {
          expect(v.selectionMode).toBeUndefined();
        }
      }
    }

    // 2. 가톨릭대 일반전형Ⅱ(R0537): 국/수 중 상위1 40% + 영어 30% + 탐구(1) 30%
    // 영어 1등급(100)이 국어(80)·수학(70)보다 높아도 영어가 40%를 가져가지 않고 고정 30%만 반영:
    // (80*0.4 + 100*0.3 + 75*0.3) * 10 = 845점 (구 버그 시 100*0.4+80*0.3+75*0.3 = 865점)
    const sampleScore: StudentScore = {
      ...midBal,
      korean: { subject: '화법과 작문', stdScore: 118, percentile: 80, grade: 3 },
      math: { subject: '확률과 통계', stdScore: 112, percentile: 70, grade: 4 },
      english: { grade: 1 },
      inquiry1: { subject: '생활과 윤리', category: '사탐', stdScore: 59, percentile: 75, grade: 3 },
      inquiry2: { subject: '사회·문화', category: '사탐', stdScore: 50, percentile: 50, grade: 5 },
      history: { grade: 2 },
    };
    const cath2 = formulaMap.get('R0537')!;
    const out2 = calculateUniversityScore(
      sampleScore,
      cath2,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(out2.totalScore).toBe(845);
    expect(out2.selectedVariantLabel).toContain('국어 채택형');

    // 3. 가톨릭대 일반전형Ⅰ(R0534): 국/수 중 상위 35%/25% + 영어 20% + 탐구(1) 20%
    // 수학이 88, 국어가 76, 영어 1등급(100)이면 영어 20% 고정·수학 35%·국어 25%·탐구 20%:
    // (76*0.25 + 88*0.35 + 100*0.2 + 75*0.2) * 10 = (19 + 30.8 + 20 + 15) * 10 = 848점
    const mathBetterScore: StudentScore = {
      ...sampleScore,
      korean: { subject: '화법과 작문', stdScore: 115, percentile: 76, grade: 3 },
      math: { subject: '확률과 통계', stdScore: 122, percentile: 88, grade: 2 },
    };
    const cath1 = formulaMap.get('R0534')!;
    const out1 = calculateUniversityScore(
      mathBetterScore,
      cath1,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(out1.totalScore).toBe(848);
    expect(out1.selectedVariantLabel).toContain('수학 우수');
  });

  it('verifies comprehensive 518-formula audit fixes across SKKU, fixed+topN pools, history pools, grade metrics, and bonuses (v14)', () => {
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));

    // 1. 성균관대(R0009, R0484): 영어 1등급 참고변표 100점 반영(0점 누락 수정)
    const skkuHum = formulaMap.get('R0009')!;
    const skkuOut = calculateUniversityScore(
      topNat,
      skkuHum,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(skkuOut.breakdown.find((b) => b.area === '영어')?.contribution ?? 0).toBeGreaterThanOrEqual(99);
    const skku484 = formulaMap.get('R0484')!;
    const skku95 = calculateUniversityScore(
      {
        korean: { subject: '언어와 매체', stdScore: 131, percentile: 95, grade: 1 },
        math: { subject: '미적분', stdScore: 132, percentile: 95, grade: 1 },
        english: { grade: 1 },
        inquiry1: { subject: '물리학Ⅰ', category: '과탐', stdScore: 66, percentile: 95, grade: 1 },
        inquiry2: { subject: '화학Ⅰ', category: '과탐', stdScore: 66, percentile: 95, grade: 1 },
        history: { grade: 1 },
      },
      skku484,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(skku95.totalScore).toBeGreaterThan(930);

    // 2. 국립목포해양대(R0617~R0619): 빈 inquiry_count로 인한 탐구 0% 소실 복원
    for (const [id, inqW] of [
      ['R0617', 20],
      ['R0618', 20],
      ['R0619', 30],
    ] as const) {
      const f = formulaMap.get(id)!;
      expect(f.kind).toBe('single');
      if (f.kind === 'single') {
        expect(f.spec.weights.inquiry).toBe(inqW);
        const w = f.spec.weights;
        expect(w.korean + w.math + (w.english ?? 0) + w.inquiry).toBe(100);
      }
    }

    // 3. 고정영역 + 상위N 풀: 수원대(R0109/R0111), 한밭대(R0587), 서경대(R0520), 한림대 글로벌(R0894), 한국공학대(R0552), 세명대(R0938)
    const testProbe: StudentScore = {
      korean: { subject: '화법과 작문', stdScore: 118, percentile: 80, grade: 3 },
      math: { subject: '확률과 통계', stdScore: 108, percentile: 60, grade: 4 },
      english: { grade: 1 }, // 100점
      inquiry1: { subject: '생활과 윤리', category: '사탐', stdScore: 56, percentile: 70, grade: 3 },
      inquiry2: { subject: '사회·문화', category: '사탐', stdScore: 52, percentile: 55, grade: 4 },
      history: { grade: 1 }, // 100점(ratio 풀 시)
    };
    // 수원대 인문(R0109): 국30 고정 + 수/영/탐 상위 30/25/15 -> 80*3 + 100*3 + 70*2.5 + 60*1.5 = 240+300+175+90 = 805 (+한국사가산)
    const suwonHum = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0109')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(suwonHum.breakdown.find((b) => b.area === '국어')?.weightLabel).toContain('30% (고정)');
    expect(suwonHum.totalScore).toBeGreaterThanOrEqual(805);
    const suwonNat = formulaMap.get('R0111')!;
    if (suwonNat.kind === 'single') {
      expect(suwonNat.spec.weights.math).toBe(30);
      expect(suwonNat.spec.topNPoolAreas).toEqual(['korean', 'english', 'inquiry']);
    }

    // 한밭대(R0587): 수학 40% 고정 + 국/영/탐 상위2 각30% -> 60*2 + 100*1.5 + 80*1.5 = 120+150+120 = 390
    const hanbat = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0587')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(hanbat.totalScore).toBe(390);

    // 서경대(R0520): 영어 20% 고정 + 국/수/탐(2평균=62.5) 상위2 각40% -> 100*2 + 80*4 + 62.5*4 = 200+320+250 = 770 (+한국사가산)
    const seokyeong = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0520')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(seokyeong.breakdown.find((b) => b.area === '영어')?.weightLabel).toContain('20% (고정)');
    expect(seokyeong.totalScore).toBeGreaterThanOrEqual(770);

    // 한림대 글로벌(R0894): 영어 60% 고정 + 국/수/탐2(62.5) 상위1 40% -> 100*6 + 80*4 = 920
    const hallymGlobal = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0894')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(hallymGlobal.totalScore).toBe(920);

    // 한국공학대(R0552, scale 500): 수학 필수 + 국/영/탐 상위2 -> 상위순 45/35/20 => (100*4.5 + 80*3.5 + 60*2)/2 = 425
    const tukorea = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0552')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(tukorea.totalScore).toBe(425);

    // 세명대 일반(R0938): 영어 1등급이어도 국/수/탐(2평균 62.5) 상위2 각 50% (영어 미반영) -> 80*5 + 62.5*5 = 712.5
    const semyungGen = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0938')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(semyungGen.totalScore).toBe(712.5);

    // 4. extractTopNWeights 교정 확인 & custom bestOf (R0887, R0546, R0565, R0639, R0635, R0895)
    for (const id of ['R0609', 'R0863', 'R0914', 'R0948']) {
      const f = formulaMap.get(id)!;
      if (f.kind === 'single') {
        expect(f.spec.topNWeights).toEqual([50, 50]);
      }
    }
    const woosong = formulaMap.get('R0881')!;
    if (woosong.kind === 'single') {
      expect(woosong.spec.topNWeights).toEqual([60, 40]);
    }
    expect(formulaMap.get('R0887')!.kind).toBe('bestOf');
    expect(formulaMap.get('R0546')!.kind).toBe('bestOf');
    expect(formulaMap.get('R0565')!.kind).toBe('bestOf');
    expect(formulaMap.get('R0639')!.kind).toBe('bestOf');
    expect(formulaMap.get('R0635')!.kind).toBe('bestOf');
    expect(formulaMap.get('R0895')!.kind).toBe('bestOf');

    // 5. 한국사 상위풀 (신한대 R0543·R0544·R0545 & 중부대 R0562·R0563): 한국사 1등급이 약한 탐구·수학을 대체
    const shinhan1 = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0543')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    // 국80*5 + 한100*5 (또는 영100*5) = 900점 (구 버그 시 800점 미만)
    expect(shinhan1.totalScore).toBe(900);
    const shinhan2 = calculateUniversityScore(
      testProbe,
      formulaMap.get('R0544')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    // 국/수/영/한/탐 상위3: 영100*5.5 + 한100*3 + 국80*1.5 = 550+300+120 = 970점
    expect(shinhan2.totalScore).toBe(970);
    const joongbu = calculateUniversityScore(
      { ...testProbe, math: { subject: '확률과 통계', stdScore: 120, percentile: 85, grade: 2 } },
      formulaMap.get('R0562')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    // 영100*3.5 + 수85*3.5 + 한100*3.0 = 350+297.5+300 = 947.5점 (한국사 채택형 자동 선택, 이중 가산 없음)
    expect(joongbu.totalScore).toBe(947.5);
    expect(joongbu.selectedVariantLabel).toContain('한(30)');

    // 6. 등급환산(가천 일반2 R0081, 경동 원주 R0848) & mixed 지표(단국대 R0601, 경북대 R0679)
    const gachon2 = formulaMap.get('R0081')!;
    const allOneGrade: StudentScore = {
      korean: { subject: '언어와 매체', stdScore: 135, percentile: 99, grade: 1 },
      math: { subject: '미적분', stdScore: 135, percentile: 99, grade: 1 },
      english: { grade: 1 },
      inquiry1: { subject: '물리학Ⅰ', category: '과탐', stdScore: 70, percentile: 99, grade: 1 },
      inquiry2: { subject: '화학Ⅰ', category: '과탐', stdScore: 70, percentile: 99, grade: 1 },
      history: { grade: 1 },
    };
    const gachon2Out = calculateUniversityScore(
      allOneGrade,
      gachon2,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(gachon2Out.totalScore).toBe(980);

    const kdWonju = formulaMap.get('R0848')!;
    if (kdWonju.kind === 'single') {
      expect(kdWonju.spec.avgGradeTable?.[1]).toBe(700);
    }
    const dankook = formulaMap.get('R0601')!;
    if (dankook.kind === 'single') {
      expect(dankook.spec.inquiryMetric).toBe('percentile');
    }
    const knuKorean = formulaMap.get('R0679')!;
    if (knuKorean.kind === 'single') {
      expect(knuKorean.spec.koreanMetric).toBe('stdScore');
    }

    // 7. 가산점 파싱 보강: 경희대(R0020/R0489), 홍익대(R0036), 숭실대(R0047), 덕성여대 약학(R0264=2%)
    const khuNat = formulaMap.get('R0020')!;
    if (khuNat.kind === 'single') {
      expect(khuNat.spec.bonuses?.inquiryBonusFlat).toBe(8);
    }
    const khuIntl = formulaMap.get('R0489')!;
    if (khuIntl.kind === 'single') {
      expect(khuIntl.spec.bonuses).toBeUndefined();
    }
    const hongikNat = formulaMap.get('R0036')!;
    if (hongikNat.kind === 'single') {
      expect(hongikNat.spec.bonuses?.mathBonusRate).toBe(0.03);
      expect(hongikNat.spec.bonuses?.inquiryBonusRate).toBe(0.03);
    }
    const ssuHum = formulaMap.get('R0047')!;
    if (ssuHum.kind === 'single') {
      expect(ssuHum.spec.bonuses?.inquiryCategory).toBe('사탐');
      expect(ssuHum.spec.bonuses?.inquiryBonusRate).toBe(0.06);
    }
    const duksungPharm = formulaMap.get('R0264')!;
    if (duksungPharm.kind === 'single') {
      expect(duksungPharm.spec.bonuses?.inquiryBonusRate).toBe(0.02);
    }
  });

  it('matches official 2027 Ewha PDF worked examples and Dongguk official 2027 conversion tables (v15)', () => {
    const convMap = new Map(DEFAULT_DATASET.conversionTables.map((t) => [t.id, t]));
    const formulaMap = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));

    const ewhaTable = convMap.get('conv-u007')!;
    expect(ewhaTable.socialPoints?.[100]).toBe(68.78);
    expect(ewhaTable.sciencePoints?.[100]).toBe(69.75);
    expect(convMap.get('conv-u012')!.points[100]).toBe(69.24);

    // 이화여대 2027 공식 안내 PDF p.1~4 산출 예시 (국 119, 수 129, 영 2등급, 한 2등급)
    const ewhaMixedSample: StudentScore = {
      korean: { subject: '언어와 매체', stdScore: 119, percentile: 88, grade: 2 },
      math: { subject: '미적분', stdScore: 129, percentile: 95, grade: 1 },
      english: { grade: 2 },
      inquiry1: { subject: '생활과 윤리', category: '사탐', stdScore: 62, percentile: 86, grade: 2 },
      inquiry2: { subject: '지구과학Ⅰ', category: '과탐', stdScore: 65, percentile: 92, grade: 2 },
      history: { grade: 2 },
    };
    const ewhaHumOut = calculateUniversityScore(
      ewhaMixedSample,
      formulaMap.get('R0021')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(ewhaHumOut.totalScore).toBeCloseTo(924.04, 1);

    const ewhaNatSample: StudentScore = {
      ...ewhaMixedSample,
      korean: { subject: '화법과 작문', stdScore: 119, percentile: 88, grade: 2 },
      inquiry1: { subject: '화학Ⅰ', category: '과탐', stdScore: 62, percentile: 86, grade: 2 },
      inquiry2: { subject: '생명과학Ⅰ', category: '과탐', stdScore: 65, percentile: 92, grade: 2 },
    };
    const ewhaNatOut = calculateUniversityScore(
      ewhaNatSample,
      formulaMap.get('R0022')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(ewhaNatOut.totalScore).toBeCloseTo(939.93, 1);

    const ewhaNursing = formulaMap.get('R0491')!;
    if (ewhaNursing.kind === 'bestOf') {
      expect(ewhaNursing.variants[0].bonuses).toBeUndefined();
      expect(ewhaNursing.variants[1].bonuses?.inquiryBonusRate).toBe(0.06);
    }
    const ewhaNursOut = calculateUniversityScore(
      ewhaMixedSample,
      ewhaNursing,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(ewhaNursOut.totalScore).toBeCloseTo(933.89, 0);

    const ewhaPharmOut = calculateUniversityScore(
      ewhaMixedSample,
      formulaMap.get('R0492')!,
      undefined,
      DEFAULT_EXAM_STATS,
      DEFAULT_DATASET.conversionTables
    );
    expect(ewhaPharmOut.totalScore).toBeCloseTo(926.93, 1);
  });

  it('uses official 2027 inquiry conversion tables for HUFS, Inha, Hanyang ERICA, and Kwangwoon (v17)', () => {
    const convMap = new Map(DEFAULT_DATASET.conversionTables.map((t) => [t.id, t]));
    const hufs = convMap.get('conv-u016')!;
    const inha = convMap.get('conv-u018')!;
    const erica = convMap.get('conv-u019')!;
    const kw = convMap.get('conv-u011')!;

    expect(hufs.points[100]).toBe(69.24);
    expect(hufs.points[99]).toBe(69.18);
    expect(hufs.points[95]).toBe(67.51);
    expect(hufs.points[50]).toBe(50.05);
    expect(hufs.points[0]).toBe(30.39);

    expect(inha.points[100]).toBe(69.24);
    expect(inha.points[50]).toBe(49.57);
    expect(inha.points[0]).toBe(30.53);

    expect(erica.points[100]).toBe(69.24);
    expect(erica.points[50]).toBe(49.57);
    expect(erica.points[0]).toBe(30.53);

    expect(kw.points[100]).toBe(69.24);
    expect(kw.points[58]).toBe(52.75);
    expect(kw.points[50]).toBe(49.57);
    expect(kw.points[1]).toBe(32.41);
    expect(kw.points[0]).toBe(30.71);

    const targetUnivNames = new Set(['한국외국어대학교', '인하대학교', '한양대학교 ERICA', '광운대학교']);
    const targetUnivIds = new Set(
      DEFAULT_DATASET.universities.filter((u) => targetUnivNames.has(u.name)).map((u) => u.id)
    );
    const targetDepts = DEFAULT_DATASET.departments.filter((d) => targetUnivIds.has(d.universityId));
    expect(targetUnivIds.size).toBe(4);
    expect(targetDepts.length).toBeGreaterThan(0);
    for (const d of targetDepts) {
      expect(d.convTableStatus).toBe('공지완료');
    }
  });

  it('applies 2027 official guideline fixes: Inha bonus exceptions, 4-univ scales (v18)', () => {
    const fm = new Map(DEFAULT_DATASET.formulas.map((f) => [f.id, f]));
    const spec = (id: string) => {
      const f = fm.get(id)!;
      return f.kind === 'bestOf' ? f.variants[0] : f.spec;
    };
    expect(spec('R0058').bonuses).toBeUndefined();
    expect(spec('R0059').bonuses).toBeUndefined();
    for (const id of ['R0060', 'R0065']) {
      expect(spec(id).bonuses?.inquiryBonusRate).toBe(0.03);
      expect(spec(id).bonuses?.mathBonusRate).toBeUndefined();
    }
    expect(spec('R0023').scale).toBe(550);
    expect(spec('R0583').scale).toBe(550);
    expect(spec('R0985').scale).toBe(550);
    expect(spec('R0987').scale).toBe(450);
  });
});
