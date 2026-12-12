import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONVERSION_TABLES } from '../src/data/conversionTables.ts';
import { parseCsv } from '../src/engine/csvAdapter.ts';

const GROUP_CODE_MAP = {
  '그룹 G — 서울 잔여': 'group-G-seoul-remaining',
  '그룹 H — 서울·경기': 'group-H-seoul-gyeonggi',
  '그룹 I — 수도권 잔여': 'group-I-capital-remaining',
  '그룹 J — 지방 국립대 잔여': 'group-J-regional-national',
};

const METRO_GROUP_CODES = new Set([
  'group-A-seoul-top',
  'group-B-seoul-others',
  'group-C-capital',
  'group-G-seoul-remaining',
  'group-H-seoul-gyeonggi',
  'group-I-capital-remaining',
  'group-K-capital-remaining-campuses',
]);

const ANCHOR_PERCENTILES = [100, 99, 97, 95, 93, 90, 85, 80, 70, 50, 30, 0];

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeUtf8BomCsv(filePath, headers, rows) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((_, i) => escapeCsvCell(row[i] ?? '')).join(','));
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, '\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
}

function normalizeGroupCode(raw) {
  const t = (raw ?? '').trim();
  return GROUP_CODE_MAP[t] ?? t;
}

function parseUniversityCampus(rawName) {
  const name = (rawName ?? '').trim();
  if (name.endsWith(' ERICA')) {
    return { canonical: '한양대학교 ERICA', campus: 'ERICA' };
  }
  const m = name.match(/^(.+?)\(([^)]+)\)$/);
  if (m) {
    return { canonical: m[1].trim(), campus: m[2].trim() };
  }
  return { canonical: name, campus: '' };
}

function parseAdmissionGroups(raw) {
  const t = (raw ?? '').trim();
  if (!t || t.includes('미확인')) {
    return '미확인';
  }
  const found = ['가', '나', '다'].filter((g) => t.includes(g));
  return found.length > 0 ? found.join('|') : '미확인';
}

function parseNumericWeight(raw) {
  const t = (raw ?? '').trim();
  if (!t || t === '-' || t === '미반영') return 0;
  const cleaned = t.replace(/%$/, '').trim();
  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    return Number(cleaned);
  }
  return null;
}

function parseWeights(kor, math, eng, inq, histText) {
  const raws = [kor, math, eng, inq].map((v) => (v ?? '').trim());
  if (raws.some((r) => r.includes('미확인'))) {
    return {
      calcMode: 'unconfirmed',
      wKor: '',
      wMath: '',
      wEng: '',
      wInq: '',
      wHist: '',
      histRatioGuessed: false,
    };
  }
  const nums = raws.map(parseNumericWeight);
  if (nums.every((n) => n !== null)) {
    const [k, m, e, i] = nums;
    const sum = round2(k + m + e + i);
    if (Math.abs(sum - 100) <= 0.15) {
      return {
        calcMode: 'fixed',
        wKor: String(k),
        wMath: String(m),
        wEng: String(e),
        wInq: String(i),
        wHist: '',
        histRatioGuessed: false,
      };
    }
    const diff = round2(100 - sum);
    const hasHistRatioHint =
      (histText ?? '').includes('%') || (histText ?? '').includes('비율');
    if (diff > 0 && diff <= 10 && Number.isInteger(diff)) {
      return {
        calcMode: 'fixed',
        wKor: String(k),
        wMath: String(m),
        wEng: String(e),
        wInq: String(i),
        wHist: String(diff),
        histRatioGuessed: !hasHistRatioHint,
      };
    }
    return {
      calcMode: 'mismatch',
      wKor: String(k),
      wMath: String(m),
      wEng: String(e),
      wInq: String(i),
      wHist: '',
      histRatioGuessed: false,
    };
  }
  return {
    calcMode: 'flexible',
    wKor: '',
    wMath: '',
    wEng: '',
    wInq: '',
    wHist: '',
    histRatioGuessed: false,
  };
}

function parseScale(raw) {
  const t = (raw ?? '').trim();
  if (!t || t.includes('미확인')) return '';
  const large = t.match(/총점\s*(\d{3,4})\s*점/) ?? t.match(/(\d{3,4})\s*점/);
  if (large) return large[1];
  const m = t.match(/^(\d+(?:\.\d+)?)\s*점/);
  return m ? m[1] : '';
}

