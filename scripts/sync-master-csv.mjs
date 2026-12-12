import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DATASET } from '../src/data/index.ts';
import { parseCsv } from '../src/engine/csvAdapter.ts';

const GROUP_CODE_MAP = {
  '그룹 G — 서울 잔여': 'group-G-seoul-remaining',
  '그룹 H — 서울·경기': 'group-H-seoul-gyeonggi',
  '그룹 I — 수도권 잔여': 'group-I-capital-remaining',
  '그룹 J — 지방 국립대 잔여': 'group-J-regional-national',
};

function normalizeGroupCode(rawGroup) {
  const trimmed = (rawGroup ?? '').trim();
  return GROUP_CODE_MAP[trimmed] ?? trimmed;
}

function parseUniversityCampus(rawName) {
  const name = (rawName ?? '').trim();
  if (name.endsWith(' ERICA')) {
    return { canonicalUniversity: name, campus: 'ERICA' };
  }
  const m = name.match(/^(.+?)\(([^)]+)\)$/);
  if (!m) {
    return { canonicalUniversity: name, campus: null };
  }
  return { canonicalUniversity: m[1].trim(), campus: m[2].trim() };
}

function parseAdmissionGroups(raw) {
  const text = (raw ?? '').trim();
  const groups = [];
  for (const g of ['가', '나', '다']) {
    if (text.includes(g)) groups.push(g);
  }
  return {
    groups,
    unconfirmedGroup: groups.length === 0 || text.includes('미확인'),
  };
}

function parseStrictWeight(raw) {
  const t = (raw ?? '').trim();
  if (!t || t === '-' || t === '미반영') return 0;
  const cleaned = t.replace(/%$/, '').trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function classifyWeights(kor, math, eng, inq) {
  const raws = [kor, math, eng, inq].map((v) => (v ?? '').trim());
  if (raws.some((r) => r.includes('미확인'))) {
    return { mode: 'unconfirmed', sum: null };
  }
  const nums = raws.map(parseStrictWeight);
  if (nums.every((n) => n !== null)) {
    const sum = nums.reduce((a, b) => a + b, 0);
    return { mode: 'numeric', sum: Math.round(sum * 100) / 100 };
  }
  return { mode: 'flexible', sum: null };
}

function parseArgs(argv) {
  let csvPath = path.resolve('2027-정시-전국대학-마스터.csv');
  let outPath = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      outPath = path.resolve(argv[i + 1]);
      i++;
    } else if (!argv[i].startsWith('-')) {
      csvPath = path.resolve(argv[i]);
    }
  }
  return { csvPath, outPath };
}

const { csvPath, outPath } = parseArgs(process.argv.slice(2));
if (!fs.existsSync(csvPath)) {
  console.error(`마스터 CSV를 찾을 수 없습니다: ${csvPath}`);
  process.exit(1);
}

const rawText = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
const table = parseCsv(rawText);
if (table.length < 2) {
  console.error('마스터 CSV에 데이터 행이 없습니다.');
  process.exit(1);
}

const headers = table[0];
const idx = Object.fromEntries(headers.map((h, i) => [h.trim(), i]));

const normalizedRows = [];
const stats = {
  totalRows: 0,
  malformedColumns: 0,
  groupCounts: {},
  weightModes: { numericOk: 0, numericMismatch: 0, flexible: 0, unconfirmed: 0 },
  flags: {
    hasInterpretation: 0,
    hasUnconfirmed: 0,
    hasUnannouncedConvTable: 0,
    isSecondarySource: 0,
    isCarryoverOnly: 0,
    branchCampusRows: 0,
    multiGroupRows: 0,
    unconfirmedGroupRows: 0,
  },
  rawUniversities: new Set(),
  canonicalUniversities: new Set(),
  secondarySourceUnivs: new Set(),
};

