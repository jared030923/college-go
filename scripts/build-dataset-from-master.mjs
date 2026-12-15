import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_EXAM_STATS, SCORE_PRESETS } from '../src/data/examStats.ts';
import { DEFAULT_UNIVERSITIES } from '../src/data/universities.ts';
import { parseCsv } from '../src/engine/csvAdapter.ts';
import { predictAll } from '../src/engine/predictor.ts';
import { validateDataset } from '../src/engine/validator.ts';

const MASTER_DIR = path.resolve('data/master');
const OUT_DIR = path.resolve('src/data/generated');
const OUT_FILE = path.join(OUT_DIR, 'masterDataset.json');
const PUBLIC_OUT_DIR = path.resolve('public/data');
const PUBLIC_OUT_FILE = path.join(PUBLIC_OUT_DIR, 'masterDataset.json');

function readCsvTable(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const table = parseCsv(raw);
  const headers = table[0].map((h) => h.trim());
  const col = Object.fromEntries(headers.map((h, i) => [h, i]));
  const rows = table.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (r[i] ?? '').trim();
    });
    return obj;
  });
  return { headers, col, rows };
}

function normalizeAnchors(anchors) {
  if (!anchors) return [];
  if (Array.isArray(anchors)) {
    return anchors.map((pair) => [Number(pair[0]), Number(pair[1])]).filter(([p, v]) => Number.isFinite(p) && Number.isFinite(v));
  }
  if (typeof anchors === 'object') {
    return Object.entries(anchors)
      .map(([k, v]) => [Number(k), Number(v)])
      .filter(([p, v]) => Number.isFinite(p) && Number.isFinite(v));
  }
  return [];
}

function buildLinearTable(rawAnchors) {
  const result = {};
  const anchors = normalizeAnchors(rawAnchors);
  if (anchors.length === 0) return result;
  if (anchors.length === 1) {
    for (let p = 0; p <= 100; p++) result[p] = anchors[0][1];
    return result;
  }
  const sorted = [...anchors].sort((a, b) => a[0] - b[0]);
  for (let p = 0; p < sorted[0][0]; p++) result[p] = sorted[0][1];
  for (let i = 0; i < sorted.length - 1; i++) {
    const [p1, v1] = sorted[i];
    const [p2, v2] = sorted[i + 1];
    for (let p = p1; p <= p2; p++) {
      const ratio = p2 === p1 ? 0 : (p - p1) / (p2 - p1);
      result[p] = Math.round((v1 + (v2 - v1) * ratio) * 100) / 100;
    }
  }
  const last = sorted[sorted.length - 1];
  for (let p = last[0] + 1; p <= 100; p++) result[p] = last[1];
  return result;
}

// Existing slugs from universities.ts
const EXISTING_BY_NAME = new Map(DEFAULT_UNIVERSITIES.map((u) => [u.name, u]));

// Exact region overrides for mixed groups & branch campuses
const UNIV_REGION_MAP = {
  // 충청
  '가톨릭꽃동네대학교': '충청',
  '꽃동네대학교': '충청',
  '건양대학교': '충청',
  '공주대학교': '충청',
  '극동대학교': '충청',
  '나사렛대학교': '충청',
  '대전대학교': '충청',
  '대전신학대학교': '충청',
  '목원대학교': '충청',
  '배재대학교': '충청',
  '백석대학교': '충청',
  '서원대학교': '충청',
  '선문대학교': '충청',
  '세명대학교': '충청',
  '순천향대학교': '충청',
  '우송대학교': '충청',
  '유원대학교': '충청',
  '중원대학교': '충청',
  '청운대학교': '충청',
  '충남대학교': '충청',
  '충북대학교': '충청',
  '한국교원대학교': '충청',
  '청주교육대학교': '충청',
  '공주교육대학교': '충청',
  '한국교통대학교': '충청',
  '한국과학기술원': '충청',
  '한국기술교육대학교': '충청',
  '한남대학교': '충청',
  '한밭대학교': '충청',
  '한서대학교': '충청',
  '호서대학교': '충청',
  '고려대학교 (세종캠퍼스)': '충청',
  '건국대학교 (글로컬캠퍼스)': '충청',
  '단국대학교 (천안캠퍼스)': '충청',
  '상명대학교 (천안캠퍼스)': '충청',
  '을지대학교 (대전)': '충청',
  '중부대학교 (충청국제)': '충청',
  '홍익대학교 (세종캠퍼스)': '충청',
  // 호남
  '광주과학기술원': '호남',
  '광주교육대학교': '호남',
  '광주대학교': '호남',
  '광주여자대학교': '호남',
  '국립목포해양대학교': '호남',
  '국립순천대학교': '호남',
  '국립군산대학교': '호남',
  '군산대학교': '호남',
  '한국에너지공과대학교': '호남',
  '남부대학교': '호남',
  '동신대학교': '호남',
  '목포가톨릭대학교': '호남',
  '목포대학교': '호남',
  '송원대학교': '호남',
  '순천대학교': '호남',
  '예수대학교': '호남',
  '우석대학교': '호남',
  '원광대학교': '호남',
  '전남대학교': '호남',
  '전북대학교': '호남',
  '전주교육대학교': '호남',
  '전주대학교': '호남',
  '조선대학교': '호남',
  '초당대학교': '호남',
  '세한대학교': '호남',
  '호남대학교': '호남',
  // 강원·제주
  '가톨릭관동대학교': '강원·제주',
  '강릉원주대학교': '강원·제주',
  '강원대학교': '강원·제주',
  '경동대학교 (원주문막)': '강원·제주',
  '상지대학교': '강원·제주',
  '연세대학교 (미래캠퍼스)': '강원·제주',
  '제주국제대학교': '강원·제주',
  '제주대학교': '강원·제주',
  '춘천교육대학교': '강원·제주',
  '한라대학교': '강원·제주',
  '한림대학교': '강원·제주',
  // 경기·인천
  '경동대학교 (양주)': '경기·인천',
  '동국대학교 (고양)': '경기·인천',
  '명지대학교 (용인)': '경기·인천',
  '을지대학교 (성남·의정부)': '경기·인천',
  '중부대학교 (고양창의)': '경기·인천',
  '차의과학대학교': '경기·인천',
  '한국공학대학교': '경기·인천',
  '한국외국어대학교 (글로벌캠퍼스)': '경기·인천',
  '한경국립대학교': '경기·인천',
  '화성의과학대학교': '경기·인천',
  '단국대학교': '경기·인천',
  '가천대학교': '경기·인천',
  '경기대학교': '경기·인천',
  '인천대학교': '경기·인천',
  '인하대학교': '경기·인천',
  '아주대학교': '경기·인천',
  '한국항공대학교': '경기·인천',
  '한양대학교 ERICA': '경기·인천',
  '강남대학교': '경기·인천',
  '대진대학교': '경기·인천',
  '수원대학교': '경기·인천',
  '성결대학교': '경기·인천',
  '신한대학교': '경기·인천',
  '안양대학교': '경기·인천',
  '용인대학교': '경기·인천',
  '평택대학교': '경기·인천',
  '한세대학교': '경기·인천',
  '한신대학교': '경기·인천',
  '협성대학교': '경기·인천',
  '경인교육대학교': '경기·인천',
  // 영남
  '동국대학교 (WISE캠퍼스)': '영남',
  '국립금오공과대학교': '영남',
  '국립부경대학교': '영남',
  '국립안동대학교': '영남',
  '국립한국해양대학교': '영남',
  '국립창원대학교': '영남',
  '진주교육대학교': '영남',
  '대구교육대학교': '영남',
  '부산교육대학교': '영남',
  '울산과학기술원': '영남',
  '대구경북과학기술원': '영남',
};

function inferRegionFromGroup(groupCode, displayName) {
  if (UNIV_REGION_MAP[displayName]) return UNIV_REGION_MAP[displayName];
  if (
    groupCode === 'group-A-seoul-top' ||
    groupCode === 'group-B-seoul-others' ||
    groupCode === 'group-G-seoul-remaining' ||
    groupCode === 'group-H-seoul-gyeonggi'
  ) {
    if (['안양대학교', '용인대학교', '평택대학교'].includes(displayName)) return '경기·인천';
    return '서울';
  }
  if (
    groupCode === 'group-C-capital' ||
    groupCode === 'group-I-capital-remaining' ||
    groupCode === 'group-K-capital-remaining-campuses'
  ) {
    return '경기·인천';
  }
  if (groupCode === 'group-D-chungcheong') return '충청';
  if (groupCode === 'group-F-gyeongsang' || groupCode === 'group-M-regional-private-gyeongsang') return '영남';
  if (groupCode === 'group-E-jeolla-gangwon-jeju') return '호남';
  if (groupCode === 'group-J-regional-national') return '영남';
  return '충청';
}

