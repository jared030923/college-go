import React, { useMemo } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FormulaProfile,
  PortfolioSlots,
  PredictionResult,
  SingleFormulaSpec,
} from '../engine/types.ts';
import { getVerdictBadgeStyle } from './verdictStyles.ts';

interface CompareModalProps {
  items: PredictionResult[];
  formulas: FormulaProfile[];
  portfolioSlots: PortfolioSlots;
  onTogglePortfolio: (result: PredictionResult) => void;
  onRemove: (deptId: string) => void;
  onSelectDepartment: (univId: string, deptId: string) => void;
  onClose: () => void;
}

function getPrimarySpec(formula?: FormulaProfile): SingleFormulaSpec | undefined {
  if (!formula) return undefined;
  return formula.kind === 'single' ? formula.spec : formula.variants[0];
}

function formatMetric(spec?: SingleFormulaSpec): string {
  if (!spec) return '-';
  if (spec.avgGradeTable) return '4영역 평균등급';
  const k = spec.koreanMetric === 'percentile' ? '백분위' : spec.koreanMetric === 'stdScoreRatio' ? '최고표점비' : '표점';
  const i =
    spec.inquiryMetric === 'convertedStdScore'
      ? '자체변표'
      : spec.inquiryMetric === 'percentile'
        ? '백분위'
        : '표점';
  return `국·수 ${k} / 탐 ${spec.inquiryCount}과목(${i})`;
}

