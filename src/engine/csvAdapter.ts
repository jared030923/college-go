import type {
  AdmissionGroup,
  DatasetBundle,
  DepartmentEntry,
  Region,
  Track,
  UniversityRecord,
} from './types.ts';
import { validateDataset } from './validator.ts';

/**
 * RFC-4180 compliant CSV parser (handles quoted commas, escaped quotes "", CRLF/LF, and UTF-8 BOM)
 */
export function parseCsv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') {
          i++;
        }
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: (string | number | undefined | null)[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM prevents Korean text garbling in Microsoft Excel
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

export function generateCutlineTemplateCsv(): string {
  const headers = [
    'id',
    'universityId',
    'universityName',
    'region',
    'college',
    'departmentName',
    'group',
    'track',
    'admissionType',
    'formulaId',
    'year',
    'quota',
    'competitionRate',
    'additionalPassRank',
    'cut70Score',
    'cut70PercentileAvg',
    'requiredMath',
    'requiredInquiryCategory',
    'nonCsatFactor',
    'dataSource',
  ];

  const rows = [
    [
      'sample-yonsei-cs',
      'yonsei',
      '연세대학교',
      '서울',
      '인공지능융합대학',
      '컴퓨터과학과(예시)',
      '가',
      '자연',
      '일반전형',
      'yonsei-nat',
      2026,
      36,
      5.2,
      24,
      958.2,
      95.5,
      '',
      '과탐',
      '',
      '공식입결',
    ],
    [
      'sample-chungnam-biz',
      'chungnam',
      '충남대학교',
      '충청',
      '경상대학',
      '경영학부(백분위예시)',
      '나',
      '인문',
      '일반전형',
      '',
      2026,
      45,
      4.1,
      28,
      '',
      79.5,
      '',
      '',
      '',
      '공식입결',
    ],
  ];

  return toCsv(headers, rows);
}

function slugifyId(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `item-${Math.random().toString(36).slice(2, 8)}`;
}

function parseRegion(raw: string | undefined): Region {
  const v = (raw ?? '').trim();
  if (v.includes('서울')) return '서울';
  if (v.includes('경기') || v.includes('인천')) return '경기·인천';
  if (v.includes('충') || v.includes('대전') || v.includes('세종')) return '충청';
  if (v.includes('부산') || v.includes('대구') || v.includes('울산') || v.includes('경상') || v.includes('경북') || v.includes('경남') || v.includes('영남')) return '영남';
  if (v.includes('광주') || v.includes('전라') || v.includes('전북') || v.includes('전남') || v.includes('호남')) return '호남';
  if (v.includes('강원') || v.includes('제주')) return '강원·제주';
  return '서울';
}

function parseGroup(raw: string | undefined): AdmissionGroup {
  const v = (raw ?? '').trim();
  if (v.includes('가')) return '가';
  if (v.includes('나')) return '나';
  if (v.includes('다')) return '다';
  return '가';
}

function isExcludedNonCsat(trackRaw: string, deptName: string): boolean {
  const t = trackRaw.trim();
  const d = deptName.trim();
  if (t.includes('예체능') || t.includes('예능') || t.includes('체능')) {
    return true;
  }
  const practicalKeywords = [
    '실기',
    '미술',
    '음악',
    '체육',
    '무용',
    '성악',
    '기악',
    '조소',
    '회화',
    '공예',
    '연극',
    '영화',
    '디자인',
    '실용음악',
    '스포츠',
    '태권도',
    '골프',
    '만화',
    '애니메이션',
    '수시',
  ];
  return practicalKeywords.some((kw) => d.includes(kw));
}

function parseTrack(raw: string | undefined, deptName = ''): Track {
  const v = `${raw ?? ''} ${deptName}`.trim();
  if (
    v.includes('의약') ||
    v.includes('의예') ||
    v.includes('의학') ||
    v.includes('치의') ||
    v.includes('한의') ||
    v.includes('약학') ||
    v.includes('수의')
  ) {
    return '의약학';
  }
  if (v.includes('자연') || v.includes('공학') || v.includes('이학')) return '자연';
  if (v.includes('인문') || v.includes('사회')) return '인문';
  return '통합';
}

function parseOptionalNumber(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

export interface CsvImportResult {
  bundle: DatasetBundle;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: string[];
}

export function importCutlineCsv(
  csvText: string,
  existing: DatasetBundle
): CsvImportResult {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return {
      bundle: existing,
      addedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errors: ['CSV 파일에 헤더와 데이터 행이 필요합니다.'],
    };
  }

  const headers = rows[0].map((h) => h.trim());
  const col = (name: string) => headers.indexOf(name);
  const idxDeptName = col('departmentName');
  const idxUnivName = col('universityName');
  if (idxDeptName === -1 || idxUnivName === -1) {
    return {
      bundle: existing,
      addedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errors: ['필수 컬럼(universityName, departmentName)이 없습니다. 템플릿 형식을 확인해주세요.'],
    };
  }

  const univMap = new Map(existing.universities.map((u) => [u.id, { ...u }]));
  const univByName = new Map(existing.universities.map((u) => [u.name, u.id]));
  const deptMap = new Map(existing.departments.map((d) => [d.id, { ...d }]));
  const formulaIds = new Set(existing.formulas.map((f) => f.id));

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const get = (name: string): string => {
      const idx = col(name);
      return idx >= 0 && idx < cells.length ? cells[idx].trim() : '';
    };

    const univName = get('universityName');
    const deptName = get('departmentName');
    if (!univName || !deptName) {
      skippedCount++;
      continue;
    }

    let univId = get('universityId') || univByName.get(univName) || `univ-${slugifyId(univName)}`;
    if (!univMap.has(univId)) {
      univMap.set(univId, {
        id: univId,
        name: univName,
        region: parseRegion(get('region')),
      });
      univByName.set(univName, univId);
    }

    const group = parseGroup(get('group'));
    const admissionType = get('admissionType') || '일반전형';
    const deptId =
      get('id') ||
      `${univId}-${slugifyId(deptName)}-${group}-${slugifyId(admissionType)}`;
    const rawFormulaId = get('formulaId');
    if (rawFormulaId && !formulaIds.has(rawFormulaId)) {
      errors.push(`${r + 1}행(${univName} ${deptName}): 알 수 없는 formulaId '${rawFormulaId}' — 백분위 근사 모드로 대체됩니다.`);
    }
    const validFormulaId = rawFormulaId && formulaIds.has(rawFormulaId) ? rawFormulaId : undefined;

    const reqMathRaw = get('requiredMath');
    const reqMath = reqMathRaw
      ? (reqMathRaw
          .split(/[|,/]/)
          .map((s) => s.trim())
          .filter((s) => s === '미적분' || s === '기하' || s === '확률과 통계') as ('미적분' | '기하' | '확률과 통계')[])
      : undefined;

    const reqInqRaw = get('requiredInquiryCategory');
    const reqInq = reqInqRaw === '과탐' || reqInqRaw === '사탐' ? reqInqRaw : undefined;

    const existingDept = deptMap.get(deptId);
    const entry: DepartmentEntry = {
      id: deptId,
      universityId: univId,
      college: get('college') || existingDept?.college || '단과대 미지정',
      name: deptName,
      group,
      track: parseTrack(get('track'), deptName),
      admissionType,
      formulaId: validFormulaId ?? existingDept?.formulaId,
      override:
        reqMath?.length || reqInq
          ? {
              ...(existingDept?.override ?? {}),
              ...(reqMath?.length ? { requiredMath: reqMath } : {}),
              ...(reqInq ? { requiredInquiryCategory: reqInq } : {}),
            }
          : existingDept?.override,
      nonCsatFactor: get('nonCsatFactor') || existingDept?.nonCsatFactor,
      prevYear: {
        year: parseOptionalNumber(get('year')) ?? existingDept?.prevYear.year ?? 2026,
        quota: parseOptionalNumber(get('quota')) ?? existingDept?.prevYear.quota ?? 20,
        competitionRate:
          parseOptionalNumber(get('competitionRate')) ?? existingDept?.prevYear.competitionRate,
        additionalPassRank:
          parseOptionalNumber(get('additionalPassRank')) ??
          existingDept?.prevYear.additionalPassRank,
        cut70Score:
          parseOptionalNumber(get('cut70Score')) ?? existingDept?.prevYear.cut70Score,
        cut70PercentileAvg:
          parseOptionalNumber(get('cut70PercentileAvg')) ??
          existingDept?.prevYear.cut70PercentileAvg,
      },
      dataSource:
        get('dataSource') === '공식입결' || get('dataSource') === '참고샘플'
          ? (get('dataSource') as '공식입결' | '참고샘플')
          : '사용자입력',
    };

    if (existingDept) {
      updatedCount++;
    } else {
      addedCount++;
    }
    deptMap.set(deptId, entry);
  }

  return {
    bundle: {
      ...existing,
      updatedAt: new Date().toISOString().slice(0, 10),
      universities: Array.from(univMap.values()),
      departments: Array.from(deptMap.values()),
    },
    addedCount,
    updatedCount,
    skippedCount,
    errors,
  };
}