for (let i = 1; i < table.length; i++) {
  const row = table[i];
  if (row.length !== headers.length) {
    stats.malformedColumns++;
    continue;
  }
  stats.totalRows++;

  const get = (col) => (row[idx[col]] ?? '').trim();
  const groupCode = normalizeGroupCode(get('그룹'));
  stats.groupCounts[groupCode] = (stats.groupCounts[groupCode] ?? 0) + 1;

  const rawUniv = get('대학명');
  const { canonicalUniversity, campus } = parseUniversityCampus(rawUniv);
  stats.rawUniversities.add(rawUniv);
  stats.canonicalUniversities.add(canonicalUniversity);

  const isBranchCampusRow = groupCode === 'group-K-capital-remaining-campuses';
  if (isBranchCampusRow) stats.flags.branchCampusRows++;

  const admGroup = parseAdmissionGroups(get('모집군'));
  if (admGroup.groups.length > 1) stats.flags.multiGroupRows++;
  if (admGroup.unconfirmedGroup) stats.flags.unconfirmedGroupRows++;

  const weightCheck = classifyWeights(
    get('국어_반영비율'),
    get('수학_반영비율'),
    get('영어_반영비율'),
    get('탐구_반영비율')
  );
  if (weightCheck.mode === 'numeric') {
    if (Math.abs((weightCheck.sum ?? 0) - 100) <= 0.1) stats.weightModes.numericOk++;
    else stats.weightModes.numericMismatch++;
  } else {
    stats.weightModes[weightCheck.mode]++;
  }

  const joined = row.join(' ');
  const hasInterpretation = joined.includes('[해석]');
  const hasUnconfirmed =
    get('국어_반영비율').includes('미확인') ||
    get('반영유형').includes('미확인') ||
    get('가산점_필수과목').includes('미확인') ||
    get('영어환산').includes('미확인') ||
    get('한국사환산').includes('미확인');
  const convStatus = get('변표상태');
  const hasUnannouncedConvTable =
    convStatus.includes('미공지') ||
    convStatus.includes('미발표') ||
    convStatus.includes('미확인');
  const isSecondarySource = joined.includes('2차 출처');
  const isCarryoverOnly =
    get('학과/모집단위').includes('수시 이월') || get('수능외요소').includes('수시 이월');

  if (hasInterpretation) stats.flags.hasInterpretation++;
  if (hasUnconfirmed) stats.flags.hasUnconfirmed++;
  if (hasUnannouncedConvTable) stats.flags.hasUnannouncedConvTable++;
  if (isSecondarySource) {
    stats.flags.isSecondarySource++;
    stats.secondarySourceUnivs.add(rawUniv);
  }
  if (isCarryoverOnly) stats.flags.isCarryoverOnly++;

  normalizedRows.push({
    groupCode,
    rawUniversity: rawUniv,
    canonicalUniversity,
    campus,
    isBranchCampusRow,
    admissionType: get('전형명'),
    groups: admGroup.groups,
    unconfirmedGroup: admGroup.unconfirmedGroup,
    department: get('학과/모집단위'),
    quota: get('모집인원'),
    formulaType: get('반영유형'),
    weightMode: weightCheck.mode,
    weightSum: weightCheck.sum,
    scale: get('환산만점'),
    metric: get('활용지표'),
    inquiryCount: get('탐구과목수'),
    flags: {
      hasInterpretation,
      hasUnconfirmed,
      hasUnannouncedConvTable,
      isSecondarySource,
      isCarryoverOnly,
    },
  });
}

// App dataset cross-check
const appUnivs = DEFAULT_DATASET.universities;
const verifiedUnivIds = new Set(
  DEFAULT_DATASET.departments
    .filter((d) => d.ruleStatus === '2027확정')
    .map((d) => d.universityId)
);
const matchedAppUnivs = appUnivs.filter((u) => {
  const short = u.name.replace(/ ERICA$/, '');
  return (
    stats.rawUniversities.has(u.name) ||
    stats.canonicalUniversities.has(u.name) ||
    stats.canonicalUniversities.has(short) ||
    [...stats.rawUniversities].some((r) => r.startsWith(u.name + '('))
  );
});

const collegesPath = path.resolve('group-N-colleges.csv');
let collegeSummary = null;
if (fs.existsSync(collegesPath)) {
  const cRows = parseCsv(fs.readFileSync(collegesPath, 'utf8').replace(/^\uFEFF/, ''));
  const cUnivs = new Set(cRows.slice(1).map((r) => (r[1] ?? '').trim()).filter(Boolean));
  collegeSummary = { rows: Math.max(0, cRows.length - 1), uniqueColleges: cUnivs.size };
}

console.log('=== 2027 전국대학 마스터 CSV 정규화 감사 ===');
console.log(
  `마스터 행수: ${stats.totalRows}행 (열 오류 ${stats.malformedColumns}건) | 원천 대학명 ${stats.rawUniversities.size}종 → 통합 기준 ${stats.canonicalUniversities.size}개교`
);
console.log(
  `비율 분류: 고정수치(합계100%) ${stats.weightModes.numericOk}행 | 수치불일치 ${stats.weightModes.numericMismatch}행 | 가변형(우수순·A/B형 등) ${stats.weightModes.flexible}행 | 미확인 ${stats.weightModes.unconfirmed}행`
);
console.log(
  `플래그: [해석] ${stats.flags.hasInterpretation}행 | 미확인포함 ${stats.flags.hasUnconfirmed}행 | 변표미공지 ${stats.flags.hasUnannouncedConvTable}행 | 복수군 ${stats.flags.multiGroupRows}행 | 캠퍼스분리(K) ${stats.flags.branchCampusRows}행 | 수시이월전용 ${stats.flags.isCarryoverOnly}행`
);
console.log(
  `2차 출처(공식 PDF 미확보): ${[...stats.secondarySourceUnivs].join(', ') || '없음'}`
);
if (collegeSummary) {
  console.log(
    `전문대학 CSV(group-N-colleges): ${collegeSummary.rows}행 (${collegeSummary.uniqueColleges}개교, 4년제 앱 대상 제외)`
  );
}
console.log(
  `앱 데이터 매칭: 기본 ${appUnivs.length}개교 중 마스터 수록 ${matchedAppUnivs.length}개교 | 앱 2027확정 적용 ${verifiedUnivIds.size}개교 (${DEFAULT_DATASET.departments.filter((d) => d.ruleStatus === '2027확정').length}/${DEFAULT_DATASET.departments.length}개 학과)`
);

if (outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        stats: {
          ...stats,
          rawUniversities: [...stats.rawUniversities],
          canonicalUniversities: [...stats.canonicalUniversities],
          secondarySourceUnivs: [...stats.secondarySourceUnivs],
        },
        collegeSummary,
        rows: normalizedRows,
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`정규화 JSON 저장 완료: ${outPath}`);
}
