import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_EXAM_STATS } from '../src/data/examStats.ts';
import { calculateUniversityScore } from '../src/engine/calculator.ts';
import { parseCsv, toCsv } from '../src/engine/csvAdapter.ts';
import { lookupStdFromPercentile } from '../src/engine/scoreLookup.ts';

const MASTER_DEPTS_PATH = path.resolve('data/master/departments.csv');
const DATASET_JSON_PATH = path.resolve('src/data/generated/masterDataset.json');

function parseArgs(argv) {
  let patchPath = null;
  let dryRun = false;
  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (!arg.startsWith('-')) {
      patchPath = path.resolve(arg);
    }
  }
  if (!patchPath) {
    console.error('Usage: node scripts/patch-cutlines.mjs <patch.json> [--dry-run]');
    process.exit(1);
  }
  return { patchPath, dryRun };
}

function parseOptionalNumber(val, field, rowId, { min = -Infinity, max = Infinity, gt = -Infinity } = {}) {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  assert.ok(
    Number.isFinite(num) && num >= min && num <= max && num > gt,
    `Invalid ${field} for ${rowId}: ${val}`
  );
  return num;
}

function buildSyntheticScore(pct, track) {
  const k = lookupStdFromPercentile('국어', pct);
  const m = lookupStdFromPercentile('수학', pct);
  const isScience = track === '자연' || track === '의약';
  const subj1 = isScience ? '물리학Ⅰ' : '생활과 윤리';
  const subj2 = isScience ? '지구과학Ⅰ' : '사회·문화';
  const cat = isScience ? '과탐' : '사탐';
  const i1 = lookupStdFromPercentile(subj1, pct);
  const i2 = lookupStdFromPercentile(subj2, pct);

  return {
    korean: { subject: '언어와 매체', stdScore: k.stdScore, percentile: pct, grade: k.grade },
    math: { subject: '미적분', stdScore: m.stdScore, percentile: pct, grade: m.grade },
    english: { grade: 2 },
    history: { grade: 2 },
    inquiry1: { category: cat, subject: subj1, stdScore: i1.stdScore, percentile: pct, grade: i1.grade },
    inquiry2: { category: cat, subject: subj2, stdScore: i2.stdScore, percentile: pct, grade: i2.grade },
  };
}

