import type { ExamStats, StudentScore } from '../engine/types.ts';
import { lookupScoreFromStd } from '../engine/scoreLookup.ts';

export const DEFAULT_EXAM_STATS: ExamStats = {
  yearLabel: '2027학년도 수능 확정 기준',
  koreanMaxStd: 139,
  mathMaxStd: 139,
  inquiryMaxStd: 70,
  secondLangGradeToPercentile: {
    1: 98,
    2: 92,
    3: 82,
    4: 68,
    5: 50,
    6: 34,
    7: 19,
    8: 8,
    9: 3,
  },
};

export const SOCIAL_SUBJECTS = [
  '생활과 윤리',
  '윤리와 사상',
  '한국지리',
  '세계지리',
  '동아시아사',
  '세계사',
  '경제',
  '정치와 법',
  '사회·문화',
] as const;

export const SCIENCE_SUBJECTS = [
  '물리학Ⅰ',
  '화학Ⅰ',
  '생명과학Ⅰ',
  '지구과학Ⅰ',
  '물리학Ⅱ',
  '화학Ⅱ',
  '생명과학Ⅱ',
  '지구과학Ⅱ',
] as const;

export const SECOND_LANG_SUBJECTS = [
  '독일어Ⅰ',
  '프랑스어Ⅰ',
  '스페인어Ⅰ',
  '중국어Ⅰ',
  '일본어Ⅰ',
  '러시아어Ⅰ',
  '아랍어Ⅰ',
  '베트남어Ⅰ',
  '한문Ⅰ',
] as const;

export interface ScorePreset {
  id: string;
  label: string;
  description: string;
  score: StudentScore;
}

function makePresetScore(params: {
  korSubj: '화법과 작문' | '언어와 매체';
  korStd: number;
  mathSubj: '확률과 통계' | '미적분' | '기하';
  mathStd: number;
  engGrade: number;
  histGrade: number;
  inq1Cat: '사탐' | '과탐';
  inq1Subj: string;
  inq1Std: number;
  inq2Cat: '사탐' | '과탐';
  inq2Subj: string;
  inq2Std: number;
  secondLang?: { enabled: boolean; subject: string; grade: number };
}): StudentScore {
  const k = lookupScoreFromStd('국어', params.korStd);
  const m = lookupScoreFromStd('수학', params.mathStd);
  const i1 = lookupScoreFromStd(params.inq1Subj, params.inq1Std);
  const i2 = lookupScoreFromStd(params.inq2Subj, params.inq2Std);
  return {
    korean: {
      subject: params.korSubj,
      stdScore: k.stdScore,
      percentile: k.percentile,
      grade: k.grade,
    },
    math: {
      subject: params.mathSubj,
      stdScore: m.stdScore,
      percentile: m.percentile,
      grade: m.grade,
    },
    english: { grade: params.engGrade },
    history: { grade: params.histGrade },
    inquiry1: {
      category: params.inq1Cat,
      subject: params.inq1Subj,
      stdScore: i1.stdScore,
      percentile: i1.percentile,
      grade: i1.grade,
    },
    inquiry2: {
      category: params.inq2Cat,
      subject: params.inq2Subj,
      stdScore: i2.stdScore,
      percentile: i2.percentile,
      grade: i2.grade,
    },
    secondLang: params.secondLang,
  };
}

export const SCORE_PRESETS: ScorePreset[] = [
  {
    id: 'top-natural',
    label: '최상위 자연계',
    description: '국어 133 · 수학(미적) 134 · 물Ⅰ 67 · 생Ⅱ 65 · 영1',
    score: makePresetScore({
      korSubj: '언어와 매체',
      korStd: 133,
      mathSubj: '미적분',
      mathStd: 134,
      engGrade: 1,
      histGrade: 1,
      inq1Cat: '과탐',
      inq1Subj: '물리학Ⅰ',
      inq1Std: 67,
      inq2Cat: '과탐',
      inq2Subj: '생명과학Ⅱ',
      inq2Std: 65,
      secondLang: { enabled: false, subject: '한문Ⅰ', grade: 2 },
    }),
  },
  {
    id: 'upper-humanities',
    label: '상위권 인문계',
    description: '국어 131 · 수학(확통) 128 · 생윤 64 · 사문 65 · 영2 · 제2외1',
    score: makePresetScore({
      korSubj: '언어와 매체',
      korStd: 131,
      mathSubj: '확률과 통계',
      mathStd: 128,
      engGrade: 2,
      histGrade: 2,
      inq1Cat: '사탐',
      inq1Subj: '생활과 윤리',
      inq1Std: 64,
      inq2Cat: '사탐',
      inq2Subj: '사회·문화',
      inq2Std: 65,
      secondLang: { enabled: true, subject: '아랍어Ⅰ', grade: 1 },
    }),
  },
  {
    id: 'mid-upper-balanced',
    label: '중상위 균형형',
    description: '국어 124 · 수학(미적) 124 · 화Ⅰ 63 · 지Ⅰ 62 · 영2',
    score: makePresetScore({
      korSubj: '화법과 작문',
      korStd: 124,
      mathSubj: '미적분',
      mathStd: 124,
      engGrade: 2,
      histGrade: 2,
      inq1Cat: '과탐',
      inq1Subj: '화학Ⅰ',
      inq1Std: 63,
      inq2Cat: '과탐',
      inq2Subj: '지구과학Ⅰ',
      inq2Std: 62,
      secondLang: { enabled: false, subject: '일본어Ⅰ', grade: 3 },
    }),
  },
];