function formatWeights(formula?: FormulaProfile): string {
  if (!formula) return '-';
  if (formula.kind === 'bestOf') {
    return `${formula.variants.length}개 조합 중 유리안 (${formula.variants.map((v) => v.label).join(' / ')})`;
  }
  const s = formula.spec;
  if (s.avgGradeTable) return `4영역 평균등급 (${s.scale}점)`;
  if (s.selectionMode === 'topN' && s.topNWeights) {
    return `${s.topNPool === 'kme' ? '국·수·영' : '상위'} ${s.topNCount}개 (${s.topNWeights.join('/')}%)`;
  }
  const w = s.weights;
  if (s.scoringBase === 'rawWeighted') {
    return `원점수 가중 (국×${w.korean} · 수×${w.math} · 탐×${w.inquiry})`;
  }
  return `국${w.korean} / 수${w.math} / 영${w.english ?? 0} / 탐${w.inquiry}%`;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  items,
  formulas,
  portfolioSlots,
  onTogglePortfolio,
  onRemove,
  onSelectDepartment,
  onClose,
}) => {
  const formulaMap = useMemo(
    () => new Map(formulas.map((f) => [f.id, f])),
    [formulas]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">
              관심 학과 나란히 비교 ({items.length}/4)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="비교 창 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-auto p-4">
          <table className="w-full min-w-[640px] table-fixed border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-20 w-24 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-500 sm:w-32 sm:px-3">비교 항목</th>
                {items.map((r) => {
                  const g = r.department.group;
                  const isOutGroup = g === '군외';
                  const isAdded = !isOutGroup && portfolioSlots[g] === r.department.id;
                  return (
                    <th key={r.department.id} className="px-3 py-2.5 align-top">
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <div className="mb-1 flex items-center gap-1">
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                              {g === '군외' ? '군외' : `${g}군`}
                            </span>
                            <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              {r.department.track}
                            </span>
                          </div>
                          <div className="truncate font-bold text-slate-900">
                            {r.university.name}
                          </div>
                          <div className="truncate font-medium text-slate-700">
                            {r.department.name}
                          </div>
                          <div className="truncate text-[10px] font-normal text-slate-400">
                            {r.department.admissionType}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove(r.department.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="비교에서 제거"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        <button
                          type="button"
                          disabled={isOutGroup}
                          onClick={() => onTogglePortfolio(r)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                            isOutGroup
                              ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                              : isAdded
                                ? 'bg-indigo-600 text-white'
                                : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <BookmarkCheck className="h-3 w-3" />
                              담김
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="h-3 w-3" />
                              {isOutGroup ? '군외' : `${g}군 담기`}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDepartment(r.university.id, r.department.id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-3 w-3" />
                          상세
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-600 sm:px-3">
                  합격 판정
                </td>
                {items.map((r) => (
                  <td key={r.department.id} className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${getVerdictBadgeStyle(
                        r.verdict
                      )}`}
                    >
                      {r.verdict}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-500">
                      ({r.mode === 'precise' ? '정밀' : r.mode === 'percentile-approx' ? '백분위' : '미등록'})
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-600 sm:px-3">
                  점수 · 70%컷 비교
                </td>
                {items.map((r) => {
                  const cut = r.adjustedCut70Score ?? r.cut70Score;
                  return (
                    <td key={r.department.id} className="px-3 py-2.5 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {r.myScore !== null
                          ? `${r.myScore.toFixed(2)} / ${r.scale ?? '-'}`
                          : `백분위 ${r.myPercentileAvg.toFixed(1)}%`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {cut !== null
                          ? `${r.adjustedCut70Score ? '2027보정 컷' : '2026 컷'} ${cut.toFixed(2)}`
                          : r.cut70PercentileAvg !== null
                            ? `2026 백분위컷 ${r.cut70PercentileAvg}%`
                            : '컷 미등록'}
                      </div>
                      <div
                        className={`text-[11px] font-bold ${
                          (r.scoreDiffFrom70 ?? r.percentileDiffFrom70 ?? 0) >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {r.scoreDiffFrom70 !== null
                          ? `컷 대비 ${r.scoreDiffFrom70 > 0 ? '+' : ''}${r.scoreDiffFrom70.toFixed(2)}점`
                          : r.percentileDiffFrom70 !== null
                            ? `백분위 ${r.percentileDiffFrom70 > 0 ? '+' : ''}${r.percentileDiffFrom70.toFixed(1)}%p`
                            : '-'}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-600 sm:px-3">
                  반영비율 · 지표
                </td>
                {items.map((r) => {
                  const formula = r.department.formulaId
                    ? formulaMap.get(r.department.formulaId)
                    : undefined;
                  const spec = getPrimarySpec(formula);
                  return (
                    <td key={r.department.id} className="px-3 py-2.5">
                      <div className="font-medium text-slate-800">{formatWeights(formula)}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {formatMetric(spec)}
                        {r.department.convTableStatus === '미공지' ? ' · 참고변표' : ''}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-600 sm:px-3">
                  영어 · 한국사 기여
                </td>
                {items.map((r) => {
                  const eng = r.breakdown.find((b) => b.area === '영어');
                  const hist = r.breakdown.find((b) => b.area === '한국사');
                  return (
                    <td key={r.department.id} className="px-3 py-2.5 text-[11px]">
                      <div>
                        영어: {eng ? `${eng.weightLabel} (${eng.contribution >= 0 ? '+' : ''}${eng.contribution})` : '미반영/평균포함'}
                      </div>
                      <div className="text-slate-500">
                        한국사: {hist ? `${hist.weightLabel} (${hist.contribution >= 0 ? '+' : ''}${hist.contribution})` : '-'}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-600 sm:px-3">
                  가산점 · 필수조건
                </td>
                {items.map((r) => (
                  <td key={r.department.id} className="px-3 py-2.5">
                    {!r.eligible ? (
                      <div className="font-semibold text-rose-600">
                        {r.ineligibleReasons.join(', ')}
                      </div>
                    ) : r.advantageTags.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {r.advantageTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400">별도 가산/제한 없음</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 font-semibold text-slate-600 sm:px-3">
                  정원 · 경쟁 · 주의사항
                </td>
                {items.map((r) => (
                  <td key={r.department.id} className="px-3 py-2.5 text-[11px] tabular-nums">
                    <div>
                      2027 정원 {r.department.prevYear.quota}명
                      {r.department.prevYear.competitionRate !== undefined
                        ? ` · 경쟁 ${r.department.prevYear.competitionRate}:1`
                        : ''}
                      {r.department.prevYear.additionalPassRank !== undefined
                        ? ` · 충원 ${r.department.prevYear.additionalPassRank}위`
                        : ''}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {r.department.isGroupMoved && (
                        <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">
                          군 이동
                        </span>
                      )}
                      {r.department.nonCsatFactor && r.department.nonCsatFactor !== '없음' && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                          {r.department.nonCsatFactor}
                        </span>
                      )}
                      {r.department.isCarryoverOnly && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          수시이월 전용
                        </span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