function formatNum(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function main() {
  const { patchPath, dryRun } = parseArgs(process.argv.slice(2));
  assert.ok(fs.existsSync(patchPath), `Patch file not found: ${patchPath}`);
  assert.ok(fs.existsSync(MASTER_DEPTS_PATH), `Master CSV not found: ${MASTER_DEPTS_PATH}`);
  assert.ok(fs.existsSync(DATASET_JSON_PATH), `Dataset JSON not found: ${DATASET_JSON_PATH}`);

  const rawPatch = JSON.parse(fs.readFileSync(patchPath, 'utf8').replace(/^\uFEFF/, ''));
  const items = Array.isArray(rawPatch) ? rawPatch : rawPatch.items;
  assert.ok(Array.isArray(items), 'Patch JSON must be an array or { items: [...] }');

  const dataset = JSON.parse(fs.readFileSync(DATASET_JSON_PATH, 'utf8'));
  const deptById = new Map(dataset.departments.map((d) => [d.id, d]));
  const formulaById = new Map(dataset.formulas.map((f) => [f.id, f]));

  const csvRaw = fs.readFileSync(MASTER_DEPTS_PATH, 'utf8');
  const table = parseCsv(csvRaw);
  const headers = table[0];
  const rows = table.slice(1);
  const col = Object.fromEntries(headers.map((h, i) => [h, i]));

  const rowIdxById = new Map();
  rows.forEach((r, idx) => rowIdxById.set(r[col.dept_row_id], idx));

  const seenIds = new Set();
  const stats = {
    totalItems: items.length,
    updated: 0,
    skippedExisting: 0,
    scaleAdjustedToPct: 0,
    metaOnlyUpdated: 0,
  };
  const scaleMismatchUnivs = new Map();

  for (const item of items) {
    const id = String(item.dept_row_id ?? '').trim();
    const expectedUniv = String(item.university_name ?? '').trim();
    assert.ok(id, 'Patch item missing dept_row_id');
    assert.ok(!seenIds.has(id), `Duplicate dept_row_id in patch: ${id}`);
    seenIds.add(id);

    const rowIdx = rowIdxById.get(id);
    assert.ok(rowIdx !== undefined, `dept_row_id not found in departments.csv: ${id}`);
    const row = rows[rowIdx];

    const actualUniv = row[col.university_name];
    assert.equal(
      actualUniv,
      expectedUniv,
      `University mismatch for ${id}: expected '${expectedUniv}', got '${actualUniv}'`
    );

    const cutScore = parseOptionalNumber(item.cut70_score, 'cut70_score', id, { gt: 0 });
    const cutPct = parseOptionalNumber(item.cut70_percentile_avg, 'cut70_percentile_avg', id, { min: 0, max: 100 });
    const compRate = parseOptionalNumber(item.competition_rate, 'competition_rate', id, { min: 0 });
    const addRank = parseOptionalNumber(item.additional_pass_rank, 'additional_pass_rank', id, { min: 0 });

    const existingScore = row[col.cut70_score];
    const existingPct = row[col.cut70_percentile_avg];
    const hasExistingCut = existingScore !== '' || existingPct !== '';

    if (hasExistingCut && item.overwrite !== true) {
      stats.skippedExisting++;
      continue;
    }

    let finalScore = cutScore;
    let scaleMismatchNote = '';

    // Scale validation guard when both cut70_score and cut70_percentile_avg exist
    if (cutScore !== undefined && cutPct !== undefined) {
      const dsDept = deptById.get(id);
      const formula = dsDept ? formulaById.get(dsDept.formulaId) : undefined;
      if (formula) {
        const synth = buildSyntheticScore(cutPct, dsDept.track);
        const calc = calculateUniversityScore(
          synth,
          formula,
          dsDept.override,
          DEFAULT_EXAM_STATS,
          dataset.conversionTables
        );
        if (calc.scale > 0 && Math.abs(calc.totalScore - cutScore) / calc.scale > 0.08) {
          finalScore = undefined;
          scaleMismatchNote = `2026 환산 ${formatNum(cutScore)}점(2027 환산척도 상이로 백분위 70%컷 기준 적용)`;
          stats.scaleAdjustedToPct++;
          const uKey = `${actualUniv} (rule=${dsDept.formulaId}, 2026=${formatNum(cutScore)} vs 2027calc=${formatNum(calc.totalScore)}/scale=${calc.scale})`;
          scaleMismatchUnivs.set(actualUniv, (scaleMismatchUnivs.get(actualUniv) ?? 0) + 1);
          if (!scaleMismatchUnivs.has(`${actualUniv}__sample`)) {
            scaleMismatchUnivs.set(`${actualUniv}__sample`, uKey);
          }
        }
      }
    }

    const hasNewCut = finalScore !== undefined || cutPct !== undefined;
    if (finalScore !== undefined) row[col.cut70_score] = formatNum(finalScore);
    else if (item.overwrite === true) row[col.cut70_score] = '';

    if (cutPct !== undefined) row[col.cut70_percentile_avg] = formatNum(cutPct);
    else if (item.overwrite === true) row[col.cut70_percentile_avg] = '';

    if (compRate !== undefined && (row[col.competition_rate] === '' || item.overwrite === true)) {
      row[col.competition_rate] = formatNum(compRate);
    }
    if (addRank !== undefined && (row[col.additional_pass_rank] === '' || item.overwrite === true)) {
      row[col.additional_pass_rank] = formatNum(addRank);
    }

    const sourceLabel = String(item.source_label ?? '2026 어디가 공식 70%컷').trim();
    const noteSuffix = String(item.note_suffix ?? '').trim();
    const parts = [sourceLabel];
    const metrics = [];
    if (finalScore !== undefined) metrics.push(`환산 ${formatNum(finalScore)}`);
    if (cutPct !== undefined) metrics.push(`백분위 ${formatNum(cutPct)}`);
    if (compRate !== undefined) metrics.push(`경쟁률 ${formatNum(compRate)}`);
    if (addRank !== undefined) metrics.push(`충원 ${formatNum(addRank)}`);
    if (metrics.length > 0) parts.push(`(${metrics.join(', ')})`);
    if (scaleMismatchNote) parts.push(scaleMismatchNote);
    if (noteSuffix) parts.push(noteSuffix);

    if (hasNewCut) {
      row[col.prev_year] = '2026';
      row[col.data_status] = '확정';
      row[col.raw_cut70_note] = parts.join(' ').trim();
      stats.updated++;
    } else if (compRate !== undefined || addRank !== undefined) {
      row[col.prev_year] = '2026';
      if (noteSuffix) row[col.raw_cut70_note] = parts.join(' ').trim();
      stats.metaOnlyUpdated++;
    }
  }

  console.log(`patch-cutlines${dryRun ? ' [DRY-RUN]' : ''}:`);
  console.log(
    `  items=${stats.totalItems} | updated=${stats.updated} | scaleAdjustedToPct=${stats.scaleAdjustedToPct} | skippedExisting=${stats.skippedExisting} | metaOnly=${stats.metaOnlyUpdated}`
  );
  for (const [k, v] of scaleMismatchUnivs.entries()) {
    if (!k.endsWith('__sample')) {
      console.log(`  [scale-guard] ${k}: ${v}건 백분위 전용 전환 (${scaleMismatchUnivs.get(`${k}__sample`)})`);
    }
  }

  if (!dryRun && (stats.updated > 0 || stats.metaOnlyUpdated > 0)) {
    fs.writeFileSync(MASTER_DEPTS_PATH, toCsv(headers, rows), 'utf8');
    console.log(`  wrote ${path.relative(process.cwd(), MASTER_DEPTS_PATH)}`);
  }
}

main();
