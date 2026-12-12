import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseCsv } from '../src/engine/csvAdapter.ts';

const METRO_GROUP_CODES = new Set([
  'group-A-seoul-top',
  'group-B-seoul-others',
  'group-C-capital',
  'group-G-seoul-remaining',
  'group-H-seoul-gyeonggi',
  'group-I-capital-remaining',
  'group-K-capital-remaining-campuses',
]);

function sanitizeMd(str) {
  return String(str ?? '').replace(/~/g, '-');
}

function readCsvTable(filePath) {
  assert.ok(fs.existsSync(filePath), `파일 없음: ${filePath}`);
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const table = parseCsv(raw);
  assert.ok(table.length >= 2, `데이터 행 없음: ${filePath}`);
  const headers = table[0].map((h) => h.trim());
  const rows = table.slice(1);
  for (let i = 0; i < rows.length; i++) {
    assert.equal(
      rows[i].length,
      headers.length,
      `${path.basename(filePath)} ${i + 2}행 열 개수 불일치 (${rows[i].length} != ${headers.length})`
    );
  }
  const col = Object.fromEntries(headers.map((h, i) => [h, i]));
  return { headers, col, rows };
}

const masterDir = path.resolve('data/master');
const rulesTbl = readCsvTable(path.join(masterDir, 'rules.csv'));
const deptsTbl = readCsvTable(path.join(masterDir, 'departments.csv'));
const convTbl = readCsvTable(path.join(masterDir, 'conversion_tables.csv'));

// 1. Validate unique IDs & numeric fields
const ruleIds = new Set();
const allRules = [];
for (const r of rulesTbl.rows) {
  const c = rulesTbl.col;
  const id = r[c.rule_id];
  assert.ok(id && !ruleIds.has(id), `중복/누락 rule_id: ${id}`);
  ruleIds.add(id);

  const scale = r[c.scale];
  if (scale !== '') {
    assert.ok(!Number.isNaN(Number(scale)) && Number(scale) > 0, `유효하지 않은 scale(${id}): ${scale}`);
  }
  for (const wk of ['w_korean', 'w_math', 'w_english', 'w_inquiry', 'w_history']) {
    const val = r[c[wk]];
    if (val !== '') {
      assert.ok(!Number.isNaN(Number(val)) && Number(val) >= 0, `유효하지 않은 ${wk}(${id}): ${val}`);
    }
  }

  allRules.push({
    ruleId: id,
    groupCode: r[c.group_code],
    canonical: r[c.university_name],
    rawUniv: r[c.raw_university_name],
    calcMode: r[c.calc_mode],
    scale,
    rawEng: r[c.raw_english_table],
    rawHist: r[c.raw_history_table],
    convRequired: r[c.conv_table_required],
    convStatus: r[c.conv_table_status],
    sourceTier: r[c.source_tier],
    missing: r[c.missing_fields],
  });
}

const deptIds = new Set();
const groupStats = new Map();
const summaryOnlyUnivsByGroup = new Map();
let numericQuotaCount = 0;
let salvagedScore = 0;
let salvagedPct = 0;
let salvagedComp = 0;
let salvagedAdd = 0;