function classifyMetric(raw) {
  const t = (raw ?? '').trim();
  if (!t || t.includes('미확인')) return 'unconfirmed';
  if (t.includes('변환표준') || t.includes('변환점수') || t.includes('자체변환')) {
    return 'convertedStdScore';
  }
  if (t.includes('표준점수') && t.includes('백분위')) return 'mixed';
  if (t.includes('표준점수')) return 'stdScore';
  if (t.includes('백분위')) return 'percentile';
  if (t.includes('등급')) return 'grade';
  return 'mixed';
}

function parseInquiryCount(raw) {
  const t = (raw ?? '').trim();
  if (t.includes('1과목') || t.includes('상위 1') || t.includes('택1')) return '1';
  if (t.includes('2과목') || t.includes('택2')) return '2';
  return '';
}

function classifyConvTable(rawConv, rawMetric) {
  const c = (rawConv ?? '').trim();
  const m = (rawMetric ?? '').trim();
  if (c.startsWith('불필요')) return { required: 'N', status: '불필요' };
  if (c.includes('미공지') || c.includes('미발표')) return { required: 'Y', status: '미공지' };
  if ((c.includes('공지') || c.includes('확정')) && !c.includes('미공지')) {
    return { required: 'Y', status: '공지완료' };
  }
  if (m.includes('변환')) return { required: 'Y', status: '미공지' };
  if (c.includes('미확인')) return { required: 'CHECK', status: '미확인' };
  return { required: 'N', status: '불필요' };
}

