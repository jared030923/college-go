import type { DatasetBundle } from './types.ts';

export interface DatasetValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    universities: number;
    formulas: number;
    conversionTables: number;
    departments: number;
    preciseReadyCount: number;
    percentileApproxCount: number;
    noCutlineCount: number;
  };
}

export function validateDataset(bundle: DatasetBundle): DatasetValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const univIds = new Set<string>();
  for (const u of bundle.universities) {
    if (!u.id || !u.name) {
      errors.push(`대학 항목에 id 또는 name 누락: ${JSON.stringify(u)}`);
      continue;
    }
    if (univIds.has(u.id)) {
      errors.push(`중복된 대학 ID: ${u.id}`);
    }
    univIds.add(u.id);
  }

  const tableIds = new Set<string>();
  for (const t of bundle.conversionTables) {
    if (!t.id) {
      errors.push('변환표준점수 테이블 id 누락');
      continue;
    }
    if (tableIds.has(t.id)) {
      errors.push(`중복된 변환표준점수 ID: ${t.id}`);
    }
    tableIds.add(t.id);
  }

  const formulaIds = new Set<string>();
  for (const f of bundle.formulas) {
    if (!f.id) {
      errors.push('환산식 id 누락');
      continue;
    }
    if (formulaIds.has(f.id)) {
      errors.push(`중복된 환산식 ID: ${f.id}`);
    }
    formulaIds.add(f.id);

    if (!univIds.has(f.universityId)) {
      errors.push(`환산식 '${f.id}'가 존재하지 않는 대학 '${f.universityId}'를 참조함`);
    }

    const specs = f.kind === 'single' ? [f.spec] : f.variants;
    for (const s of specs) {
      if (s.scale <= 0) {
        errors.push(`환산식 '${f.id}'의 만점(scale)은 0보다 커야 함`);
      }
      if (
        s.inquiryMetric === 'convertedStdScore' &&
        (!s.conversionTableId || !tableIds.has(s.conversionTableId))
      ) {
        errors.push(
          `환산식 '${f.id}'(${s.label})가 존재하지 않는 변표 '${s.conversionTableId ?? '없음'}'를 참조함`
        );
      }
    }
  }

  const deptIds = new Set<string>();
  let preciseReadyCount = 0;
  let percentileApproxCount = 0;
  let noCutlineCount = 0;

  for (const d of bundle.departments) {
    if (!d.id || !d.name) {
      errors.push(`모집단위 id 또는 name 누락: ${JSON.stringify(d)}`);
      continue;
    }
    if (deptIds.has(d.id)) {
      errors.push(`중복된 모집단위 ID: ${d.id}`);
    }
    deptIds.add(d.id);

    if (!univIds.has(d.universityId)) {
      errors.push(`모집단위 '${d.id}'(${d.name})가 없는 대학 '${d.universityId}' 참조`);
    }

    if (d.formulaId && !formulaIds.has(d.formulaId)) {
      errors.push(`모집단위 '${d.id}'(${d.name})가 없는 환산식 '${d.formulaId}' 참조`);
    }

    if (!['가', '나', '다', '군외'].includes(d.group)) {
      errors.push(`모집단위 '${d.id}'의 모집군('${d.group}')이 유효하지 않음`);
    }

    if (d.prevYear.quota <= 0 && !d.isCarryoverOnly) {
      warnings.push(`모집단위 '${d.id}'(${d.name})의 모집인원(quota)이 0 이하입니다.`);
    }

    if (
      d.prevYear.cut70PercentileAvg !== undefined &&
      (d.prevYear.cut70PercentileAvg < 0 || d.prevYear.cut70PercentileAvg > 100)
    ) {
      errors.push(
        `모집단위 '${d.id}'의 백분위 70% 컷(${d.prevYear.cut70PercentileAvg})이 0~100 범위를 벗어남`
      );
    }

    if (d.formulaId && d.prevYear.cut70Score !== undefined) {
      preciseReadyCount++;
    } else if (d.prevYear.cut70PercentileAvg !== undefined) {
      percentileApproxCount++;
    } else {
      noCutlineCount++;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      universities: bundle.universities.length,
      formulas: bundle.formulas.length,
      conversionTables: bundle.conversionTables.length,
      departments: bundle.departments.length,
      preciseReadyCount,
      percentileApproxCount,
      noCutlineCount,
    },
  };
}