for (const d of deptsTbl.rows) {
  const c = deptsTbl.col;
  const id = d[c.dept_row_id];
  const fk = d[c.rule_id];
  assert.ok(id && !deptIds.has(id), `중복/누락 dept_row_id: ${id}`);
  deptIds.add(id);
  assert.ok(ruleIds.has(fk), `외래키 불일치(${id}): 없는 rule_id=${fk}`);

  for (const numCol of ['quota', 'cut70_score', 'cut70_percentile_avg', 'competition_rate', 'additional_pass_rank']) {
    const v = d[c[numCol]];
    if (v !== '') {
      assert.ok(!Number.isNaN(Number(v)) && Number(v) >= 0, `숫자 형식 오류(${id}.${numCol}): ${v}`);
    }
  }

  const gCode = d[c.group_code];
  const uName = d[c.university_name];
  const gran = d[c.row_granularity];
  const quota = d[c.quota];
  const carryover = d[c.is_carryover_only];
  const cScore = d[c.cut70_score];
  const cPct = d[c.cut70_percentile_avg];
  const comp = d[c.competition_rate];
  const add = d[c.additional_pass_rank];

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

const convIds = new Set();
const convUnivRows = [];
for (const cv of convTbl.rows) {
  const c = convTbl.col;
  const id = cv[c.conv_table_id];
  assert.ok(id && !convIds.has(id), `중복/누락 conv_table_id: ${id}`);
  convIds.add(id);
  const aj = cv[c.anchors_json];
  if (aj) {
    JSON.parse(aj);
  }
  if (cv[c.group_code] !== 'baseline') {
    convUnivRows.push({
      groupCode: cv[c.group_code],
      university: cv[c.university_name],
      status: cv[c.status],
      count: cv[c.affected_rule_count],
    });
  }
}

// 2. Regenerate GAP_CHECKLIST.md from current CSVs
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
  if (r.calcMode === 'unconfirmed' || r.calcMode === 'mismatch' || r.missing.includes('한국사비율추정')) {
    weightIssueRules.push(r);
  }
  if (r.rawEng.includes('미확인') || r.missing.includes('영어환산미확인')) {
    const prev = engMissingUnivs.get(r.canonical) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    engMissingUnivs.set(r.canonical, prev);
  }
  if (!r.scale) {
    const prev = scaleMissingUnivs.get(r.canonical) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    scaleMissingUnivs.set(r.canonical, prev);
  }
  if (r.rawHist.includes('미확인') || r.missing.includes('한국사환산미확인')) {
    const prev = histMissingUnivs.get(r.canonical) ?? { group: r.groupCode, tag, count: 0 };
    prev.count++;
    histMissingUnivs.set(r.canonical, prev);
  }
}