function salvageCut70(rawCut) {
  const t = (rawCut ?? '').trim();
  if (
    !t ||
    /^(미확인|미제공|없음|미기재|미수록)/.test(t)
  ) {
    return { cut70Score: '', cut70PctAvg: '', competitionRate: '', additionalPassRank: '' };
  }
  let cut70Score = '';
  const scoreMatch =
    t.match(/환산점수[^0-9]{0,20}(\d{2,4}(?:\.\d+)?)\s*점/) ??
    t.match(/70%컷[^0-9]{0,15}(\d{3,4}(?:\.\d+)?)\s*점/);
  if (scoreMatch) cut70Score = scoreMatch[1];

  let cut70PctAvg = '';
  const avgPctMatch = t.match(/평균\s*백분위[^0-9]{0,12}(\d{2}(?:\.\d+)?)/);
  if (avgPctMatch) {
    cut70PctAvg = avgPctMatch[1];
  } else {
    const sumPctMatch = t.match(/백분위\s*합[^0-9]{0,15}(\d{3}(?:\.\d+)?)/);
    if (sumPctMatch) {
      cut70PctAvg = String(round2(Number(sumPctMatch[1]) / 3));
    }
  }

  const compMatch = t.match(/경쟁률\s*(\d+(?:\.\d+)?)\s*:\s*1/);
  const addMatch =
    t.match(/충원\s*(\d+)\s*명/) ?? t.match(/예비\s*(?:번호\s*)?#?(\d+)/);

  return {
    cut70Score,
    cut70PctAvg,
    competitionRate: compMatch ? compMatch[1] : '',
    additionalPassRank: addMatch ? addMatch[1] : '',
  };
}

function detectRowGranularity(deptName, univRowCount) {
  const d = (deptName ?? '').trim();
  if (
    /전\s*모집단위|전체|계열\(|인문계열|자연계열|인문계\b|자연계\b|공통\(|일반\(우수|상위\s*\d개/.test(
      d
    ) ||
    (univRowCount <= 4 &&
      d.includes('·') &&
      !d.endsWith('과') &&
      !d.endsWith('학부') &&
      !d.endsWith('전공'))
  ) {
    return '계열요약';
  }
  return '학과단위';
}

function parseQuota(rawQuota) {
  const t = (rawQuota ?? '').trim();
  const m = t.match(/^(\d+)\s*명?$/);
  return m ? m[1] : '';
}

function sanitizeMd(str) {
  return String(str ?? '').replace(/~/g, '-');
}

// 1. Read master CSV
const masterPath = path.resolve('2027-정시-전국대학-마스터.csv');
if (!fs.existsSync(masterPath)) {
  console.error(`마스터 CSV를 찾을 수 없습니다: ${masterPath}`);
  process.exit(1);
}

const rawText = fs.readFileSync(masterPath, 'utf8').replace(/^\uFEFF/, '');
const parsed = parseCsv(rawText);
if (parsed.length < 2) {
  console.error('마스터 CSV에 데이터 행이 없습니다.');
  process.exit(1);
}

const headers = parsed[0].map((h) => h.trim());
const col = Object.fromEntries(headers.map((h, i) => [h, i]));
const inputRows = parsed.slice(1);

// Count rows per raw university for granularity heuristic
const univRowCounts = new Map();
for (const r of inputRows) {
  const u = (r[col['대학명']] ?? '').trim();
  univRowCounts.set(u, (univRowCounts.get(u) ?? 0) + 1);
}

// 2. Deduplicate rules + build normalized departments
const RULES_HEADERS = [
  'rule_id',
  'group_code',
  'university_name',
  'campus',
  'raw_university_name',
  'admission_type',
  'formula_type',
  'calc_mode',
  'w_korean',
  'w_math',
  'w_english',
  'w_inquiry',
  'w_history',
  'raw_weights',
  'scale',
  'raw_scale',
  'metric_type',
  'raw_metric',
  'inquiry_count',
  'raw_inquiry_count',
  'raw_bonuses_eligibility',
  'raw_english_table',
  'raw_history_table',
  'conv_table_required',
  'conv_table_status',
  'source_tier',
  'missing_fields',
  'source_url',
  'pdf_page',
  'checked_date',
];

const DEPTS_HEADERS = [
  'dept_row_id',
  'rule_id',
  'group_code',
  'university_name',
  'campus',
  'admission_type',
  'admission_groups',
  'row_granularity',
  'department_name',
  'quota',
  'raw_quota',
  'non_csat_factor',
  'is_carryover_only',
  'prev_year',
  'cut70_score',
  'cut70_percentile_avg',
  'competition_rate',
  'additional_pass_rank',
  'raw_cut70_note',
  'data_status',
];

const CONV_HEADERS = [
  'conv_table_id',
  'university_name',
  'group_code',
  'status',
  'affected_rule_count',
  'raw_conv_note',
  'fallback_table_id',
  'anchors_json',
  'source_url',
];

const ruleMap = new Map();
const ruleRows = [];
const deptRows = [];
const convUnivMap = new Map();

for (let i = 0; i < inputRows.length; i++) {
  const r = inputRows[i];
  const get = (k) => (r[col[k]] ?? '').trim();

  const groupCode = normalizeGroupCode(get('그룹'));
  const rawUniv = get('대학명');
  const { canonical, campus } = parseUniversityCampus(rawUniv);
  const admissionType = get('전형명');
  const formulaType = get('반영유형');
  const rawW = [
    get('국어_반영비율'),
    get('수학_반영비율'),
    get('영어_반영비율'),
    get('탐구_반영비율'),
  ].join(' / ');
  const rawScale = get('환산만점');
  const rawMetric = get('활용지표');
  const rawInqCount = get('탐구과목수');
  const rawBonuses = get('가산점_필수과목');
  const rawEng = get('영어환산');
  const rawHist = get('한국사환산');
  const rawConv = get('변표상태');
  const rawNonCsat = get('수능외요소');
  const sourceUrl = get('출처URL');
  const pdfPage = get('요강PDF_페이지');
  const checkedDate = get('확인날짜');

  const sig = [
    rawUniv,
    admissionType,
    formulaType,
    rawW,
    rawScale,
    rawMetric,
    rawInqCount,
    rawBonuses,
    rawEng,
    rawHist,
  ].join('@@');

  let ruleId;
  if (ruleMap.has(sig)) {
    ruleId = ruleMap.get(sig).ruleId;
  } else {
    ruleId = `R${String(ruleRows.length + 1).padStart(4, '0')}`;
    const weights = parseWeights(
      get('국어_반영비율'),
      get('수학_반영비율'),
      get('영어_반영비율'),
      get('탐구_반영비율'),
      rawHist
    );
    const scale = parseScale(rawScale);
    const metricType = classifyMetric(rawMetric);
    const inqCount = parseInquiryCount(rawInqCount);
    const conv = classifyConvTable(rawConv, rawMetric);

    const joined = r.join(' ');
    const isSecondary = joined.includes('2차 출처') || joined.includes('2차 정리');
    const hasInterp = joined.includes('[해석]');
    const sourceTier = isSecondary ? '2차출처' : hasInterp ? '해석포함' : '공식요강';

    const missing = [];
    if (weights.calcMode === 'unconfirmed') missing.push('비율미확인');
    if (weights.calcMode === 'mismatch') missing.push('비율합계불일치');
    if (weights.histRatioGuessed) missing.push(`한국사비율추정(${weights.wHist}%)`);
    if (!scale) missing.push('만점미확인');
    if (metricType === 'unconfirmed') missing.push('지표미확인');
    if (!inqCount && !rawInqCount.includes('미반영')) missing.push('탐구수미확인');
    if (rawBonuses.includes('미확인')) missing.push('가산점미확인');
    if (rawEng.includes('미확인')) missing.push('영어환산미확인');
    if (rawHist.includes('미확인')) missing.push('한국사환산미확인');
    if (conv.status === '미공지' || conv.status === '미확인') missing.push('변표미공지');
    if (isSecondary) missing.push('2차출처');
    if (hasInterp) missing.push('해석포함');

    const ruleEntry = {
      ruleId,
      groupCode,
      canonical,
      campus,
      rawUniv,
      calcMode: weights.calcMode,
      histRatioGuessed: weights.histRatioGuessed,
      wHist: weights.wHist,
      scale,
      metricType,
      rawEng,
      rawHist,
      convRequired: conv.required,
      convStatus: conv.status,
      rawConv,
      sourceTier,
      missing,
      sourceUrl,
    };
    ruleMap.set(sig, ruleEntry);

    ruleRows.push([
      ruleId,
      groupCode,
      canonical,
      campus,
      rawUniv,
      admissionType,
      formulaType,
      weights.calcMode,
      weights.wKor,
      weights.wMath,
      weights.wEng,
      weights.wInq,
      weights.wHist,
      rawW,
      scale,
      rawScale,
      metricType,
      rawMetric,
      inqCount,
      rawInqCount,
      rawBonuses,
      rawEng,
      rawHist,
      conv.required,
      conv.status,
      sourceTier,
      missing.join('; '),
      sourceUrl,
      pdfPage,
      checkedDate,
    ]);

    if (conv.required === 'Y' || conv.required === 'CHECK') {
      const existing = convUnivMap.get(canonical);
      if (existing) {
        existing.count++;
        if (conv.status === '미공지') existing.status = '미공지';
      } else {
        convUnivMap.set(canonical, {
          university: canonical,
          groupCode,
          status: conv.status,
          count: 1,
          rawNote: rawConv,
          sourceUrl,
        });
      }
    }
  }

  // Department row
  const deptName = get('학과/모집단위');
  const rawQuota = get('모집인원');
  const rawCut = get('전년도70%컷');
  const admGroups = parseAdmissionGroups(get('모집군'));
  const granularity = detectRowGranularity(deptName, univRowCounts.get(rawUniv) ?? 1);
  const carryover =
    deptName.includes('수시 이월') || rawNonCsat.includes('수시 이월') ? 'Y' : 'N';
  const cut = salvageCut70(rawCut);
  const dataStatus =
    carryover === 'Y'
      ? '수시이월전용'
      : cut.cut70Score || cut.cut70PctAvg
        ? '입결일부확보'
        : '입결미확인';

  deptRows.push([
    `D${String(i + 1).padStart(4, '0')}`,
    ruleId,
    groupCode,
    canonical,
    campus,
    admissionType,
    admGroups,
    granularity,
    deptName,
    parseQuota(rawQuota),
    rawQuota,
    rawNonCsat,
    carryover,
    '2026',
    cut.cut70Score,
    cut.cut70PctAvg,
    cut.competitionRate,
    cut.additionalPassRank,
    rawCut,
    dataStatus,
  ]);
}

// 3. Conversion tables CSV
const convRows = [];
for (const t of DEFAULT_CONVERSION_TABLES) {
  const anchors = {};
  for (const p of ANCHOR_PERCENTILES) {
    if (t.points[p] !== undefined) anchors[p] = t.points[p];
  }
  convRows.push([
    t.id,
    t.label,
    'baseline',
    '참고추정',
    '',
    '앱 기본 내장 기준 변표(대학별 공지 전 대체용)',
    '',
    JSON.stringify(anchors),
    '',
  ]);
}

const sortedConvUnivs = [...convUnivMap.values()].sort(
  (a, b) => a.groupCode.localeCompare(b.groupCode) || a.university.localeCompare(b.university)
);
sortedConvUnivs.forEach((item, idx) => {
  const fallback =
    item.university === '서울대학교' ||
    item.university === '연세대학교' ||
    item.university === '고려대학교'
      ? 'conv-sky-nat'
      : 'conv-major-integrated';
  convRows.push([
    `conv-u${String(idx + 1).padStart(3, '0')}`,
    item.university,
    item.groupCode,
    item.status,
    String(item.count),
    item.rawNote,
    fallback,
    '',
    item.sourceUrl,
  ]);
});

const outDir = path.resolve('data/master');
const rulesPath = path.join(outDir, 'rules.csv');
const deptsPath = path.join(outDir, 'departments.csv');
const convPath = path.join(outDir, 'conversion_tables.csv');
const checklistPath = path.join(outDir, 'GAP_CHECKLIST.md');

writeUtf8BomCsv(rulesPath, RULES_HEADERS, ruleRows);
writeUtf8BomCsv(deptsPath, DEPTS_HEADERS, deptRows);
writeUtf8BomCsv(convPath, CONV_HEADERS, convRows);

// 4. Build GAP_CHECKLIST.md
const allRules = [...ruleMap.values()];
const secondaryUnivs = new Map();
const weightIssueRules = [];
const engMissingUnivs = new Map();
const scaleMissingUnivs = new Map();
const histMissingUnivs = new Map();

for (const r of allRules) {
  const isMetro = METRO_GROUP_CODES.has(r.groupCode);
  const tag = isMetro ? '수도권' : '비수도권';
  if (r.sourceTier === '2차출처') {
    const prev = secondaryUnivs.get(r.rawUniv) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    secondaryUnivs.set(r.rawUniv, prev);
  }
  if (r.calcMode === 'unconfirmed' || r.calcMode === 'mismatch' || r.histRatioGuessed) {
    weightIssueRules.push(r);
  }
  if (r.rawEng.includes('미확인')) {
    const prev = engMissingUnivs.get(r.canonical) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    engMissingUnivs.set(r.canonical, prev);
  }
  if (!r.scale) {
    const prev = scaleMissingUnivs.get(r.canonical) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    scaleMissingUnivs.set(r.canonical, prev);
  }
  if (r.rawHist.includes('미확인')) {
    const prev = histMissingUnivs.get(r.canonical) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    histMissingUnivs.set(r.canonical, prev);
  }
}

// Group coverage stats for P2 & P3
const groupStats = new Map();
const summaryOnlyUnivsByGroup = new Map();
let salvagedScore = 0;
let salvagedPct = 0;
let salvagedComp = 0;
let salvagedAdd = 0;
let numericQuotaCount = 0;

for (const d of deptRows) {
  const [, , gCode, uName, , , , gran, , quota, , , carryover, , cScore, cPct, comp, add] = d;
  if (quota) numericQuotaCount++;
  if (cScore) salvagedScore++;
  if (cPct) salvagedPct++;
  if (comp) salvagedComp++;
  if (add) salvagedAdd++;

  const gs = groupStats.get(gCode) ?? {
    total: 0,
    summaryRows: 0,
    deptRows: 0,
    hasCut: 0,
    hasQuota: 0,
  };
  gs.total++;
  if (gran === '계열요약') gs.summaryRows++;
  else gs.deptRows++;
  if (cScore || cPct) gs.hasCut++;
  if (quota) gs.hasQuota++;
  groupStats.set(gCode, gs);

  if (gran === '계열요약' && carryover === 'N') {
    const set = summaryOnlyUnivsByGroup.get(gCode) ?? new Set();
    set.add(uName);
    summaryOnlyUnivsByGroup.set(gCode, set);
  }
}

const mdLines = [
  '# 2027 정시 표준 데이터셋(3-테이블) 결손 점검 체크리스트',
  '',
  '원본 `2027-정시-전국대학-마스터.csv`를 [rules.csv](file:///c:/Users/jared/Desktop/college_go/data/master/rules.csv), [departments.csv](file:///c:/Users/jared/Desktop/college_go/data/master/departments.csv), [conversion_tables.csv](file:///c:/Users/jared/Desktop/college_go/data/master/conversion_tables.csv) 3종으로 분리·정규화한 결과입니다.',
  '',
  '## 1. 전체 추출 요약',
  `- **공식 테이블 (` + '`rules.csv`' + `)**: **${ruleRows.length}개** 고유 환산 규칙 (고정비율 ${allRules.filter((r) => r.calcMode === 'fixed').length} · 가변형 ${allRules.filter((r) => r.calcMode === 'flexible').length} · 미확인 ${allRules.filter((r) => r.calcMode === 'unconfirmed').length} · 합계불일치 ${allRules.filter((r) => r.calcMode === 'mismatch').length})`,
  `- **학과·입결 테이블 (` + '`departments.csv`' + `)**: **${deptRows.length}행** (학과단위 ${deptRows.filter((d) => d[7] === '학과단위').length}행 · 계열요약 ${deptRows.filter((d) => d[7] === '계열요약').length}행 · 숫자 모집인원 확보 ${numericQuotaCount}행)`,
  `- **자동 추출된 기존 입결**: 환산점수 70%컷 **${salvagedScore}건** · 평균백분위 70%컷 **${salvagedPct}건** · 경쟁률 **${salvagedComp}건** · 충원인원 **${salvagedAdd}건**`,
  `- **변환표준점수 테이블 (` + '`conversion_tables.csv`' + `)**: 기본 참고표 3개 + 대학별 관리 대상 **${sortedConvUnivs.length}개교** (미공지 ${sortedConvUnivs.filter((u) => u.status === '미공지').length}개교)`,
  '',
  '---',
  '',
  '## P0. 공식 요강 PDF 원문 대조 필요 (2차 출처 포함 대학)',
  `총 **${secondaryUnivs.size}개교**의 일부 또는 전체 규칙에 2차 출처 표기가 있습니다.`,
  '',
  '| 구분 | 그룹 | 원천 대학명 | 해당 규칙 수 |',
  '| :--- | :--- | :--- | ---: |',
  ...[...secondaryUnivs.entries()]
    .sort((a, b) => a[1].tag.localeCompare(b[1].tag) || a[1].group.localeCompare(b[1].group))
    .map(([u, info]) => `| ${info.tag} | \`${info.group}\` | ${sanitizeMd(u)} | ${info.count} |`),
  '',
  '## P1. 환산식 빈칸 보강 대상 (`rules.csv`)',
  `- **반영비율 미확인/합계불일치/한국사비율추정 (${weightIssueRules.length}개 규칙)**:`,
  ...weightIssueRules.slice(0, 30).map((r) => {
    const reason =
      r.histRatioGuessed
        ? `한국사 ${r.wHist}% 비율 반영 여부 확인 필요`
        : r.calcMode === 'mismatch'
          ? '4영역 합계 100% 불일치'
          : '비율 미확인';
    return `  - \`${r.ruleId}\` (${METRO_GROUP_CODES.has(r.groupCode) ? '수도권' : '비수도권'} · ${sanitizeMd(r.rawUniv)}): ${reason}`;
  }),
  ...(weightIssueRules.length > 30 ? [`  - 외 ${weightIssueRules.length - 30}개 규칙 (` + '`rules.csv`' + `에서 calc_mode/missing_fields 필터 확인)`] : []),
  '',
  `- **영어환산표 미확인 (${engMissingUnivs.size}개교)**: ${[...engMissingUnivs.entries()].map(([u, info]) => `${sanitizeMd(u)}(${info.tag})`).join(', ')}`,
  `- **환산만점(` + '`scale`' + `) 미확인 (${scaleMissingUnivs.size}개교)**: ${[...scaleMissingUnivs.entries()].map(([u, info]) => `${sanitizeMd(u)}(${info.tag})`).join(', ')}`,
  `- **한국사환산 미확인 (${histMissingUnivs.size}개교, 수도권 우선)**: ${[...histMissingUnivs.entries()].filter(([, v]) => v.tag === '수도권').map(([u]) => sanitizeMd(u)).join(', ') || '없음'} (외 비수도권 ${[...histMissingUnivs.entries()].filter(([, v]) => v.tag !== '수도권').length}개교)`,
  '',
  '## P2. 계열 요약행 → 학과별 전수표 분리 필요 대학 (`departments.csv`)',
  '`row_granularity = 계열요약` 행이 있는 대학들은 학과별 모집인원 및 입결을 붙이려면 요강 내 학과별 모집단위 표를 펼쳐야 합니다.',
  '',
  ...[...summaryOnlyUnivsByGroup.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([g, uSet]) => `- **\`${g}\` (${uSet.size}개교)**: ${[...uSet].map(sanitizeMd).join(', ')}`),
  '',
  '## P3. 그룹별 학과 정원·전년도 70%컷 보강 현황 (`departments.csv`)',
  '',
  '| 그룹 | 전체 행 | 학과단위 | 계열요약 | 숫자정원 | 입결숫자추출 | 입결확보율 |',
  '| :--- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...[...groupStats.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([g, s]) => {
      const pct = s.total > 0 ? ((s.hasCut / s.total) * 100).toFixed(1) : '0.0';
      return `| \`${g}\` | ${s.total} | ${s.deptRows} | ${s.summaryRows} | ${s.hasQuota} | ${s.hasCut} | ${pct}% |`;
    }),
  '',
  '## P4. 탐구 변환표준점수 대기 대학 (`conversion_tables.csv`)',
  `총 **${sortedConvUnivs.length}개교**가 변표 반영 대상이며, 아래 목록 중 아직 공지 전인 대학은 입학처 발표 시 \`anchors_json\`과 \`status\`를 갱신하면 됩니다.`,
  '',
  ...sortedConvUnivs.map(
    (u) => `- \`${u.groupCode}\` **${sanitizeMd(u.university)}** [${u.status}] (관련 규칙 ${u.count}개)`
  ),
  '',
  '---',
  '',
  '## 엑셀·CSV 편집 규칙 (작업 전 필독)',
  '1. **`rule_id`, `dept_row_id`, `conv_table_id` ID 컬럼은 절대 변경·삭제하지 마세요.**',
  '2. 엑셀 저장 시 반드시 **CSV UTF-8 (쉼표로 분리)** 형식을 유지하세요.',
  '3. `w_korean`·`scale`·`quota`·`cut70_score`·`cut70_percentile_avg`·`competition_rate`·`additional_pass_rank` 같은 숫자 컬럼에는 `명`, `점`, `%` 단위 없이 순수 숫자만 입력하고, 참고 설명은 `raw_*` 컬럼에 두세요.',
  '4. 보강 후에는 `npm run validate:data` / `npm test`로 무결성을 다시 확인한 뒤 3단계(CSV → 앱 자동 생성 연결)로 진행하면 됩니다.',
  '',
];

fs.writeFileSync(checklistPath, mdLines.join('\n'), 'utf8');

// 5. Built-in Self-Verification
const readRules = parseCsv(fs.readFileSync(rulesPath, 'utf8').replace(/^\uFEFF/, ''));
const readDepts = parseCsv(fs.readFileSync(deptsPath, 'utf8').replace(/^\uFEFF/, ''));
const readConv = parseCsv(fs.readFileSync(convPath, 'utf8').replace(/^\uFEFF/, ''));

assert.equal(readRules.length - 1, ruleRows.length, 'rules.csv row count mismatch');
assert.equal(readDepts.length - 1, inputRows.length, 'departments.csv row count mismatch');
assert.equal(readConv.length - 1, convRows.length, 'conversion_tables.csv row count mismatch');

for (let i = 0; i < readRules.length; i++) {
  assert.equal(readRules[i].length, RULES_HEADERS.length, `rules.csv col mismatch at row ${i}`);
}
for (let i = 0; i < readDepts.length; i++) {
  assert.equal(readDepts[i].length, DEPTS_HEADERS.length, `departments.csv col mismatch at row ${i}`);
}
for (let i = 0; i < readConv.length; i++) {
  assert.equal(readConv[i].length, CONV_HEADERS.length, `conversion_tables.csv col mismatch at row ${i}`);
}

const ruleIdSet = new Set(readRules.slice(1).map((r) => r[0]));
for (let i = 1; i < readDepts.length; i++) {
  assert.ok(ruleIdSet.has(readDepts[i][1]), `Dangling rule_id ${readDepts[i][1]} at row ${i}`);
}

console.log('=== 3-테이블 표준 CSV 추출 및 자가 검증 완료 ===');
console.log(`- rules.csv: ${ruleRows.length}개 규칙 (${RULES_HEADERS.length}열)`);
console.log(`- departments.csv: ${deptRows.length}개 행 (${DEPTS_HEADERS.length}열) | 숫자정원 ${numericQuotaCount} | 자동추출 입결(점수 ${salvagedScore} / 백분위 ${salvagedPct})`);
console.log(`- conversion_tables.csv: ${convRows.length}개 행 (${CONV_HEADERS.length}열)`);
console.log(`- GAP_CHECKLIST.md 생성 완료 (FK 무결성 및 CSV 왕복 파싱 100% 통과)`);