function resolveUniversityKey(rawName, campus, groupCode) {
  const c = campus ?? '';
  if (rawName === '연세대학교' && c.includes('미래')) {
    return { id: 'yonsei-mirae', name: '연세대학교 (미래캠퍼스)', region: '강원·제주', shortName: '연세대(미래)' };
  }
  if (rawName === '고려대학교' && c.includes('세종')) {
    return { id: 'korea-sejong', name: '고려대학교 (세종캠퍼스)', region: '충청', shortName: '고려대(세종)' };
  }
  if (rawName === '고려대학교 (세종캠퍼스)' || rawName === '고려대학교(세종)') {
    return { id: 'korea-sejong', name: '고려대학교 (세종캠퍼스)', region: '충청', shortName: '고려대(세종)' };
  }
  if (rawName === '건국대학교' && (c.includes('글로컬') || groupCode === 'group-D-chungcheong')) {
    return { id: 'konkuk-glocal', name: '건국대학교 (글로컬캠퍼스)', region: '충청', shortName: '건국대(글로컬)' };
  }
  if (rawName === '건국대학교 글로컬') {
    return { id: 'konkuk-glocal', name: '건국대학교 (글로컬캠퍼스)', region: '충청', shortName: '건국대(글로컬)' };
  }
  if (rawName === '동국대학교 WISE캠퍼스') {
    return { id: 'dongguk-wise', name: '동국대학교 (WISE캠퍼스)', region: '영남', shortName: '동국대(WISE)' };
  }
  if (rawName === '동국대학교' && (c.includes('고양') || groupCode === 'group-K-capital-remaining-campuses')) {
    return { id: 'dongguk-goyang', name: '동국대학교 (고양캠퍼스)', region: '경기·인천', shortName: '동국대(고양)' };
  }
  if ((rawName === '홍익대학교' && (c.includes('세종') || groupCode === 'group-D-chungcheong')) || rawName === '홍익대학교 (세종캠퍼스)') {
    return { id: 'hongik-sejong', name: '홍익대학교 (세종캠퍼스)', region: '충청', shortName: '홍익대(세종)' };
  }
  const EXTRA_SLUGS = {
    '경인교육대학교': { id: 'ginue', name: '경인교육대학교', region: '경기·인천', shortName: '경인교대' },
    '춘천교육대학교': { id: 'cnue', name: '춘천교육대학교', region: '강원·제주', shortName: '춘천교대' },
    '청주교육대학교': { id: 'cjue', name: '청주교육대학교', region: '충청', shortName: '청주교대' },
    '공주교육대학교': { id: 'gnue', name: '공주교육대학교', region: '충청', shortName: '공주교대' },
    '전주교육대학교': { id: 'jnue', name: '전주교육대학교', region: '호남', shortName: '전주교대' },
    '광주교육대학교': { id: 'gjue', name: '광주교육대학교', region: '호남', shortName: '광주교대' },
    '대구교육대학교': { id: 'dnue', name: '대구교육대학교', region: '영남', shortName: '대구교대' },
    '진주교육대학교': { id: 'jinjue', name: '진주교육대학교', region: '영남', shortName: '진주교대' },
    '한국교원대학교': { id: 'knue', name: '한국교원대학교', region: '충청', shortName: '한국교원대' },
    '국립군산대학교': { id: 'kunsan', name: '국립군산대학교', region: '호남', shortName: '국립군산대' },
    '울산과학기술원': { id: 'unist', name: '울산과학기술원', region: '영남', shortName: 'UNIST' },
    '대구경북과학기술원': { id: 'dgist', name: '대구경북과학기술원', region: '영남', shortName: 'DGIST' },
    '한국에너지공과대학교': { id: 'kentech', name: '한국에너지공과대학교', region: '호남', shortName: 'KENTECH' },
  };
  if (EXTRA_SLUGS[rawName]) return EXTRA_SLUGS[rawName];
  if (rawName === '단국대학교' && (c.includes('천안') || groupCode === 'group-D-chungcheong')) {
    return { id: 'dankook-cheonan', name: '단국대학교 (천안캠퍼스)', region: '충청', shortName: '단국대(천안)' };
  }
  if (rawName === '상명대학교' && (c.includes('천안') || groupCode === 'group-L-regional-private-chungcheong-jeolla-gangwon-jeju')) {
    return { id: 'smu-cheonan', name: '상명대학교 (천안캠퍼스)', region: '충청', shortName: '상명대(천안)' };
  }
  if (rawName === '명지대학교' && (c.includes('용인') || groupCode === 'group-K-capital-remaining-campuses')) {
    return { id: 'mju-yongin', name: '명지대학교 (용인캠퍼스)', region: '경기·인천', shortName: '명지대(용인)' };
  }
  if (rawName === '한국외국어대학교' && (c.includes('용인') || c.includes('글로벌') || groupCode === 'group-K-capital-remaining-campuses')) {
    return { id: 'hufs-global', name: '한국외국어대학교 (글로벌캠퍼스)', region: '경기·인천', shortName: '한국외대(글로벌)' };
  }
  if (rawName === '경동대학교' && (c.includes('원주') || groupCode === 'group-L-regional-private-chungcheong-jeolla-gangwon-jeju')) {
    return { id: 'kduniv-wonju', name: '경동대학교 (원주문막)', region: '강원·제주', shortName: '경동대(원주)' };
  }
  if (rawName === '경동대학교') {
    return { id: 'kduniv-yangju', name: '경동대학교 (양주)', region: '경기·인천', shortName: '경동대(양주)' };
  }
  if (rawName === '을지대학교' && (c.includes('대전') || groupCode === 'group-L-regional-private-chungcheong-jeolla-gangwon-jeju')) {
    return { id: 'eulji-daejeon', name: '을지대학교 (대전)', region: '충청', shortName: '을지대(대전)' };
  }
  if (rawName === '을지대학교') {
    return { id: 'eulji-capital', name: '을지대학교 (성남·의정부)', region: '경기·인천', shortName: '을지대(수도권)' };
  }
  if (rawName === '중부대학교' && (c.includes('고양') || groupCode === 'group-K-capital-remaining-campuses')) {
    return { id: 'joongbu-goyang', name: '중부대학교 (고양창의)', region: '경기·인천', shortName: '중부대(고양)' };
  }
  if (rawName === '중부대학교') {
    return { id: 'joongbu-chungcheong', name: '중부대학교 (충청국제)', region: '충청', shortName: '중부대(충청)' };
  }

  const existing = EXISTING_BY_NAME.get(rawName);
  if (existing) return existing;

  return {
    id: null,
    name: rawName,
    region: inferRegionFromGroup(groupCode, rawName),
    shortName: rawName.replace(/대학교$/, '대'),
  };
}

