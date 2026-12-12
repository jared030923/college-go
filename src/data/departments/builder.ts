import { calculateUniversityScore } from '../../engine/calculator.ts';
import { lookupStdFromPercentile } from '../../engine/scoreLookup.ts';
import type {
  AdmissionGroup,
  DepartmentEntry,
  DepartmentOverride,
  FormulaProfile,
  StudentScore,
  Track,
} from '../../engine/types.ts';
import { DEFAULT_CONVERSION_TABLES } from '../conversionTables.ts';
import { DEFAULT_EXAM_STATS } from '../examStats.ts';
import { DEFAULT_FORMULAS } from '../formulas.ts';

const formulaMap = new Map<string, FormulaProfile>(
  DEFAULT_FORMULAS.map((f) => [f.id, f])
);

export const VERIFIED_2027_UNIV_IDS = new Set([
  'snu',
  'yonsei',
  'korea',
  'sogang',
  'skku',
  'hanyang',
  'cau',
  'khu',
  'hufs',
  'uos',
  'ewha',
  'konkuk',
  'dongguk',
  'hongik',
  'sookmyung',
  'kookmin',
  'ssu',
  'sejong',
  'dankook',
  'kw',
  'mju',
  'smu',
  'catholic',
  'seoultech',
  'duksung',
  'dongduk',
  'swu',
  'skuniv',
  'syu',
  'inha',
  'ajou',
  'gachon',
  'kyonggi',
  'inu',
  'kau',
  'erica',
  'tukorea',
]);

export type DeptTuple = [
  universityId: string,
  college: string,
  name: string,
  group: AdmissionGroup,
  track: Track,
  admissionType: string,
  formulaId: string | undefined,
  quota: number,
  cut70PercentileAvg: number | undefined,
  opts?: {
    override?: DepartmentOverride;
    nonCsatFactor?: string;
    competitionRate?: number;
    additionalPassRank?: number;
    cut70Score?: number;
    note?: string;
  },
];

function synthesizeScoreAtPercentile(
  pct: number,
  track: Track,
  override?: DepartmentOverride
): StudentScore {
  const k = lookupStdFromPercentile('국어', pct);
  const m = lookupStdFromPercentile('수학', pct);
  const isSci =
    track === '자연' ||
    track === '의약학' ||
    override?.requiredInquiryCategory === '과탐';

  const inq1Subj = isSci ? '물리학Ⅰ' : '생활과 윤리';
  const inq2Subj = isSci ? '생명과학Ⅰ' : '사회·문화';
  const i1 = lookupStdFromPercentile(inq1Subj, pct);
  const i2 = lookupStdFromPercentile(inq2Subj, pct);

  const engGrade =
    pct >= 94.5 ? 1 : pct >= 87.5 ? 2 : pct >= 76.0 ? 3 : pct >= 62.0 ? 4 : 5;
  const histGrade = pct >= 85 ? 1 : pct >= 70 ? 2 : 3;

  return {
    korean: {
      subject: pct >= 90 ? '언어와 매체' : '화법과 작문',
      stdScore: k.stdScore,
      percentile: pct,
      grade: k.grade,
    },
    math: {
      subject: isSci ? '미적분' : '확률과 통계',
      stdScore: m.stdScore,
      percentile: pct,
      grade: m.grade,
    },
    english: { grade: engGrade },
    history: { grade: histGrade },
    inquiry1: {
      category: isSci ? '과탐' : '사탐',
      subject: inq1Subj,
      stdScore: i1.stdScore,
      percentile: pct,
      grade: i1.grade,
    },
    inquiry2: {
      category: isSci ? '과탐' : '사탐',
      subject: inq2Subj,
      stdScore: i2.stdScore,
      percentile: pct,
      grade: i2.grade,
    },
    secondLang: { enabled: false, subject: '아랍어Ⅰ', grade: 3 },
  };
}

function slug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildDepartments(tuples: DeptTuple[]): DepartmentEntry[] {
  const seenIds = new Set<string>();

  return tuples.map((t, index) => {
    const [
      universityId,
      college,
      name,
      group,
      track,
      admissionType,
      formulaId,
      quota,
      cut70Pct,
      opts,
    ] = t;

    let id = `${universityId}-${slug(name)}-${group}-${slug(admissionType)}`;
    if (seenIds.has(id)) {
      id = `${id}-${index}`;
    }
    seenIds.add(id);

    const competitionRate =
      opts?.competitionRate ??
      (group === '다' ? 11.4 : group === '나' ? 4.8 : 4.5);
    const additionalPassRank =
      opts?.additionalPassRank ??
      Math.max(
        1,
        Math.round(quota * (group === '다' ? 2.1 : group === '나' ? 0.75 : 0.7))
      );

    let calibratedCut70Score = opts?.cut70Score;
    if (
      calibratedCut70Score === undefined &&
      formulaId &&
      cut70Pct !== undefined
    ) {
      const formula = formulaMap.get(formulaId);
      if (formula) {
        const synScore = synthesizeScoreAtPercentile(
          cut70Pct,
          track,
          opts?.override
        );
        const calc = calculateUniversityScore(
          synScore,
          formula,
          opts?.override,
          DEFAULT_EXAM_STATS,
          DEFAULT_CONVERSION_TABLES
        );
        calibratedCut70Score = calc.totalScore;
      }
    }

    return {
      id,
      universityId,
      college,
      name,
      group,
      track,
      admissionType,
      formulaId,
      override: opts?.override,
      nonCsatFactor: opts?.nonCsatFactor,
      prevYear: {
        year: 2026,
        quota,
        competitionRate,
        additionalPassRank,
        cut70Score: calibratedCut70Score,
        cut70PercentileAvg: cut70Pct,
      },
      dataSource: '참고샘플',
      ruleStatus: VERIFIED_2027_UNIV_IDS.has(universityId)
        ? '2027확정'
        : '기존참고',
      note: opts?.note,
    };
  });
}