const mdLines = [
  '# 2027 정시 표준 데이터셋(3-테이블) 결손 점검 체크리스트',
  '',
  '현재 [rules.csv](file:///c:/Users/jared/Desktop/college_go/data/master/rules.csv), [departments.csv](file:///c:/Users/jared/Desktop/college_go/data/master/departments.csv), [conversion_tables.csv](file:///c:/Users/jared/Desktop/college_go/data/master/conversion_tables.csv) 기준 실시간 검증·집계 결과입니다.',
  '',
  '## 1. 전체 현황 요약',
  `- **공식 테이블 (\`rules.csv\`)**: **${rulesTbl.rows.length}개** 고유 환산 규칙 (고정비율 ${allRules.filter((r) => r.calcMode === 'fixed').length} · 가변형 ${allRules.filter((r) => r.calcMode === 'flexible').length} · 미확인 ${allRules.filter((r) => r.calcMode === 'unconfirmed').length} · 합계불일치 ${allRules.filter((r) => r.calcMode === 'mismatch').length})`,
  `- **학과·입결 테이블 (\`departments.csv\`)**: **${deptsTbl.rows.length}행** (학과단위 ${deptsTbl.rows.filter((d) => d[deptsTbl.col.row_granularity] === '학과단위').length}행 · 계열요약 ${deptsTbl.rows.filter((d) => d[deptsTbl.col.row_granularity] === '계열요약').length}행 · 숫자 모집인원 확보 ${numericQuotaCount}행)`,
  `- **확보된 입결**: 환산점수 70%컷 **${salvagedScore}건** · 평균백분위 70%컷 **${salvagedPct}건** · 경쟁률 **${salvagedComp}건** · 충원인원 **${salvagedAdd}건**`,
  `- **변환표준점수 테이블 (\`conversion_tables.csv\`)**: 기본 참고표 3개 + 대학별 관리 대상 **${convUnivRows.length}개교** (미공지/미확인 ${convUnivRows.filter((u) => u.status !== '공지완료').length}개교 · 공지완료 ${convUnivRows.filter((u) => u.status === '공지완료').length}개교)`,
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
    const reason = r.missing.includes('한국사비율추정')
      ? '한국사 비율 반영 여부 확인 필요'
      : r.calcMode === 'mismatch'
        ? '4영역 합계 100% 불일치'
        : '비율 미확인';
    return `  - \`${r.ruleId}\` (${METRO_GROUP_CODES.has(r.groupCode) ? '수도권' : '비수도권'} · ${sanitizeMd(r.rawUniv)}): ${reason}`;
  }),
  ...(weightIssueRules.length > 30 ? [`  - 외 ${weightIssueRules.length - 30}개 규칙 (\`rules.csv\`에서 calc_mode/missing_fields 필터 확인)`] : []),
  '',
  `- **영어환산표 미확인 (${engMissingUnivs.size}개교)**: ${[...engMissingUnivs.entries()].map(([u, info]) => `${sanitizeMd(u)}(${info.tag})`).join(', ')}`,
  `- **환산만점(\`scale\`) 미확인 (${scaleMissingUnivs.size}개교)**: ${[...scaleMissingUnivs.entries()].map(([u, info]) => `${sanitizeMd(u)}(${info.tag})`).join(', ')}`,
  `- **한국사환산 미확인 (${histMissingUnivs.size}개교, 수도권 우선)**: ${[...histMissingUnivs.entries()].filter(([, v]) => v.tag === '수도권').map(([u]) => sanitizeMd(u)).join(', ') || '없음'} (외 비수도권 ${[...histMissingUnivs.entries()].filter(([, v]) => v.tag !== '수도권').length}개교)`,
  '',
  '## P2. 계열 요약행 → 학과별 전수표 분리 필요 대학 (`departments.csv`)',
  '',
  ...[...summaryOnlyUnivsByGroup.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([g, uSet]) => `- **\`${g}\` (${uSet.size}개교)**: ${[...uSet].map(sanitizeMd).join(', ')}`),
  '',
  '## P3. 그룹별 학과 정원·전년도 70%컷 보강 현황 (`departments.csv`)',
  '',
  '| 그룹 | 전체 행 | 학과단위 | 계열요약 | 숫자정원 | 입결숫자확보 | 입결확보율 |',
  '| :--- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...[...groupStats.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([g, s]) => {
      const pct = s.total > 0 ? ((s.hasCut / s.total) * 100).toFixed(1) : '0.0';
      return `| \`${g}\` | ${s.total} | ${s.deptRows} | ${s.summaryRows} | ${s.hasQuota} | ${s.hasCut} | ${pct}% |`;
    }),
  '',
  '## P4. 탐구 변환표준점수 현황 (`conversion_tables.csv`)',
  '',
  ...convUnivRows.map(
    (u) => `- \`${u.groupCode}\` **${sanitizeMd(u.university)}** [${u.status}] (관련 규칙 ${u.count}개)`
  ),
  '',
];

fs.writeFileSync(path.join(masterDir, 'GAP_CHECKLIST.md'), mdLines.join('\n'), 'utf8');

console.log('=== 표준 마스터 3-테이블 검증 통과 ===');
console.log(
  `rules=${rulesTbl.rows.length} | departments=${deptsTbl.rows.length} (학과단위 ${deptsTbl.rows.filter((d) => d[deptsTbl.col.row_granularity] === '학과단위').length}) | conversion_tables=${convTbl.rows.length}`
);
console.log(
  `2차출처=${secondaryUnivs.size}교 | 영어미확인=${engMissingUnivs.size}교 | 만점미확인=${scaleMissingUnivs.size}교 | 한국사미확인=${histMissingUnivs.size}교 | 입결=${salvagedScore}점수/${salvagedPct}백분위`
);