function parseGradeTable(rawStr, fallbackMode) {
  const empty = { mode: fallbackMode, pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } };
  const hasStructured = /\d\s*[:=]|\d\s*등급\s+[+-]?\d|\d+(?:\.\d+)?\s*(?:\/\s*[+-]?\d+(?:\.\d+)?){4,}|\d\s*[-~]\s*\d\s*(?:등급|호)?\s+[+-]?\d/.test(rawStr || '');
  if (!rawStr || (/미반영|미확인|미해당|자격|필수\s*응시\(점수|응시\s*여부만|동점자/.test(rawStr) && !hasStructured)) {
    return { rule: empty, maxPoint: 0, parsedCount: 0 };
  }

  const map = {};
  // Per-grade step deduction/addition: e.g. 4~9등급 등급당 -0.1점
  const cleanedForRange = rawStr.replace(/(\d)\s*[-~]\s*(\d)\s*등급\s*등급당\s*([+-]?\d+(?:\.\d+)?)/g, (_, a, b, stepStr) => {
    const g1 = Number(a);
    const g2 = Number(b);
    const step = Number(stepStr);
    if (g1 >= 1 && g2 <= 9 && g1 <= g2) {
      for (let g = g1; g <= g2; g++) {
        map[g] = Math.round(step * (g - g1 + 1) * 100) / 100;
      }
    }
    return ' ';
  });

  // Range patterns: 1-4:10, 1~5:5, 1~2등급:10, 1-5등급 0점, 6-7등급 -0.5점
  const rangeRe = /(\d)\s*[-~]\s*(\d)\s*(?:등급|호)?\s*(?:[:=]|\s+)\s*([+-]?\d+(?:\.\d+)?)/g;
  let m;
  while ((m = rangeRe.exec(cleanedForRange)) !== null) {
    const g1 = Number(m[1]);
    const g2 = Number(m[2]);
    const val = Number(m[3]);
    if (g1 >= 1 && g2 <= 9 && g1 <= g2) {
      for (let g = g1; g <= g2; g++) {
        if (map[g] === undefined) map[g] = val;
      }
    }
  }
  // Single patterns: 1:100, 2등급:95, 1=100, 1등급 100, 1등급대 700
  const singleRe = /(?:^|[,;\s/·(])([1-9])\s*(?:등급대?\s*[:=]?\s*|[:=]\s*)([+-]?\d+(?:\.\d+)?)/g;
  while ((m = singleRe.exec(cleanedForRange)) !== null) {
    const g = Number(m[1]);
    const val = Number(m[2]);
    if (g >= 1 && g <= 9 && map[g] === undefined) {
      map[g] = val;
    }
  }

  // Slash-separated 9-grade list: e.g. 100/95/87.5/75/60/40/25/12.5/5점 or 감점 0/0.5/2/4/...
  if (Object.keys(map).length === 0) {
    const slash9Match = rawStr.match(/([+-]?\d+(?:\.\d+)?(?:\s*\/\s*[+-]?\d+(?:\.\d+)?){8})/);
    if (slash9Match) {
      const nums = slash9Match[1].split('/').map((s) => Number(s.trim()));
      if (nums.length === 9 && nums.every((n) => Number.isFinite(n))) {
        for (let i = 0; i < 9; i++) {
          map[i + 1] = nums[i];
        }
      }
    }
  }

  const parsedCount = Object.keys(map).length;
  if (parsedCount === 0) {
    return { rule: empty, maxPoint: 0, parsedCount: 0 };
  }

  // Fill missing grades via nearest known grade
  let lastVal = map[1] ?? 0;
  for (let g = 1; g <= 9; g++) {
    if (map[g] !== undefined) lastVal = map[g];
    else map[g] = lastVal;
  }

  const vals = Object.values(map);
  const maxPoint = Math.max(...vals);
  const minPoint = Math.min(...vals);

  let mode = fallbackMode;
  if (minPoint < 0 || rawStr.includes('감점')) {
    mode = 'deduction';
    // Ensure positive or negative values consistently represented for deduction
    if (minPoint === 0 && maxPoint > 0 && rawStr.includes('감점')) {
      for (let g = 1; g <= 9; g++) map[g] = -Math.abs(map[g]);
    }
  } else if (fallbackMode !== 'ratio' && rawStr.includes('가산')) {
    mode = 'bonus';
  } else if (fallbackMode === 'deduction' && minPoint >= 0 && maxPoint >= 50) {
    // Positive 0..100+ grade table without '감점' keyword is a ratio table, never deduction
    mode = 'ratio';
  }

  return { rule: { mode, pointsByGrade: map }, maxPoint, parsedCount };
}

function normalizeGradeTable100(gradeRule, maxPoint) {
  if (maxPoint <= 0 || Math.abs(maxPoint - 100) < 0.001) return gradeRule;
  const normalized = {};
  for (let g = 1; g <= 9; g++) {
    normalized[g] = Math.round(((gradeRule.pointsByGrade[g] ?? 0) / maxPoint) * 10000) / 100;
  }
  return { mode: gradeRule.mode, pointsByGrade: normalized };
}

function extractTopNWeights(rule) {
  const rawW = (rule.raw_weights || '')
    .replace(/\([^)]*70%[^)]*\)/g, '')
    .replace(/수능\s*\d+(?:\.\d+)?%\s*\(/g, '(');
  const nums = rawW
    .match(/(\d+(?:\.\d+)?)\s*%/g)
    ?.map((s) => Number(s.replace('%', '').trim()))
    .filter((n) => n > 0 && n < 100) ?? [];

  const desc = `${rule.formula_type} ${rule.raw_weights}`;
  const cleanDesc = desc.replace(/탐구?\([^)]*\)/g, '탐구');

  // Check if explicit area weights in raw_weights sum directly to 100 (e.g. [35,25,20,20], [40,30,30], [55,30,15], [50,30,20], [60,40])
  if (nums.length >= 2 && nums.length <= 4) {
    const sum = nums.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) <= 2) {
      return { topNCount: nums.length, topNWeights: [...nums].sort((a, b) => b - a) };
    }
  }
  const ranked4Match = desc.match(
    /우수\s*영역\s*순\s*(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)\s*%?/
  );
  if (ranked4Match) {
    const arr = [1, 2, 3, 4].map((i) => Number(ranked4Match[i])).sort((a, b) => b - a);
    return { topNCount: 4, topNWeights: arr };
  }

  const suwon3Match = desc.match(
    /(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*\(\s*상위\s*3개\s*영역/
  );
  if (suwon3Match) {
    const arr = [1, 2, 3].map((i) => Number(suwon3Match[i])).sort((a, b) => b - a);
    return { topNCount: 3, topNWeights: arr };
  }

  // E.g. 성결대/협성대/중부대: "상위 2개 각 35% + 탐구 30%" -> nums=[35,30], double the "각" weight
  const eachMatch = rawW.match(/상위\s*2[^%]*?각\s*(\d+(?:\.\d+)?)\s*%[^%]*?(\d+(?:\.\d+)?)\s*%/);
  if (eachMatch) {
    const w2 = Number(eachMatch[1]);
    const w3 = Number(eachMatch[2]);
    if (Math.abs(w2 * 2 + w3 - 100) <= 5) {
      return { topNCount: 3, topNWeights: [w2, w2, w3].sort((a, b) => b - a) };
    }
  }

  const isTop2 = /상위\s*2|우수\s*2|택\s*2|최우수\s*2/.test(cleanDesc);
  const isTop3 = /상위\s*3|우수\s*3|택\s*3/.test(cleanDesc);
  const isTop1 = /상위\s*1|우수\s*1/.test(cleanDesc);
  const hasExtraAreaPlus = /(?:상위|우수)\s*[12][^+]*(?:\+\s*(?:탐구|사\/과|영어|국어|수학(?!\s*\(미기\))|선택|잔여|미반영))/.test(
    cleanDesc
  );

  if (isTop2 && !hasExtraAreaPlus) {
    if (nums.length >= 2 && Math.abs(nums[0] + nums[1] - 100) <= 5) {
      return { topNCount: 2, topNWeights: [nums[0], nums[1]].sort((a, b) => b - a) };
    }
    if (/60.*40/.test(cleanDesc)) return { topNCount: 2, topNWeights: [60, 40] };
    if (/70.*30/.test(cleanDesc)) return { topNCount: 2, topNWeights: [70, 30] };
    if (/80.*20/.test(cleanDesc)) return { topNCount: 2, topNWeights: [80, 20] };
    return { topNCount: 2, topNWeights: [50, 50] };
  }
  if (isTop3) {
    if (nums.length >= 3 && Math.abs(nums[0] + nums[1] + nums[2] - 100) <= 5) {
      return { topNCount: 3, topNWeights: [nums[0], nums[1], nums[2]].sort((a, b) => b - a) };
    }
    if (/40.*35.*25/.test(cleanDesc)) return { topNCount: 3, topNWeights: [40, 35, 25] };
    if (/40.*30.*30/.test(cleanDesc)) return { topNCount: 3, topNWeights: [40, 30, 30] };
    if (/35.*35.*30/.test(cleanDesc)) return { topNCount: 3, topNWeights: [35, 35, 30] };
    return { topNCount: 3, topNWeights: [33.34, 33.33, 33.33] };
  }
  if (isTop1) {
    if (nums.length >= 3) {
      const scaledSum = nums.slice(0, 3).reduce((a, b) => a + b, 0);
      if (scaledSum > 0) {
        return {
          topNCount: 3,
          topNWeights: nums.slice(0, 3).map((x) => Math.round((x / scaledSum) * 10000) / 100).sort((a, b) => b - a),
        };
      }
    }
    if (/40.*30.*30/.test(cleanDesc)) return { topNCount: 3, topNWeights: [40, 30, 30] };
    if (/60.*40/.test(cleanDesc)) return { topNCount: 2, topNWeights: [60, 40] };
    return { topNCount: 1, topNWeights: [100] };
  }
  return { topNCount: 3, topNWeights: [40, 35, 25] };
}

function parseBonusesAndEligibility(raw, rawWeights = '') {
  if (!raw || /^미확인$/.test(raw)) return {};
  const bonuses = {};
  const eligibility = {};

  if (/미적분?\s*[/·,또는]\s*기하\s*필수|미적·?기하?\s*필수|미기\s*\+\s*과탐\s*2?\s*필수/.test(raw)) {
    eligibility.requiredMath = ['미적분', '기하'];
  }
  if (/과탐\s*(?:2\s*과목\s*|2)?\s*필수|과학탐구\s*(?:2과목\s*)?필수|과탐\s*지정/.test(raw)) {
    eligibility.requiredInquiryCategory = '과탐';
    eligibility.minInquiryCategoryCount = raw.includes('1과목') ? 1 : 2;
  } else if (/사탐\s*(?:2과목\s*)?필수|사회탐구\s*(?:2과목\s*)?필수/.test(raw)) {
    eligibility.requiredInquiryCategory = '사탐';
    eligibility.minInquiryCategoryCount = 2;
  }

  for (const clause of raw.split(/[;.\n]/)) {
    const c = clause.trim();
    if (!c || /지역의사|지역의료|농어촌|저소득|기초|강원인재|수급자|간호학과\s*최저|의예\s*수포함/.test(c)) {
      continue;
    }
    const engMinMatch = c.match(/영어\s*(\d)\s*등급\s*이내/);
    if (engMinMatch) eligibility.minEnglishGrade = Number(engMinMatch[1]);
    const histMinMatch = c.match(/한국사\s*(\d)\s*등급\s*이내/);
    if (histMinMatch) eligibility.minHistoryGrade = Number(histMinMatch[1]);

    const mathSciFloor = c.match(/수학\+과탐\(평균절사\)\s*합\s*(\d+)/);
    if (mathSciFloor) {
      const maxSum = Number(mathSciFloor[1]);
      eligibility.gradeSumCutoff = {
        areas: ['math', 'inquiry'],
        requiredAreas: ['math', 'inquiry'],
        count: 2,
        maxSum,
        inquiryMode: 'avgFloor',
        label: `수학+과탐(평균절사) 합 ${maxSum} 이내`,
      };
      continue;
    }

    const oneOfKme = c.match(/국[·・]?수[·・]?영\s*중\s*1개\s*(\d+)\s*등급\s*이내/);
    if (oneOfKme) {
      const maxSum = Number(oneOfKme[1]);
      eligibility.gradeSumCutoff = {
        areas: ['korean', 'math', 'english'],
        count: 1,
        maxSum,
        label: `국·수·영 중 1개 ${maxSum}등급 이내`,
      };
      continue;
    }

    const nSumM = c.match(/(?:수학\s*포함\s*)?(\d+)\s*(?:개\s*등급)?합\s*(\d+)/);
    if (nSumM) {
      const count = Number(nSumM[1]);
      const maxSum = Number(nSumM[2]);
      const requireMath = /수학\s*포함/.test(c);
      const inquiryMode = /탐\(?1|탐1|과\s*1/.test(c) ? 'best1' : 'avg';
      eligibility.gradeSumCutoff = {
        areas: ['korean', 'math', 'english', 'inquiry'],
        ...(requireMath ? { requiredAreas: ['math'] } : {}),
        count,
        maxSum,
        inquiryMode,
        label: `${requireMath ? '수학 포함 ' : ''}${count}합 ${maxSum} 이내(${inquiryMode === 'best1' ? '탐1' : '탐2평균'})`,
      };
    }
  }

  const noBonusInRaw = !raw || /가산점?\s*없|가산\s*없|가산점\s*미적용|가산\s*미적용|가산점\s*제외/.test(raw);
  const bonusSource = [raw || '', !noBonusInRaw ? rawWeights || '' : ''].join(';');
  const bonusClauses = bonusSource
    .split(/[;\n,]/)
    .map((s) => s.trim())
    .filter((s) => s && !/가산점?\s*없|가산\s*없|미적용|가산점?\s*제외|가산\s*제외/.test(s));

  for (const bc of bonusClauses) {
    const mathPctMatch = bc.match(
      /(?:미적분?\s*[/·,]?\s*기하|기하\s*[/·,]?\s*미적분?|미적|미기|수학)[^;,+]*?(?:(?:가산점?\s*|표준점수\s*|백분위\s*|\(\s*\+?\s*)(\d+(?:\.\d+)?)\s*%|\+\s*(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%\s*(?:\([^)]*\))?\s*가산)/
    );
    if (mathPctMatch && /미적|기하|미기|IT·첨단융합|자연생명/.test(bc)) {
      const pctVal = Number(mathPctMatch[1] ?? mathPctMatch[2] ?? mathPctMatch[3]);
      if (Number.isFinite(pctVal) && pctVal > 0 && pctVal <= 30) {
        bonuses.mathSubjects = ['미적분', '기하'];
        bonuses.mathBonusRate = pctVal / 100;
      }
    }
    const mathFlatMatch = bc.match(/(?:미적분?\s*[/·,]\s*기하|미적|미기)[^;.]*?\+\s*(\d+(?:\.\d+)?)\s*점/);
    if (mathFlatMatch) {
      bonuses.mathSubjects = ['미적분', '기하'];
      bonuses.mathBonusFlat = Number(mathFlatMatch[1]);
    }

    const sci2RateMatch = bc.match(/(?:과탐\s*(?:[ⅡII]|2(?!\s*(?:과목|평균)))|Ⅱ과목)[^;]*?(\d+(?:\.\d+)?)\s*%\s*(?:\([^)]*\))?\s*가산/);
    if (sci2RateMatch) {
      bonuses.scienceIIBonusRate = Number(sci2RateMatch[1]) / 100;
      continue;
    }

    const sciFlatPerMatch = bc.match(/과(?:학)?탐(?:구)?\s*과목당[^;]*?(\d+(?:\.\d+)?)\s*점\s*가산/);
    if (sciFlatPerMatch) {
      bonuses.inquiryCategory = '과탐';
      bonuses.inquiryBonusFlat = Number(sciFlatPerMatch[1]) * 2;
      continue;
    }

    const sciRateMatch = bc.match(
      /(?:과(?:학)?탐(?:구)?|탐구영역)[^;]*?(?:(?:\+\s*|표준점수\s*|변환표준점수\s*|환산점수\s*|백분위\s*)(\d+(?:\.\d+)?)\s*%|\b(\d+(?:\.\d+)?)\s*%\s*(?:\([^)]*\)|총점)?\s*가산)/
    );
    if (sciRateMatch && !/과탐\s*(?:[ⅡII]|2(?!\s*(?:과목|평균)))|Ⅱ과목/.test(bc)) {
      const pctVal = Number(sciRateMatch[1] ?? sciRateMatch[2]);
      if (Number.isFinite(pctVal) && pctVal > 0 && pctVal <= 30) {
        bonuses.inquiryCategory = '과탐';
        bonuses.inquiryBonusRate = pctVal / 100;
      }
    }

    const socRateMatch = bc.match(/사(?:회)?탐(?:구)?[^;]*?(\d+(?:\.\d+)?)\s*%\s*(?:\([^)]*\)|총점)?\s*가산/);
    if (socRateMatch) {
      const pctVal = Number(socRateMatch[1]);
      if (Number.isFinite(pctVal) && pctVal > 0 && pctVal <= 30) {
        bonuses.inquiryCategory = '사탐';
        bonuses.inquiryBonusRate = pctVal / 100;
      }
    }
  }
  // R0045 세종대: 자연생명(5%) 외 공과·IT·첨단융합 등 다수 모집단위 각 3% 기준
  if (/IT·첨단융합·공과 등 각 3%/.test(raw || '')) {
    bonuses.mathSubjects = ['미적분', '기하'];
    bonuses.mathBonusRate = 0.03;
    bonuses.inquiryCategory = '과탐';
    bonuses.inquiryBonusRate = 0.03;
  }
  // R0264 덕성여대 약학(2026.11.26 입학처 공식 안내): 100점 기준 탐구 환산(25점)의 20% = 1000점 기준 2%(최대 5점) 가산
  if (/탐구영역 환산점수 20% 총점 가산/.test(raw || '') && bonuses.inquiryCategory === '과탐') {
    bonuses.inquiryBonusRate = 0.02;
  }

  return {
    bonuses: Object.keys(bonuses).length > 0 ? bonuses : undefined,
    eligibility: Object.keys(eligibility).length > 0 ? eligibility : undefined,
  };
}

