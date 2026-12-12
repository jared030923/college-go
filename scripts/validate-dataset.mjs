import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DATASET } from '../src/data/index.ts';
import { validateDataset } from '../src/engine/validator.ts';

const targetArg = process.argv[2];
let dataset = DEFAULT_DATASET;
let label = 'DEFAULT_DATASET (src/data)';

if (targetArg) {
  const fullPath = path.resolve(targetArg);
  if (!fs.existsSync(fullPath)) {
    console.error(`파일을 찾을 수 없습니다: ${fullPath}`);
    process.exit(1);
  }
  dataset = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  label = fullPath;
}

const report = validateDataset(dataset);
console.log(`=== 데이터셋 검증 결과 (${label}) ===`);
console.log(
  `대학 ${report.stats.universities}개교 | 환산식 ${report.stats.formulas}개 | 변표 ${report.stats.conversionTables}개 | 학과 ${report.stats.departments}개`
);
console.log(
  `예측 가능 분류: 정밀환산 ${report.stats.preciseReadyCount}건 | 백분위근사 ${report.stats.percentileApproxCount}건 | 입결미등록 ${report.stats.noCutlineCount}건`
);

if (report.warnings.length > 0) {
  console.warn('\n[경고]');
  report.warnings.forEach((w) => console.warn(`- ${w}`));
}

if (!report.valid) {
  console.error('\n[오류]');
  report.errors.forEach((e) => console.error(`- ${e}`));
  process.exit(1);
}

console.log('\n검증 통과 (오류 0건)');