/**
 * 공공데이터포털 '전국대학별학과정보표준데이터.csv' 임포터
 * - 기존에 정밀 환산식/입결이 등록된 학과는 덮어쓰지 않고 유지하며, 미등록 전국 대학/학과 뼈대를 추가합니다.
 */
export function importPublicCatalogCsv(
  csvText: string,
  existing: DatasetBundle
): CsvImportResult {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return {
      bundle: existing,
      addedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errors: ['공공데이터 CSV에 데이터가 없습니다.'],
    };
  }

  const headers = rows[0].map((h) => h.trim());
  const findCol = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxUnivName = findCol(['학교명', '대학명']);
  const idxDeptName = findCol(['학부_과(전공)명', '학과명', '모집단위명']);
  if (idxUnivName === -1 || idxDeptName === -1) {
    return {
      bundle: existing,
      addedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errors: [
        '공공데이터포털 표준 컬럼(학교명, 학과명/학부_과(전공)명)을 찾지 못했습니다.',
      ],
    };
  }

  const idxUnivType = findCol(['대학구분명', '학교구분명', '학교종류']);
  const idxStatus = findCol(['학과상태명', '학적상태']);
  const idxRegion = findCol(['시도명', '시도', '지역명']);
  const idxCollege = findCol(['단과대학명']);
  const idxQuota = findCol(['입학정원수', '모집정원수']);
  const idxTrack = findCol(['표준분류대계열명', '대계열명', '계열']);

  const univMap = new Map<string, UniversityRecord>(
    existing.universities.map((u) => [u.id, { ...u }])
  );
  const univByName = new Map(existing.universities.map((u) => [u.name, u.id]));
  const deptMap = new Map(existing.departments.map((d) => [d.id, d]));
  const existingNameKey = new Set(
    existing.departments.map((d) => {
      const uName = univMap.get(d.universityId)?.name ?? d.universityId;
      return `${uName}::${d.name}`;
    })
  );

  let addedCount = 0;
  let skippedCount = 0;

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const getAt = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx].trim() : '');

    const univType = getAt(idxUnivType);
    // 전문대학/대학원 제외 (값이 비어있지 않고 '대학'이 아닌 경우만 필터링)
    if (univType && (univType.includes('전문') || univType.includes('대학원'))) {
      skippedCount++;
      continue;
    }

    const status = getAt(idxStatus);
    if (status && (status.includes('폐과') || status.includes('폐지') || status.includes('통폐합'))) {
      skippedCount++;
      continue;
    }

    const univName = getAt(idxUnivName);
    const deptName = getAt(idxDeptName);
    const trackRaw = getAt(idxTrack);
    if (!univName || !deptName || isExcludedNonCsat(trackRaw, deptName)) {
      skippedCount++;
      continue;
    }

    let univId = univByName.get(univName);
    if (!univId) {
      univId = `univ-${slugifyId(univName)}`;
      let suffix = 1;
      while (univMap.has(univId)) {
        univId = `univ-${slugifyId(univName)}-${suffix++}`;
      }
      univMap.set(univId, {
        id: univId,
        name: univName,
        region: parseRegion(getAt(idxRegion)),
      });
      univByName.set(univName, univId);
    }

    const dedupKey = `${univName}::${deptName}`;
    if (existingNameKey.has(dedupKey)) {
      skippedCount++;
      continue;
    }
    existingNameKey.add(dedupKey);

    const quota = parseOptionalNumber(getAt(idxQuota)) ?? 30;
    const deptId = `pub-${univId}-${slugifyId(deptName)}-${addedCount}`;
    deptMap.set(deptId, {
      id: deptId,
      universityId: univId,
      college: getAt(idxCollege) || '단과대학',
      name: deptName,
      group: '가',
      track: parseTrack(trackRaw, deptName),
      admissionType: '정시 일반전형',
      prevYear: {
        year: 2026,
        quota: quota > 0 ? quota : 20,
      },
      dataSource: '참고샘플',
      note: '공공데이터포털 학과 목록 임포트 (입결/환산식 추가 입력 필요)',
    });
    addedCount++;
  }

  return {
    bundle: {
      ...existing,
      updatedAt: new Date().toISOString().slice(0, 10),
      universities: Array.from(univMap.values()),
      departments: Array.from(deptMap.values()),
    },
    addedCount,
    updatedCount: 0,
    skippedCount,
    errors: [],
  };
}

export function exportDatasetJson(bundle: DatasetBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function importDatasetJson(jsonText: string): {
  bundle: DatasetBundle | null;
  errors: string[];
} {
  try {
    const parsed = JSON.parse(jsonText) as DatasetBundle;
    if (
      !parsed ||
      !Array.isArray(parsed.universities) ||
      !Array.isArray(parsed.formulas) ||
      !Array.isArray(parsed.departments) ||
      !Array.isArray(parsed.conversionTables) ||
      !parsed.examStats
    ) {
      return {
        bundle: null,
        errors: ['유효한 CollegeGo 데이터셋 JSON 구조가 아닙니다.'],
      };
    }
    const report = validateDataset(parsed);
    if (!report.valid) {
      return { bundle: null, errors: report.errors };
    }
    return { bundle: parsed, errors: [] };
  } catch (err) {
    return {
      bundle: null,
      errors: [`JSON 파싱 실패: ${err instanceof Error ? err.message : String(err)}`],
    };
  }
}