function inferTrack(deptName, college, formulaType, rawMetric) {
  const txt = `${deptName} ${college} ${formulaType}`;
  if (/의예|의학|치의예|치학|한의예|한의학|약학|수의예|수의학|간호/.test(txt)) return '의약학';
  if (/인문|사회|경영|경제|무역|금융|법|행정|정치|외교|어문|국어|영어|일어|중어|사학|철학|심리|복지|미디어|언론|유아|초등교육|특수교육|관광|호텔|항공서비스/.test(txt)) {
    return '인문';
  }
  if (/공학|공과|컴퓨터|소프트웨어|AI|인공지능|데이터|전자|전기|기계|화학|화공|신소재|생명|바이오|물리|수학|통계|건축|토목|반도체|로봇|자동차|물리치료|작업치료|방사선|임상병리|치위생|응급구조|치기공|안경광학|식품|자연|이공/.test(txt)) {
    return '자연';
  }
  return '통합';
}

function main() {
  const rulesTbl = readCsvTable(path.join(MASTER_DIR, 'rules.csv'));
  const deptsTbl = readCsvTable(path.join(MASTER_DIR, 'departments.csv'));
  const convTbl = readCsvTable(path.join(MASTER_DIR, 'conversion_tables.csv'));

  // 1. Conversion Tables
  const rawAnchorsById = new Map();
  for (const row of convTbl.rows) {
    if (row.anchors_json) {
      try {
        const parsed = JSON.parse(row.anchors_json);
        const isSplitObj =
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          (parsed.social || parsed.science);
        if (isSplitObj || normalizeAnchors(parsed).length > 0) {
          rawAnchorsById.set(row.conv_table_id, parsed);
        }
      } catch {
        // ignore invalid json
      }
    }
  }
  const fallbackAnchors =
    rawAnchorsById.get('conv-major-integrated') ??
    [[0, 30.53], [50, 49.57], [70, 57.1], [90, 63.53], [100, 69.24]];

  const conversionTables = [];
  const convIdByUnivName = new Map();

  for (const row of convTbl.rows) {
    const anchorsRaw =
      rawAnchorsById.get(row.conv_table_id) ??
      rawAnchorsById.get(row.fallback_table_id) ??
      fallbackAnchors;
    const isBaseline = row.group_code === 'baseline';
    const label = isBaseline
      ? row.university_name
      : row.status === '공지완료'
        ? `${row.university_name} 2027 변표`
        : `${row.university_name} (2027 ${row.status}·참고변표)`;

    const hasSplit =
      anchorsRaw &&
      typeof anchorsRaw === 'object' &&
      !Array.isArray(anchorsRaw) &&
      (anchorsRaw.social || anchorsRaw.science);

    let points;
    let socialPoints;
    let sciencePoints;

    if (hasSplit) {
      socialPoints = buildLinearTable(anchorsRaw.social ?? anchorsRaw.science);
      sciencePoints = buildLinearTable(anchorsRaw.science ?? anchorsRaw.social);
      assert.equal(Object.keys(socialPoints).length, 101, `Conversion table ${row.conv_table_id} (social) did not produce 101 points`);
      assert.equal(Object.keys(sciencePoints).length, 101, `Conversion table ${row.conv_table_id} (science) did not produce 101 points`);
      points = {};
      for (let p = 0; p <= 100; p++) {
        points[p] = Math.round(((socialPoints[p] + sciencePoints[p]) / 2) * 100) / 100;
      }
    } else {
      points = buildLinearTable(anchorsRaw);
    }
    assert.equal(Object.keys(points).length, 101, `Conversion table ${row.conv_table_id} did not produce 101 points`);

    conversionTables.push({
      id: row.conv_table_id,
      label,
      points,
      ...(socialPoints ? { socialPoints } : {}),
      ...(sciencePoints ? { sciencePoints } : {}),
    });

    if (!isBaseline && !convIdByUnivName.has(row.university_name)) {
      convIdByUnivName.set(row.university_name, row.conv_table_id);
    }
  }

  // Ensure conv table exists for Yonsei Mirae or any conv_table_required='Y' not yet in conversion_tables.csv
  if (!convIdByUnivName.has('연세대학교 (미래캠퍼스)')) {
    const ymId = 'conv-yonsei-mirae';
    conversionTables.push({
      id: ymId,
      label: '연세대학교 미래캠퍼스 (2027 미공지·참고변표)',
      points: buildLinearTable(fallbackAnchors),
    });
    convIdByUnivName.set('연세대학교 (미래캠퍼스)', ymId);
  }

  // 2. Build Universities
  const univMap = new Map();
  let nextAutoIdx = 1;

  function ensureUniv(rawName, campus, groupCode) {
    const resolved = resolveUniversityKey(rawName, campus, groupCode);
    for (const u of univMap.values()) {
      if (resolved.id && u.id === resolved.id) return u;
      if (!resolved.id && u.name === resolved.name) return u;
    }
    const id = resolved.id ?? `u-${String(nextAutoIdx++).padStart(3, '0')}`;
    const rec = {
      id,
      name: resolved.name,
      region: resolved.region,
      shortName: resolved.shortName,
    };
    univMap.set(id, rec);
    return rec;
  }

  const ruleById = new Map();
  const univByRuleId = new Map();
  const formulas = [];

  for (const r of rulesTbl.rows) {
    ruleById.set(r.rule_id, r);
    const univRec = ensureUniv(r.university_name, r.campus, r.group_code);
    univByRuleId.set(r.rule_id, univRec);

    const isSnuRaw = r.rule_id === 'R0001' || r.rule_id === 'R0002';
    const scaleNum = Number(r.scale);
    const scale = isSnuRaw
      ? 550
      : Number.isFinite(scaleNum) && scaleNum > 0
        ? scaleNum
        : r.calc_mode === 'raw_weighted' || r.calc_mode === 'rawWeighted'
          ? 550
          : 1000;

    let wk = Number(r.w_korean);
    let wm = Number(r.w_math);
    let we = Number(r.w_english);
    let wi = Number(r.w_inquiry);
    let wh = Number(r.w_history);
    if (!Number.isFinite(wk)) wk = 0;
    if (!Number.isFinite(wm)) wm = 0;
    if (!Number.isFinite(we)) we = 0;
    if (!Number.isFinite(wi)) wi = 0;
    if (!Number.isFinite(wh)) wh = 0;

    const isRawWeighted =
      isSnuRaw ||
      ((r.calc_mode === 'raw_weighted' || r.calc_mode === 'rawWeighted') &&
        wk <= 5 &&
        wm <= 5 &&
        wi <= 5);

    const scoringBase = isRawWeighted ? 'rawWeighted' : 'normalizedScale';
    let baseScore = 0;
    if (scoringBase === 'normalizedScale') {
      const pctBaseMatch = `${r.raw_scale || ''} ${r.raw_weights || ''}`.match(
        /기본\s*(\d+(?:\.\d+)?)\s*%\s*\+\s*실질\s*(\d+(?:\.\d+)?)\s*%/
      );
      const flatBaseMatch = `${r.raw_scale || ''} ${r.raw_weights || ''}`.match(
        /기본(?:점수)?\s*(\d+(?:\.\d+)?)\s*(?:\+|점)/
      );
      if (pctBaseMatch) {
        baseScore = Math.round(scale * (Number(pctBaseMatch[1]) / 100) * 100) / 100;
      } else if (flatBaseMatch) {
        baseScore = Number(flatBaseMatch[1]);
      }
      if (!(baseScore > 0 && baseScore < scale)) baseScore = 0;
    }

    const rwText = r.raw_weights || '';
    const kmTop1FixedMatch = rwText.match(
      /(?:국어|국)[·・,/]?(?:수학|수)\s*중\s*상위\s*1(?:개\s*영역)?\s*(\d+(?:\.\d+)?)%\s*\+\s*영어\s*(\d+(?:\.\d+)?)%\s*\+\s*탐구(?:\([^)]*\))?\s*(\d+(?:\.\d+)?)%/
    );
    const isMokpoKorMathTop1 =
      r.university_name === '목포가톨릭대학교' &&
      /국(?:어)?\/수(?:학)?(?:\s*중)?\s*상위\s*1/.test(rwText);
    const kmRankedFixedMatch = rwText.match(
      /(?:국어|국)[·・,/]?(?:수학|수)\s*중\s*상위\s*(\d+(?:\.\d+)?)%\s*\/\s*(?:하위\s*)?(\d+(?:\.\d+)?)%\s*\+\s*영어\s*(\d+(?:\.\d+)?)%\s*\+\s*탐구(?:\([^)]*\))?\s*(\d+(?:\.\d+)?)%/
    );
    const hasKmFixedPool = Boolean(kmTop1FixedMatch || isMokpoKorMathTop1 || kmRankedFixedMatch);
    const CUSTOM_FIXED_TOPN_IDS = new Set([
      'R0109', 'R0111', 'R0520', 'R0527', 'R0529', 'R0532', 'R0544', 'R0552',
      'R0585', 'R0586', 'R0587', 'R0638', 'R0697', 'R0860', 'R0865', 'R0886',
      'R0889', 'R0890', 'R0894', 'R0936', 'R0938', 'R0939', 'R0947', 'R0949',
    ]);
    const CUSTOM_BESTOF_IDS = new Set([
      'R0121', 'R0122', 'R0543', 'R0545', 'R0546', 'R0547', 'R0562', 'R0563',
      'R0565', 'R0566', 'R0628', 'R0635', 'R0636', 'R0637', 'R0639', 'R0640',
      'R0641', 'R0884', 'R0885', 'R0887', 'R0895',
    ]);
    const isCustomFormula = CUSTOM_FIXED_TOPN_IDS.has(r.rule_id) || CUSTOM_BESTOF_IDS.has(r.rule_id);
    const hasHistoryInTopN = new Set([
      'R0121', 'R0122', 'R0529', 'R0543', 'R0544', 'R0545', 'R0562', 'R0563', 'R0860', 'R0884',
    ]).has(r.rule_id);

    const isTopN =
      !isRawWeighted &&
      !hasKmFixedPool &&
      !isCustomFormula &&
      (r.calc_mode === 'pick_top_n' ||
        r.formula_type === 'pick_top_n' ||
        r.formula_type === 'weighted_top_n' ||
        (wk === 0 &&
          wm === 0 &&
          /우수\s*영역\s*순|우수영역순|우수순|상위\s*[23]개\s*영역|우수\s*[23]개\s*영역/.test(
            `${r.formula_type} ${rwText}`
          )));

    // Parse English table before weight fallback so deduction/bonus rules don't lose 25% weight
    const rwMentionsEngBonus = /\/\s*가산/.test(rwText);
    const rwHasFlexibleEngRatio =
      /40\s*또는\s*30.*20\s*또는\s*10|우수\s*영역\s*순|국어[·・]수학\s*중\s*우수영역|수학[·・]탐구\s*중\s*우수영역|\((?:A형|유형1)\)\s*\/\s*\d+(?:\.\d+)?\((?:B형|유형2)\)/.test(
        rwText
      ) || hasKmFixedPool || isCustomFormula;
    const defaultEngMode = isSnuRaw
      ? 'deduction'
      : isRawWeighted || rwMentionsEngBonus || r.rule_id === 'R0938'
        ? 'bonus'
        : we > 0 || isTopN || rwHasFlexibleEngRatio
          ? 'ratio'
          : 'deduction';
    const engParsed = parseGradeTable(r.raw_english_table, defaultEngMode);
    let englishScoring = engParsed.rule;
    if (r.university_name === '성균관대학교' && engParsed.parsedCount === 0) {
      englishScoring = {
        mode: 'ratio',
        pointsByGrade: { 1: 100, 2: 98.5, 3: 96, 4: 90, 5: 80, 6: 68, 7: 55, 8: 40, 9: 20 },
      };
    } else if (r.rule_id === 'R0529') {
      englishScoring = {
        mode: 'ratio',
        pointsByGrade: { 1: 100, 2: 90, 3: 80, 4: 70, 5: 60, 6: 50, 7: 40, 8: 20, 9: 0 },
      };
    }

    if (isSnuRaw) {
      wk = 1.0;
      wm = 1.2;
      we = 0;
      wi = 0.8;
    } else if (wk === 0 && wm === 0 && we === 0 && wi === 0) {
      const kmEiMatch = rwText.match(
        /(\d+(?:\.\d+)?)%\s*(?:\([^)]*\))?[^/]*\/\s*(\d+(?:\.\d+)?)%\s*(?:\([^)]*\))?[^/]*\/\s*(?:감점|가산|미반영|-)\s*\/\s*(\d+(?:\.\d+)?)%\s*(?:\([^)]*\))?/
      );
      const kNoMathEiMatch = rwText.match(
        /(\d+(?:\.\d+)?)%\s*(?:\([^)]*\))?[^/]*\/\s*-\s*\/\s*(?:감점|가산|미반영|-)\s*\/\s*(\d+(?:\.\d+)?)%\s*(?:\([^)]*\))?/
      );
      const fourSlashMatch = rwText.match(
        /^\s*(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)/
      );
      if (isRawWeighted) {
        wk = 1;
        wm = 1;
        we = 0;
        wi = 1;
      } else if (kmEiMatch) {
        wk = Number(kmEiMatch[1]);
        wm = Number(kmEiMatch[2]);
        we = 0;
        wi = Number(kmEiMatch[3]);
      } else if (kNoMathEiMatch) {
        wk = Number(kNoMathEiMatch[1]);
        wm = 0;
        we = 0;
        wi = Number(kNoMathEiMatch[2]);
      } else if (fourSlashMatch) {
        wk = Number(fourSlashMatch[1]);
        wm = Number(fourSlashMatch[2]);
        we = Number(fourSlashMatch[3]);
        wi = Number(fourSlashMatch[4]);
      } else if (englishScoring.mode !== 'ratio') {
        wk = 33.34;
        wm = 33.33;
        we = 0;
        wi = 33.33;
      } else {
        wk = 25;
        wm = 25;
        we = 25;
        wi = 25;
      }
    }

    const mType = r.metric_type;
    const rawMetText = `${r.raw_metric || ''} ${r.raw_weights || ''}`;
    const isStdRatio = mType === 'std_ratio' || r.calc_mode === 'max_std_ratio';
    const isMixedStd = mType === 'mixed' && /국(?:[·・]?수)?\s*표준점수/.test(rawMetText);
    const isMixedInqPct =
      mType === 'mixed' &&
      /(?:탐구|과탐|사탐)\s*백분위/.test(rawMetText) &&
      !/변표|변환표준점수/.test(rawMetText);
    const isStd = mType === 'stdScore' || mType === 'standard_score' || mType === '표준점수+자체변표' || mType === 'convertedStdScore' || mType === 'conv_std' || isStdRatio || isMixedStd;
    const isConv = mType === 'convertedStdScore' || mType === 'conv_std' || mType === '표준점수+자체변표' || r.conv_table_required === 'Y' || (isMixedStd && /변표|변환표준점수/.test(rawMetText));

    let koreanMetric = isStdRatio ? 'stdScoreRatio' : isStd ? 'stdScore' : 'percentile';
    let mathMetric = isStdRatio ? 'stdScoreRatio' : isStd ? 'stdScore' : 'percentile';
    let inquiryMetric = isConv ? 'convertedStdScore' : isMixedInqPct ? 'percentile' : isStd ? 'stdScore' : 'percentile';

    const MAX_STD_RATIO_UNIVS = new Set([
      '서울시립대학교',
      '숙명여자대학교',
      '숭실대학교',
      '인하대학교',
      '아주대학교',
      '한양대학교 ERICA',
      '한양대학교 (ERICA)',
      '한양대학교(ERICA)',
      '서울과학기술대학교',
      '성균관대학교',
      '충북대학교',
      '건국대학교 (글로컬캠퍼스)',
      '차의과학대학교',
      '전남대학교',
      '경상국립대학교',
      '울산대학교',
      '한림대학교',
      '대구가톨릭대학교',
      '광주과학기술원',
      '한양대학교',
      '고려대학교 (세종캠퍼스)',
      '대구경북과학기술원',
      '이화여자대학교',
    ]);
    const mentionsMaxStd = /최고점|최고표점|최고표준점수|표점만점/.test(`${r.raw_scale || ''} ${r.raw_metric || ''}`);
    const usesStd200 =
      !isRawWeighted &&
      !isStdRatio &&
      isStd &&
      !mentionsMaxStd &&
      !MAX_STD_RATIO_UNIVS.has(univRec.name) &&
      !MAX_STD_RATIO_UNIVS.has(r.university_name);
    const stdDenominator = usesStd200 ? 200 : 'maxStd';

    const rawInqCnt = Number(r.inquiry_count);
    const inquiryCount = rawInqCnt === 2 ? 2 : 1;
    if (r.inquiry_count === '0') wi = 0;

    let conversionTableId;
    if (inquiryMetric === 'convertedStdScore') {
      conversionTableId =
        convIdByUnivName.get(univRec.name) ??
        convIdByUnivName.get(r.university_name) ??
        'conv-major-integrated';
    }

    if (isRawWeighted) {
      // In rawWeighted mode, raw points in table are added directly as bonus/penalty; set weight to 0
      we = 0;
      if (englishScoring.mode === 'ratio') englishScoring = { ...englishScoring, mode: 'bonus' };
    } else if (englishScoring.mode === 'ratio' && r.rule_id !== 'R0081' && r.rule_id !== 'R0529') {
      englishScoring = normalizeGradeTable100(englishScoring, engParsed.maxPoint);
    }

    // History scoring
    const histParsed = parseGradeTable(r.raw_history_table, 'bonus');
    let historyScoring = histParsed.rule;
    if (r.university_name === '중앙대학교' && scale === 900) {
      // 중앙대 2027 정시: [수능표점환산*5 + 영어(100) + 한국사(10)] * 0.9 = 900점
      const scalePts = (ruleObj) => ({
        mode: ruleObj.mode,
        pointsByGrade: Object.fromEntries(
          Object.entries(ruleObj.pointsByGrade).map(([g, v]) => [g, Math.round(v * 0.9 * 100) / 100])
        ),
      });
      englishScoring = scalePts(englishScoring);
      historyScoring = scalePts(historyScoring);
    }
    if (r.rule_id === 'R0861' || r.rule_id === 'R0862') {
      const hMult = r.rule_id === 'R0861' ? 0.4 : 0.24;
      historyScoring = {
        mode: historyScoring.mode,
        pointsByGrade: Object.fromEntries(
          Object.entries(historyScoring.pointsByGrade).map(([g, v]) => [g, Math.round(v * hMult * 100) / 100])
        ),
      };
    } else if (hasHistoryInTopN) {
      if (r.rule_id === 'R0529') {
        historyScoring = {
          mode: 'ratio',
          pointsByGrade: { 1: 100, 2: 90, 3: 80, 4: 70, 5: 60, 6: 50, 7: 40, 8: 20, 9: 0 },
        };
      } else if (histParsed.parsedCount > 0) {
        historyScoring = normalizeGradeTable100({ ...histParsed.rule, mode: 'ratio' }, histParsed.maxPoint);
      } else if (r.rule_id === 'R0884') {
        historyScoring = { mode: 'ratio', pointsByGrade: { ...englishScoring.pointsByGrade } };
      }
    } else if (!isRawWeighted && !isTopN && wh > 0 && histParsed.maxPoint > 0) {
      // Scale history grade table onto its weight share of scale as additive points
      const scaledPts = {};
      const histShare = (wh / 100) * scale;
      for (let g = 1; g <= 9; g++) {
        scaledPts[g] = Math.round(((historyScoring.pointsByGrade[g] ?? 0) / histParsed.maxPoint) * histShare * 100) / 100;
      }
      historyScoring = { mode: 'bonus', pointsByGrade: scaledPts };
    } else if (isTopN && (wh > 0 || histParsed.maxPoint >= 50)) {
      // History participates in topN candidate pool; avoid adding a duplicate large-scale bonus
      historyScoring = { mode: 'bonus', pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } };
    }

    // Normalize K/M/E/I weights if wh > 0 in fixed normalizedScale? Keep exact weights so scale*w/100 matches exact share;
    // Note: if wk+wm+we+wi+wh === 100 and wh > 0, each area uses its exact %, and history adds its exact % share!
    let topNConfig = {};
    const kmePlusInqMatch = rwText.match(
      /(?:(?:국어|국)[·・]?(?:수학|수)[·・]?(?:영어|영)\s*중\s*(?:우수|상위)\s*2[^+%]*?각|(?:우수|상위)\s*2\s*(?:개\s*)?영역\s*각)\s*(\d+(?:\.\d+)?)\s*%[^+]*?\+\s*\(?탐구[^+%]*?(\d+(?:\.\d+)?)\s*%/
    );
    const isJeonjuMathEdu =
      /수학\s*40%.*국\/영\s*(?:상위1\s*)?40%.*탐구1\s*20%|수학필수40%/.test(`${rwText} ${r.formula_type}`);
    if (isTopN && isJeonjuMathEdu) {
      // 전주대 수학교육·과학교육: 수학 40% 필수 + 국/영 상위 40% + 탐구 20%
      topNConfig = {};
    } else if (isTopN && kmePlusInqMatch) {
      const wTop = Number(kmePlusInqMatch[1]);
      const wInq = Number(kmePlusInqMatch[2]);
      wi = wInq;
      topNConfig = { selectionMode: 'topN', topNPool: 'kme', topNCount: 2, topNWeights: [wTop, wTop] };
      if (englishScoring.mode === 'bonus' && engParsed.parsedCount > 0) {
        englishScoring = normalizeGradeTable100({ ...englishScoring, mode: 'ratio' }, engParsed.maxPoint);
      }
    } else if (isTopN) {
      const { topNCount, topNWeights } = extractTopNWeights(r);
      topNConfig = { selectionMode: 'topN', topNCount, topNWeights };
      if (englishScoring.mode === 'bonus' && engParsed.parsedCount > 0 && we > 0) {
        englishScoring = normalizeGradeTable100({ ...englishScoring, mode: 'ratio' }, engParsed.maxPoint);
      }
    }

    const { bonuses: rawParsedBonuses, eligibility } = parseBonusesAndEligibility(r.raw_bonuses_eligibility, rwText);
    const bonuses = isSnuRaw
      ? { ...(rawParsedBonuses ?? {}), scienceIIBonusFlat: 3, scienceIIDoubleFlat: 5 }
      : rawParsedBonuses;

    const isAvgGradeRule =
      (r.calc_mode === 'grade_only' || r.metric_type === 'grade') &&
      /평균등급/.test(`${r.raw_metric || ''} ${r.raw_weights || ''}`);
    let avgGradeTable;
    if (isAvgGradeRule) {
      if (r.rule_id === 'R0850') {
        avgGradeTable = { 1: 600, 2: 585, 3: 570, 4: 555, 5: 540, 6: 525, 7: 510, 8: 495, 9: 480 };
      } else {
        const gt = parseGradeTable(r.raw_metric, 'ratio');
        const gtAlt = gt.parsedCount > 0 ? gt : parseGradeTable(r.raw_english_table, 'ratio');
        if (gtAlt.parsedCount > 0) {
          avgGradeTable = gtAlt.rule.pointsByGrade;
        }
      }
      if (avgGradeTable) {
        we = 0;
        englishScoring = { mode: 'bonus', pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } };
      }
    }

    let areaGradeTable;
    if (!avgGradeTable && r.metric_type === 'grade') {
      koreanMetric = 'grade';
      mathMetric = 'grade';
      inquiryMetric = 'grade';
      areaGradeTable = { ...englishScoring.pointsByGrade };
    }

    const CUSTOM_FIXED_TOPN_SPECS = {
      R0109: { weights: { korean: 30, math: 0, inquiry: 0 }, topNPoolAreas: ['math', 'english', 'inquiry'], topNCount: 3, topNWeights: [30, 25, 15] },
      R0111: { weights: { korean: 0, math: 30, inquiry: 0 }, topNPoolAreas: ['korean', 'english', 'inquiry'], topNCount: 3, topNWeights: [30, 25, 15] },
      R0585: { weights: { korean: 0, math: 33.34, inquiry: 0 }, topNPoolAreas: ['korean', 'english', 'inquiry'], topNCount: 2, topNWeights: [33.33, 33.33] },
      R0586: { weights: { korean: 0, math: 33.34, inquiry: 0 }, topNPoolAreas: ['korean', 'english', 'inquiry'], topNCount: 2, topNWeights: [33.33, 33.33] },
      R0587: { weights: { korean: 0, math: 40, inquiry: 0 }, topNPoolAreas: ['korean', 'english', 'inquiry'], topNCount: 2, topNWeights: [30, 30] },
      R0889: { weights: { korean: 33.34, math: 0, inquiry: 0 }, topNPoolAreas: ['math', 'english', 'inquiry'], topNCount: 2, topNWeights: [33.33, 33.33] },
      R0890: { weights: { korean: 0, math: 33.34, inquiry: 0 }, topNPoolAreas: ['korean', 'english', 'inquiry'], topNCount: 2, topNWeights: [33.33, 33.33] },
      R0638: { weights: { korean: 0, math: 0, english: 33.34, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [33.33, 33.33] },
      R0697: { weights: { korean: 0, math: 0, english: 33.34, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [33.33, 33.33] },
      R0520: { weights: { korean: 0, math: 0, english: 20, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [40, 40] },
      R0532: { weights: { korean: 0, math: 0, english: 20, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [40, 40] },
      R0939: { weights: { korean: 0, math: 0, english: 20, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [40, 40] },
      R0949: { weights: { korean: 0, math: 0, english: 30, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [35, 35] },
      R0894: { weights: { korean: 0, math: 0, english: 60, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 1, topNWeights: [40] },
      R0527: { weights: { korean: 0, math: 0, inquiry: 40 }, topNPoolAreas: ['korean', 'math', 'english'], topNCount: 1, topNWeights: [60] },
      R0886: { weights: { korean: 0, math: 0, inquiry: 20 }, topNPoolAreas: ['korean', 'math', 'english'], topNCount: 2, topNWeights: [50, 30] },
      R0947: { weights: { korean: 0, math: 0, inquiry: 30 }, topNPoolAreas: ['korean', 'math', 'english'], topNCount: 2, topNWeights: [35, 35] },
      R0936: { weights: { korean: 0, math: 0, inquiry: 30 }, topNPoolAreas: ['korean', 'math', 'english'], topNCount: 2, topNWeights: [35, 35] },
      R0865: { weights: { korean: 0, math: 0, inquiry: 20 }, topNPoolAreas: ['korean', 'math', 'english'], topNCount: 2, topNWeights: [40, 40] },
      R0938: { weights: { korean: 0, math: 0, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'inquiry'], topNCount: 2, topNWeights: [50, 50], disableEng: true },
      R0552: { weights: { korean: 0, math: 0, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'english', 'inquiry'], topNRequiredAreas: ['math'], topNCount: 3, topNWeights: [45, 35, 20] },
      R0529: { weights: { korean: 0, math: 0, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'english', 'inquiry', 'history'], topNCount: 3, topNWeights: [35, 35, 30] },
      R0544: { weights: { korean: 0, math: 0, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'english', 'inquiry', 'history'], topNCount: 3, topNWeights: [55, 30, 15] },
      R0860: { weights: { korean: 0, math: 0, inquiry: 0 }, topNPoolAreas: ['korean', 'math', 'english', 'inquiry', 'history'], topNCount: 2, topNWeights: [60, 40] },
    };
    const customFixedTopN = CUSTOM_FIXED_TOPN_SPECS[r.rule_id];
    const zeroNinePts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };

    const spec = {
      id: r.rule_id,
      label: `${r.admission_type} · ${r.formula_type}`.slice(0, 80),
      scoringBase,
      scale,
      ...(baseScore > 0 ? { baseScore } : {}),
      ...(avgGradeTable ? { avgGradeTable } : {}),
      ...(areaGradeTable ? { areaGradeTable } : {}),
      ...(scoringBase === 'normalizedScale' && isStd ? { stdDenominator } : {}),
      ...(customFixedTopN
        ? {
            selectionMode: 'topN',
            topNPoolAreas: customFixedTopN.topNPoolAreas,
            ...(customFixedTopN.topNRequiredAreas ? { topNRequiredAreas: customFixedTopN.topNRequiredAreas } : {}),
            topNCount: customFixedTopN.topNCount,
            topNWeights: customFixedTopN.topNWeights,
          }
        : topNConfig),
      koreanMetric,
      mathMetric,
      inquiryMetric,
      inquiryCount,
      ...(conversionTableId ? { conversionTableId } : {}),
      weights: customFixedTopN
        ? customFixedTopN.weights
        : {
            korean: wk,
            math: wm,
            inquiry: wi,
            ...(we > 0 && topNConfig.topNPool !== 'kme' ? { english: we } : {}),
          },
      englishScoring: customFixedTopN?.disableEng
        ? { mode: 'bonus', pointsByGrade: zeroNinePts }
        : englishScoring,
      historyScoring,
      ...(bonuses ? { bonuses } : {}),
      ...(eligibility ? { eligibility } : {}),
    };

    // Detect dual/best-of variants (e.g., Sogang A/B, Gachon 40/30·20/10, SKKU, Ewha, Inha/Kyonggi/KAU A/B)
    const rawMultPairs = [...rwText.matchAll(/([AB])형\s*국×(\d+(?:\.\d+)?)\+수×(\d+(?:\.\d+)?)\+탐합×(\d+(?:\.\d+)?)/g)];
    const dualPercentPairs = [...rwText.matchAll(/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)/g)];
    const isGachonPair = /40\s*또는\s*30.*30\s*또는\s*40.*20\s*또는\s*10/.test(rwText);
    const skkuKmMatch = rwText.match(
      /국어[·・]수학\s*중\s*우수영역\s*(\d+(?:\.\d+)?)%\/(\d+(?:\.\d+)?)%\s*\/\s*탐구\s*(\d+(?:\.\d+)?)%[^/]*\/\s*영어\s*(\d+(?:\.\d+)?)%/
    );
    const skkuMiMatch = rwText.match(
      /국어\s*(\d+(?:\.\d+)?)%\s*\/\s*수학[·・]탐구\s*중\s*우수영역\s*(\d+(?:\.\d+)?)%\/(\d+(?:\.\d+)?)%\s*\/\s*영어\s*(\d+(?:\.\d+)?)%/
    );
    const taggedSlashParts = rwText.split(/\s+\/\s+/).filter(Boolean);
    const hasTaggedDual =
      taggedSlashParts.length === 4 &&
      taggedSlashParts.some((p) => /\((?:A형|유형1)\)\s*\/\s*\d+(?:\.\d+)?\((?:B형|유형2)\)/.test(p));
    const isBestKorMathTop1 =
      !isRawWeighted &&
      !isTopN &&
      wk > 0 &&
      wm > 0 &&
      wk + wm + we + wi > 105 &&
      /국[·・]?수\s*중\s*상위\s*1/.test(`${r.raw_weights} ${r.raw_bonuses_eligibility} ${r.formula_type}`);

    const isBestTwoOfKme =
      !isRawWeighted &&
      !isTopN &&
      wk > 0 &&
      wm > 0 &&
      we > 0 &&
      wk + wm + we + wi > 105 &&
      /국[·・]?수[·・]?영\s*중\s*2/.test(`${r.raw_weights} ${r.formula_type}`);

    if (isRawWeighted && rawMultPairs.length >= 2) {
      const variants = rawMultPairs.map((m) => ({
        ...spec,
        id: `${r.rule_id}-${m[1]}`,
        label: `${m[1]}형 (국×${m[2]} · 수×${m[3]} · 탐×${m[4]})`,
        weights: {
          korean: Number(m[2]),
          math: Number(m[3]),
          inquiry: Number(m[4]),
        },
      }));
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants,
      });
    } else if (isGachonPair) {
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-KE`, label: '국40·수30·영20·탐10', weights: { korean: 40, math: 30, english: 20, inquiry: 10 } },
          { ...spec, id: `${r.rule_id}-KI`, label: '국40·수30·영10·탐20', weights: { korean: 40, math: 30, english: 10, inquiry: 20 } },
          { ...spec, id: `${r.rule_id}-ME`, label: '국30·수40·영20·탐10', weights: { korean: 30, math: 40, english: 20, inquiry: 10 } },
          { ...spec, id: `${r.rule_id}-MI`, label: '국30·수40·영10·탐20', weights: { korean: 30, math: 40, english: 10, inquiry: 20 } },
        ],
      });
    } else if (skkuKmMatch) {
      const [, a, b, inq, eng] = skkuKmMatch.map(Number);
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-A`, label: `국어 우수 (${a}/${b}/${eng}/${inq})`, weights: { korean: a, math: b, english: eng, inquiry: inq } },
          { ...spec, id: `${r.rule_id}-B`, label: `수학 우수 (${b}/${a}/${eng}/${inq})`, weights: { korean: b, math: a, english: eng, inquiry: inq } },
        ],
      });
    } else if (skkuMiMatch) {
      const [, kor, a, b, eng] = skkuMiMatch.map(Number);
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-A`, label: `수학 우수 (${kor}/${a}/${eng}/${b})`, weights: { korean: kor, math: a, english: eng, inquiry: b } },
          { ...spec, id: `${r.rule_id}-B`, label: `탐구 우수 (${kor}/${b}/${eng}/${a})`, weights: { korean: kor, math: b, english: eng, inquiry: a } },
        ],
      });
    } else if (kmRankedFixedMatch) {
      const [, hi, lo, eng, inq] = kmRankedFixedMatch.map(Number);
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-K`, label: `국어 우수 (${hi}/${lo}/${eng}/${inq})`, weights: { korean: hi, math: lo, english: eng, inquiry: inq } },
          { ...spec, id: `${r.rule_id}-M`, label: `수학 우수 (${lo}/${hi}/${eng}/${inq})`, weights: { korean: lo, math: hi, english: eng, inquiry: inq } },
        ],
      });
    } else if (kmTop1FixedMatch) {
      const [, km, eng, inq] = kmTop1FixedMatch.map(Number);
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-K`, label: `국어 채택형 (${km}/0/${eng}/${inq})`, weights: { korean: km, math: 0, english: eng, inquiry: inq } },
          { ...spec, id: `${r.rule_id}-M`, label: `수학 채택형 (0/${km}/${eng}/${inq})`, weights: { korean: 0, math: km, english: eng, inquiry: inq } },
        ],
      });
    } else if (isMokpoKorMathTop1) {
      // [(국/수 상위1 백분위) + 영어등급점 + (탐구1 백분위)/2 + 한국사] × 0.4 -> 40:0:40:20 vs 0:40:40:20
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-K`, label: '국어 채택형 (40/0/40/20)', weights: { korean: 40, math: 0, english: 40, inquiry: 20 } },
          { ...spec, id: `${r.rule_id}-M`, label: '수학 채택형 (0/40/40/20)', weights: { korean: 0, math: 40, english: 40, inquiry: 20 } },
        ],
      });
    } else if (hasTaggedDual) {
      const aW = [];
      const bW = [];
      for (const part of taggedSlashParts) {
        const dm = part.match(/(\d+(?:\.\d+)?)\((?:A형|유형1)\)\s*\/\s*(\d+(?:\.\d+)?)\((?:B형|유형2)\)/);
        if (dm) {
          aW.push(Number(dm[1]));
          bW.push(Number(dm[2]));
        } else {
          const singleNum = Number(part.replace(/[^0-9.]/g, ''));
          aW.push(singleNum);
          bW.push(singleNum);
        }
      }
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          { ...spec, id: `${r.rule_id}-A`, label: `A형 (${aW.join('/')})`, weights: { korean: aW[0], math: aW[1], english: aW[2], inquiry: aW[3] } },
          { ...spec, id: `${r.rule_id}-B`, label: `B형 (${bW.join('/')})`, weights: { korean: bW[0], math: bW[1], english: bW[2], inquiry: bW[3] } },
        ],
      });
    } else if (!isRawWeighted && !isTopN && dualPercentPairs.length >= 2) {
      const variants = dualPercentPairs.slice(0, 3).map((m, idx) => ({
        ...spec,
        id: `${r.rule_id}-${idx === 0 ? 'A' : idx === 1 ? 'B' : 'C'}`,
        label: `${idx === 0 ? 'A형' : idx === 1 ? 'B형' : 'C형'} (${m[1]}/${m[2]}/${m[3]}/${m[4]})`,
        weights: {
          korean: Number(m[1]),
          math: Number(m[2]),
          english: Number(m[3]),
          inquiry: Number(m[4]),
        },
        ...(r.rule_id === 'R0491' && idx === 0 ? { bonuses: undefined } : {}),
      }));
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants,
      });
    } else if (CUSTOM_BESTOF_IDS.has(r.rule_id)) {
      const zeroEngBonus = { mode: 'bonus', pointsByGrade: zeroNinePts };
      const buildFixedVar = (suffix, label, w) => ({
        ...spec,
        id: `${r.rule_id}-${suffix}`,
        label,
        weights: w,
        ...(!(w.english > 0) ? { englishScoring: zeroEngBonus } : {}),
      });
      const buildPoolVar = (suffix, label, w, poolAreas, cnt = 1, tWeights = [w._top]) => {
        const { _top, ...cleanW } = w;
        return {
          ...spec,
          id: `${r.rule_id}-${suffix}`,
          label,
          selectionMode: 'topN',
          topNPoolAreas: poolAreas,
          topNCount: cnt,
          topNWeights: tWeights,
          weights: cleanW,
        };
      };
      const CUSTOM_VARIANTS = {
        R0628: () => [
          buildFixedVar('KM', '국50·수50', { korean: 50, math: 50, inquiry: 0 }),
          buildFixedVar('KE', '국50·영50', { korean: 50, math: 0, english: 50, inquiry: 0 }),
        ],
        R0635: () => [
          buildFixedVar('M', '국40·영30·수30', { korean: 40, math: 30, english: 30, inquiry: 0 }),
          buildFixedVar('I', '국40·영30·탐30', { korean: 40, math: 0, english: 30, inquiry: 30 }),
        ],
        R0636: () => [
          buildFixedVar('K', '수40·영30·국30', { korean: 30, math: 40, english: 30, inquiry: 0 }),
          buildFixedVar('I', '수40·영30·탐30', { korean: 0, math: 40, english: 30, inquiry: 30 }),
        ],
        R0637: () => [
          buildFixedVar('K', '수40·탐30·국30', { korean: 30, math: 40, inquiry: 30 }),
          buildFixedVar('E', '수40·탐30·영30', { korean: 0, math: 40, english: 30, inquiry: 30 }),
        ],
        R0639: () => [
          buildFixedVar('M', '국33·영33·수33', { korean: 33.34, math: 33.33, english: 33.33, inquiry: 0 }),
          buildFixedVar('I', '국33·영33·탐33', { korean: 33.34, math: 0, english: 33.33, inquiry: 33.33 }),
        ],
        R0640: () => [
          buildFixedVar('K', '수33·영33·국33', { korean: 33.33, math: 33.34, english: 33.33, inquiry: 0 }),
          buildFixedVar('I', '수33·영33·탐33', { korean: 0, math: 33.34, english: 33.33, inquiry: 33.33 }),
        ],
        R0641: () => [
          buildFixedVar('K', '수33·탐33·국33', { korean: 33.33, math: 33.34, inquiry: 33.33 }),
          buildFixedVar('E', '수33·탐33·영33', { korean: 0, math: 33.34, english: 33.33, inquiry: 33.33 }),
        ],
        R0546: () => [
          buildFixedVar('K', '수40·영30·국30', { korean: 30, math: 40, english: 30, inquiry: 0 }),
          buildFixedVar('I', '수40·영30·탐30', { korean: 0, math: 40, english: 30, inquiry: 30 }),
        ],
        R0547: () => [
          buildFixedVar('M', '영40·국30·수30', { korean: 30, math: 30, english: 40, inquiry: 0 }),
          buildFixedVar('I', '영40·국30·탐30', { korean: 30, math: 0, english: 40, inquiry: 30 }),
        ],
        R0565: () => [
          buildFixedVar('K', '수35·영30·국35', { korean: 35, math: 35, english: 30, inquiry: 0 }),
          buildFixedVar('I', '수35·영30·탐35', { korean: 0, math: 35, english: 30, inquiry: 35 }),
        ],
        R0566: () => [
          buildFixedVar('K', '수30·영35·국35', { korean: 35, math: 30, english: 35, inquiry: 0 }),
          buildFixedVar('I', '수30·영35·탐35', { korean: 0, math: 30, english: 35, inquiry: 35 }),
        ],
        R0887: () => [
          buildFixedVar('A', 'A형 (국30·수35·영15·탐20)', { korean: 30, math: 35, english: 15, inquiry: 20 }),
          buildFixedVar('B', 'B형 (국20·수35·영15·탐30)', { korean: 20, math: 35, english: 15, inquiry: 30 }),
        ],
        R0895: () => [
          buildPoolVar('K70', '국70 + 잔여상위1(30)', { korean: 70, math: 0, inquiry: 0, _top: 30 }, ['math', 'english', 'inquiry']),
          buildPoolVar('M70', '수70 + 잔여상위1(30)', { korean: 0, math: 70, inquiry: 0, _top: 30 }, ['korean', 'english', 'inquiry']),
          buildPoolVar('E70', '영70 + 잔여상위1(30)', { korean: 0, math: 0, english: 70, inquiry: 0, _top: 30 }, ['korean', 'math', 'inquiry']),
        ],
        R0885: () => [
          buildPoolVar('KM', '국40·수40 + 영/탐(20)', { korean: 40, math: 40, inquiry: 0, _top: 20 }, ['english', 'inquiry']),
          buildPoolVar('KE', '국40·영40 + 수/탐(20)', { korean: 40, math: 0, english: 40, inquiry: 0, _top: 20 }, ['math', 'inquiry']),
          buildPoolVar('ME', '수40·영40 + 국/탐(20)', { korean: 0, math: 40, english: 40, inquiry: 0, _top: 20 }, ['korean', 'inquiry']),
        ],
        R0121: () => [
          buildPoolVar('K60', '국60 + 잔여1(40)', { korean: 60, math: 0, inquiry: 0, _top: 40 }, ['math', 'english', 'inquiry', 'history']),
          buildPoolVar('M60', '수60 + 잔여1(40)', { korean: 0, math: 60, inquiry: 0, _top: 40 }, ['korean', 'english', 'inquiry', 'history']),
          buildPoolVar('E60', '영60 + 잔여1(40)', { korean: 0, math: 0, english: 60, inquiry: 0, _top: 40 }, ['korean', 'math', 'inquiry', 'history']),
        ],
        R0543: () => [
          buildPoolVar('K50', '국50 + 잔여1(50)', { korean: 50, math: 0, inquiry: 0, _top: 50 }, ['math', 'english', 'inquiry', 'history']),
          buildPoolVar('M50', '수50 + 잔여1(50)', { korean: 0, math: 50, inquiry: 0, _top: 50 }, ['korean', 'english', 'inquiry', 'history']),
        ],
        R0545: () => [
          buildPoolVar('KH', '국·한50 + 수/영/탐1(50)', { korean: 25, math: 0, inquiry: 0, history: 25, _top: 50 }, ['math', 'english', 'inquiry']),
          buildPoolVar('KM', '국·수50 + 한/영/탐1(50)', { korean: 25, math: 25, inquiry: 0, _top: 50 }, ['history', 'english', 'inquiry']),
          buildPoolVar('MH', '수·한50 + 국/영/탐1(50)', { korean: 0, math: 25, inquiry: 0, history: 25, _top: 50 }, ['korean', 'english', 'inquiry']),
        ],
        R0562: () => [
          {
            ...buildPoolVar('I', '국·수·영 상위2(70) + 탐(30)', { korean: 0, math: 0, inquiry: 30 }, ['korean', 'math', 'english'], 2, [35, 35]),
            historyScoring: { mode: 'bonus', pointsByGrade: zeroNinePts },
          },
          buildPoolVar('H', '국·수·영 상위2(70) + 한(30)', { korean: 0, math: 0, inquiry: 0, history: 30 }, ['korean', 'math', 'english'], 2, [35, 35]),
        ],
      };
      CUSTOM_VARIANTS.R0122 = CUSTOM_VARIANTS.R0121;
      CUSTOM_VARIANTS.R0563 = CUSTOM_VARIANTS.R0562;
      CUSTOM_VARIANTS.R0884 = CUSTOM_VARIANTS.R0562;
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: CUSTOM_VARIANTS[r.rule_id](),
      });
    } else if (isBestTwoOfKme) {
      const zeroHist = { mode: 'bonus', pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } };
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          {
            ...spec,
            id: `${r.rule_id}-KM`,
            label: `국·수 채택형 (${wk}/${wm}/${wi})`,
            weights: { korean: wk, math: wm, inquiry: wi },
            englishScoring: { mode: 'bonus', pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } },
            historyScoring: zeroHist,
          },
          {
            ...spec,
            id: `${r.rule_id}-KE`,
            label: `국·영 채택형 (${wk}/${we}/${wi})`,
            weights: { korean: wk, math: 0, english: we, inquiry: wi },
            historyScoring: zeroHist,
          },
          {
            ...spec,
            id: `${r.rule_id}-ME`,
            label: `수·영 채택형 (${wm}/${we}/${wi})`,
            weights: { korean: 0, math: wm, english: we, inquiry: wi },
            historyScoring: zeroHist,
          },
        ],
      });
    } else if (isTopN && isJeonjuMathEdu) {
      const engRatio = engParsed.parsedCount > 0 ? normalizeGradeTable100({ ...englishScoring, mode: 'ratio' }, engParsed.maxPoint) : englishScoring;
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          {
            ...spec,
            id: `${r.rule_id}-KM`,
            label: '수학 40% + 국어 40% + 탐구 20%',
            weights: { korean: 40, math: 40, inquiry: 20 },
            englishScoring: { mode: 'bonus', pointsByGrade: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } },
          },
          {
            ...spec,
            id: `${r.rule_id}-ME`,
            label: '수학 40% + 영어 40% + 탐구 20%',
            weights: { korean: 0, math: 40, english: 40, inquiry: 20 },
            englishScoring: engRatio,
          },
        ],
      });
    } else if (isBestKorMathTop1) {
      formulas.push({
        kind: 'bestOf',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        variants: [
          {
            ...spec,
            id: `${r.rule_id}-K`,
            label: `국어 채택형 (국${wk}/영${we}/탐${wi})`,
            weights: { korean: wk, math: 0, inquiry: wi, ...(we > 0 ? { english: we } : {}) },
          },
          {
            ...spec,
            id: `${r.rule_id}-M`,
            label: `수학 채택형 (수${wm}/영${we}/탐${wi})`,
            weights: { korean: 0, math: wm, inquiry: wi, ...(we > 0 ? { english: we } : {}) },
          },
        ],
      });
    } else {
      formulas.push({
        kind: 'single',
        id: r.rule_id,
        universityId: univRec.id,
        label: spec.label,
        spec,
      });
    }

    // 200점 가중평균(홍익 서울·세종): K/M/I는 표점 그대로 % 곱, 영어(100점 기준)도 1×% 곱으로 산출
    const toWeightedAvg200 = (s) => {
      if (
        s.scoringBase !== 'normalizedScale' ||
        s.scale !== 200 ||
        s.stdDenominator !== 200 ||
        !(s.weights?.english > 0) ||
        s.englishScoring?.mode !== 'ratio'
      ) {
        return s;
      }
      const weRatio = s.weights.english / 100;
      const engBonus = Object.fromEntries(
        Object.entries(s.englishScoring.pointsByGrade).map(([g, pts]) => [
          g,
          Math.round(pts * weRatio * 100) / 100,
        ])
      );
      const { stdDenominator: _drop, ...rest } = s;
      return {
        ...rest,
        scoringBase: 'rawWeighted',
        weights: {
          korean: Math.round((s.weights.korean / 100) * 10000) / 10000,
          math: Math.round((s.weights.math / 100) * 10000) / 10000,
          inquiry: Math.round((s.weights.inquiry / 100) * 10000) / 10000,
        },
        englishScoring: { mode: 'bonus', pointsByGrade: engBonus },
      };
    };
    const pushedFormula = formulas[formulas.length - 1];
    if (pushedFormula.kind === 'single') pushedFormula.spec = toWeightedAvg200(pushedFormula.spec);
    else pushedFormula.variants = pushedFormula.variants.map(toWeightedAvg200);
  }

  // 3. Departments
  const departments = [];
  for (const d of deptsTbl.rows) {
    const rule = ruleById.get(d.rule_id);
    const univRec = univByRuleId.get(d.rule_id) ?? ensureUniv(d.university_name, d.campus, d.group_code);
    const groupRaw = d.admission_groups.replace(/군$/, '');
    const group = ['가', '나', '다', '군외'].includes(groupRaw) ? groupRaw : '가';

    const quota = d.quota !== '' && Number.isFinite(Number(d.quota)) ? Number(d.quota) : 0;
    const competitionRate = d.competition_rate !== '' && Number.isFinite(Number(d.competition_rate)) ? Number(d.competition_rate) : undefined;
    const additionalPassRank = d.additional_pass_rank !== '' && Number.isFinite(Number(d.additional_pass_rank)) ? Number(d.additional_pass_rank) : undefined;
    const cut70Score = d.cut70_score !== '' && Number.isFinite(Number(d.cut70_score)) ? Number(d.cut70_score) : undefined;
    const cut70PercentileAvg = d.cut70_percentile_avg !== '' && Number.isFinite(Number(d.cut70_percentile_avg)) ? Number(d.cut70_percentile_avg) : undefined;
    const year = d.prev_year !== '' && Number.isFinite(Number(d.prev_year)) ? Number(d.prev_year) : 2026;

    const nonCsat = d.non_csat_factor && !['없음', '수능 100%', '없음(수능 100%)'].includes(d.non_csat_factor)
      ? d.non_csat_factor
      : undefined;

    const hasCut = cut70Score !== undefined || cut70PercentileAvg !== undefined;
    const convStatus = rule?.conv_table_status;
    const validConvStatus = ['공지완료', '미공지', '미확인', '불필요'].includes(convStatus) ? convStatus : '불필요';

    const notes = [];
    if (d.raw_cut70_note && d.raw_cut70_note !== '미확인' && d.raw_cut70_note !== '수시이월전용') notes.push(d.raw_cut70_note);
    if (d.row_granularity === '계열요약') notes.push('계열요약 행');
    if (validConvStatus === '미공지') notes.push('2027 변표 미공지(참고 변표 적용)');
    if (rule?.source_tier === '2차출처') notes.push(`2차 출처(${rule.missing_fields || '원문 대조 필요'})`);

    const collegeParts = [d.campus && d.campus !== univRec.name ? d.campus : ''].filter(Boolean);
    const isGroupMoved = /군\s*이동|모집군\s*변경|군변경|군\s*변경/.test(d.raw_cut70_note || '');

    let override;
    if (d.rule_id === 'R0705' && d.department_name.includes('의예')) {
      const isDent = d.department_name.includes('치의예');
      override = isDent
        ? {
            minHistoryGrade: 4,
            gradeSumCutoff: {
              areas: ['korean', 'math', 'english', 'inquiry'],
              requiredAreas: ['math'],
              count: 3,
              maxSum: 5,
              inquiryMode: 'avg',
              label: '수학 포함 3합 5 이내',
            },
          }
        : {
            gradeSumCutoff: {
              areas: ['korean', 'math', 'english', 'inquiry'],
              requiredAreas: ['math'],
              count: 3,
              maxSum: 4,
              inquiryMode: 'avg',
              label: '수학 포함 3합 4 이내',
            },
          };
    } else if (d.rule_id === 'R0953' && d.department_name.includes('간호')) {
      override = {
        gradeSumCutoff: {
          areas: ['korean', 'math', 'english'],
          count: 2,
          maxSum: 10,
          label: '국·수·영 중 2합 10 이내',
        },
      };
    }

    departments.push({
      id: d.dept_row_id,
      universityId: univRec.id,
      college: collegeParts.join(' · '),
      name: d.department_name,
      group,
      track: inferTrack(d.department_name, collegeParts.join(' '), rule?.formula_type ?? '', rule?.metric_type ?? ''),
      admissionType: d.admission_type || '일반전형',
      formulaId: d.rule_id,
      ...(override ? { override } : {}),
      ...(nonCsat ? { nonCsatFactor: nonCsat } : {}),
      ...(d.is_carryover_only === 'Y' ? { isCarryoverOnly: true } : {}),
      ...(isGroupMoved ? { isGroupMoved: true } : {}),
      convTableStatus: validConvStatus,
      prevYear: {
        year,
        quota,
        ...(competitionRate !== undefined ? { competitionRate } : {}),
        ...(additionalPassRank !== undefined ? { additionalPassRank } : {}),
        ...(cut70Score !== undefined ? { cut70Score } : {}),
        ...(cut70PercentileAvg !== undefined ? { cut70PercentileAvg } : {}),
      },
      dataSource: hasCut ? '공식입결' : '참고샘플',
      ruleStatus:
        rule?.source_tier?.startsWith('공식요강') || rule?.source_tier === '어디가공식'
          ? '2027확정'
          : '기존참고',
      ...(notes.length > 0 ? { note: notes.join(' | ') } : {}),
    });
  }

  const universities = [...univMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  const bundle = {
    version: '3.0.0',
    updatedAt: '2026-12-15',
    examStats: DEFAULT_EXAM_STATS,
    conversionTables,
    universities,
    formulas,
    departments,
  };

  // Strict dataset + engine smoke validation
  const report = validateDataset(bundle);
  assert.equal(report.valid, true, `validateDataset failed: ${report.errors.slice(0, 10).join('; ')}`);

  for (const preset of [SCORE_PRESETS[0], SCORE_PRESETS[2]]) {
    const preds = predictAll(preset.score, bundle);
    const bad = preds.filter((p) => p.myScore === null || !Number.isFinite(p.myScore));
    assert.equal(
      bad.length,
      0,
      `Preset ${preset.id} produced ${bad.length} null/NaN scores, first=${bad[0]?.department.id}`
    );
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const serialized = JSON.stringify(bundle);
  fs.writeFileSync(OUT_FILE, serialized, 'utf8');
  fs.mkdirSync(PUBLIC_OUT_DIR, { recursive: true });
  fs.writeFileSync(PUBLIC_OUT_FILE, serialized, 'utf8');

  const sizeMb = (fs.statSync(OUT_FILE).size / (1024 * 1024)).toFixed(2);
  console.log(
    `Built ${path.relative(process.cwd(), OUT_FILE)} (${sizeMb} MB):\n` +
      `  universities=${universities.length} | formulas=${formulas.length} | conversionTables=${conversionTables.length} | departments=${departments.length}\n` +
      `  warnings=${report.warnings.length} | precise=${report.stats.preciseReadyCount} | pctApprox=${report.stats.percentileApproxCount} | noCutline=${report.stats.noCutlineCount}`
  );
  if (report.warnings.length > 0) {
    console.warn('Sample warnings:', report.warnings.slice(0, 5));
  }
}

main();
