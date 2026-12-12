import fs from 'node:fs';
import path from 'node:path';
import {
  decodeCsvBuffer,
  importPublicCatalogCsv,
} from '../src/engine/csvAdapter.ts';
import { DEFAULT_DATASET } from '../src/data/index.ts';

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error(
    '사용법: node scripts/import-public-data.mjs <공공데이터포털_CSV_경로> [출력_JSON_경로]'
  );
  process.exit(1);
}

const inputPath = path.resolve(args[0]);
const outputPath = path.resolve(args[1] ?? 'public-imported-dataset.json');

if (!fs.existsSync(inputPath)) {
  console.error(`입력 파일을 찾을 수 없습니다: ${inputPath}`);
  process.exit(1);
}

const buffer = fs.readFileSync(inputPath);
const csvText = decodeCsvBuffer(
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
);

const result = importPublicCatalogCsv(csvText, DEFAULT_DATASET);
if (result.errors.length > 0) {
  console.error('임포트 오류:', result.errors.join('\n'));
  process.exit(1);
}

fs.writeFileSync(outputPath, JSON.stringify(result.bundle, null, 2), 'utf8');
console.log(
  `임포트 완료: 총 대학 ${result.bundle.universities.length}개교, 총 학과 ${result.bundle.departments.length}개 (신규 추가 ${result.addedCount}건, 건너뜀 ${result.skippedCount}건)`
);
console.log(`저장 위치: ${outputPath}`);
