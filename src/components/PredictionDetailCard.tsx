import React from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Edit3,
  Info,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import type { PortfolioSlots, PredictionResult } from '../engine/types.ts';
import { getVerdictBadgeStyle, getVerdictBannerStyle } from './verdictStyles.ts';

interface PredictionDetailCardProps {
  result: PredictionResult | null;
  siblingResults?: PredictionResult[];
  onSelectDepartment?: (deptId: string) => void;
  portfolioSlots: PortfolioSlots;
  onTogglePortfolio: (result: PredictionResult) => void;
  onEditDepartment: (result: PredictionResult) => void;
  compareIds?: string[];
  onToggleCompare?: (deptId: string) => void;
}

function formatDiff(val: number | null, suffix = '점'): string {
  if (val === null) return '-';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}${suffix}`;
}

export const PredictionDetailCard: React.FC<PredictionDetailCardProps> = ({
  result,
  siblingResults = [],
  onSelectDepartment,
  portfolioSlots,
  onTogglePortfolio,
  onEditDepartment,
  compareIds = [],
  onToggleCompare,
}) => {
  if (!result) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <Info className="mb-3 h-10 w-10 text-slate-300" />
        <h3 className="text-base font-semibold text-slate-700">
          대학과 학과를 선택하세요
        </h3>
        <p className="mt-1 max-w-sm text-xs text-slate-500">
          좌측에서 원하는 대학과 모집단위를 선택하면 해당 학과의 세부 조건(반영비율·가산점·필수과목·변표)을 적용한 합격 예측 리포트가 표시됩니다.
        </p>
      </div>
    );
  }

  const { department, university } = result;
  const deptGroup = department.group;
  const isOutGroup = deptGroup === '군외';
  const isInPortfolio = deptGroup !== '군외' && portfolioSlots[deptGroup] === department.id;
  const isCompared = compareIds.includes(department.id);
  const compareDisabled = !isCompared && compareIds.length >= 4;

  // Compute gauge position if in precise mode
  let markerPct: number | null = null;
  if (
    result.mode === 'precise' &&
    result.myScore !== null &&
    result.estimatedFinalPassCut !== null &&
    result.estimatedFirstPassCut !== null
  ) {
    const low = result.estimatedFinalPassCut - (result.scale ?? 1000) * 0.012;
    const high = result.estimatedFirstPassCut + (result.scale ?? 1000) * 0.012;
    const rawPct = ((result.myScore - low) / (high - low)) * 100;
    markerPct = Math.min(97, Math.max(3, rawPct));
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
              {department.group === '군외' ? '군외' : `${department.group}군`}
            </span>
            {department.isCarryoverOnly && (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                수시이월 시 모집
              </span>
            )}
            {department.convTableStatus === '미공지' && (
              <span className="rounded-md bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">
                2027 변표 미공지 — 참고 변표 적용
              </span>
            )}
            {department.isGroupMoved && (
              <span className="rounded-md bg-orange-100 px-2 py-0.5 font-semibold text-orange-800">
                2026→2027 군 이동
              </span>
            )}
            <span className="rounded-md bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">
              {department.admissionType}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
              {department.track}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-medium ${
                result.mode === 'precise'
                  ? 'bg-emerald-50 text-emerald-700'
                  : result.mode === 'percentile-approx'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-slate-100 text-slate-500'
              }`}
            >
              {result.mode === 'precise'
                ? '대학 환산식 정밀 예측'
                : result.mode === 'percentile-approx'
                  ? '백분위 근사 예측'
                  : '입결 미등록'}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                department.ruleStatus === '2027확정'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {department.ruleStatus === '2027확정'
                ? '2027 요강 반영'
                : '기존 패턴 참고'}
            </span>
            <span className="rounded-md border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500">
              입결: {department.dataSource}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            {university.name} {department.name}
          </h2>
          <p className="text-xs text-slate-500">
            {university.region} · {department.college} · {department.prevYear.year}학년도 입결 기준
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleCompare && (
            <button
              type="button"
              disabled={compareDisabled}
              onClick={() => onToggleCompare(department.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                isCompared
                  ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                  : compareDisabled
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={compareDisabled ? '최대 4개 학과까지 비교할 수 있습니다.' : undefined}
            >
              <Scale className="h-3.5 w-3.5" />
              {isCompared ? '비교됨' : '비교 담기'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditDepartment(result)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="h-3.5 w-3.5" />
            조건·입결 수정
          </button>
          <button
            type="button"
            disabled={isOutGroup}
            onClick={() => onTogglePortfolio(result)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              isOutGroup
                ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                : isInPortfolio
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
            }`}
            title={isOutGroup ? '군외 전형은 가·나·다군 3장 포트폴리오 제한과 무관하게 별도 지원합니다.' : undefined}
          >
            {isOutGroup ? (
              <>
                <BookmarkPlus className="h-4 w-4" />
                군외 별도지원
              </>
            ) : isInPortfolio ? (
              <>
                <BookmarkCheck className="h-4 w-4" />
                {department.group}군 담김
              </>
            ) : (
              <>
                <BookmarkPlus className="h-4 w-4" />
                {department.group}군에 담기
              </>
            )}
          </button>
        </div>
      </div>

      {/* Verdict Hero Banner */}
      <div
        className={`rounded-xl border p-4 ${getVerdictBannerStyle(result.verdict)}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${getVerdictBadgeStyle(
                result.verdict
              )}`}
            >
              {result.verdict}
            </span>
            <div>
              <div className="text-sm font-bold">
                {result.mode === 'precise' && result.scoreDiffFrom70 !== null
                  ? result.adjustedCut70Score != null
                    ? `2027 보정 70% 컷 대비 ${formatDiff(result.scoreDiffFrom70)}`
                    : `전년도 70% 컷 대비 ${formatDiff(result.scoreDiffFrom70)}`
                  : result.mode === 'percentile-approx' &&
                      result.percentileDiffFrom70 !== null
                    ? `백분위 70% 컷 대비 ${formatDiff(result.percentileDiffFrom70, '%p')}`
                    : result.verdict === '지원불가'
                      ? '필수 응시·자격 조건 미충족'
                      : '전년도 합격선 데이터가 아직 없습니다'}
              </div>
              <div className="text-xs opacity-80">
                {result.mode === 'precise'
                  ? `내 환산점수 ${result.myScore?.toFixed(2)}점 / ${result.scale}점 만점${
                      result.adjustedCut70Score != null && result.cutShift2026To2027 != null
                        ? ` (2026 원 컷 ${result.cut70Score}점, 표점변동 ${formatDiff(result.cutShift2026To2027)})`
                        : ''
                    }${
                      result.percentileDiffFrom70 !== null
                        ? ` · 참고: 국·수·탐 백분위 70%컷 대비 ${formatDiff(result.percentileDiffFrom70, '%p')}`
                        : ''
                    }`
                  : `내 국·수·탐 평균 백분위 ${result.myPercentileAvg.toFixed(2)}%`}
              </div>
            </div>
          </div>

          {result.turnoverRate !== null && (
            <div className="text-right text-xs">
              <div className="font-semibold">
                모집 {department.prevYear.quota}명 · 충원율 {result.turnoverRate}%
              </div>
              <div className="opacity-75">
                전년도 예비 {department.prevYear.additionalPassRank ?? 0}번
                {department.prevYear.competitionRate
                  ? ` · 경쟁률 ${department.prevYear.competitionRate}:1`
                  : ''}
              </div>
            </div>
          )}
        </div>

        {/* Cutline Gauge (Precise Mode) */}
        {markerPct !== null &&
          result.estimatedFinalPassCut !== null &&
          result.cut70Score !== null &&
          result.estimatedFirstPassCut !== null && (
            <div className="mt-4">
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-black/10">
                <div className="absolute inset-y-0 left-0 w-1/4 bg-rose-200/70" />
                <div className="absolute inset-y-0 left-1/4 w-1/4 bg-amber-200/70" />
                <div className="absolute inset-y-0 left-2/4 w-1/4 bg-sky-200/70" />
                <div className="absolute inset-y-0 left-3/4 w-1/4 bg-emerald-200/70" />
                <div
                  className="absolute top-0 h-3 w-1.5 -translate-x-1/2 rounded-full bg-slate-900 shadow"
                  style={{ left: `${markerPct}%` }}
                  title={`내 점수 ${result.myScore}`}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] font-medium tabular-nums opacity-85">
                <span>최종추합 추정 {result.estimatedFinalPassCut}</span>
                <span>
                  {result.adjustedCut70Score != null
                    ? `2027 보정 70%컷 ${result.adjustedCut70Score}`
                    : `70% 컷 ${result.cut70Score}`}
                </span>
                <span>최초합 추정 {result.estimatedFirstPassCut}</span>
              </div>
            </div>
          )}
      </div>

      {/* Warnings */}
      {!result.eligible && result.ineligibleReasons.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
          <div className="mb-1 flex items-center gap-1.5 font-bold">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            지원 불가 사유
          </div>
          <ul className="list-disc space-y-0.5 pl-5">
            {result.ineligibleReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {result.nonCsatWarning && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <span className="font-bold">수능 외 반영 요소 주의: </span>
            {result.nonCsatWarning.replace('수능 외 요소 반영: ', '')}
          </div>
        </div>
      )}

      {department.isGroupMoved && (
        <div className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
          <div>
            <span className="font-bold">2026→2027 모집군 변경 학과: </span>
            전년도와 모집군이 달라져 경쟁률·충원율·합격선이 변동될 수 있습니다.
            {department.note ? ` (${department.note})` : ''}
          </div>
        </div>
      )}

      {result.mode === 'precise' &&
        result.scoreDiffFrom70 !== null &&
        result.percentileDiffFrom70 !== null &&
        ((result.scoreDiffFrom70 >= 0 && result.percentileDiffFrom70 <= -2) ||
          (result.scoreDiffFrom70 < 0 && result.percentileDiffFrom70 >= 2)) && (
          <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div>
              <span className="font-bold">환산점수·백분위 방향 차이 안내: </span>
              2026→2027 표점 난이도 변화 또는 대학별 영역 반영비율·가산점 차이로 환산점수 여유({formatDiff(result.scoreDiffFrom70)})와 단순 백분위 평균({formatDiff(result.percentileDiffFrom70, '%p')})이 엇갈렸습니다. 아래 영역별 환산 상세 내역을 함께 확인하세요.
            </div>
          </div>
        )}

      {/* Key Comparison Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] text-slate-500">내 환산점수</div>
          <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
            {result.myScore !== null ? `${result.myScore.toFixed(2)}` : '미산출'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] text-slate-500">전년도 환산 70%컷</div>
          <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
            {result.cut70Score !== null ? `${result.cut70Score.toFixed(2)}` : '미등록'}
          </div>
          {result.adjustedCut70Score != null && result.cutShift2026To2027 != null && (
            <div className="mt-0.5 text-[11px] font-medium text-indigo-600 tabular-nums">
              2027 보정 {result.adjustedCut70Score.toFixed(2)} ({formatDiff(result.cutShift2026To2027)})
            </div>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] text-slate-500">내 국수탐 평균 백분위</div>
          <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
            {result.myPercentileAvg.toFixed(2)}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] text-slate-500">전년도 백분위 70%컷</div>
          <div className="mt-0.5 flex items-baseline gap-1.5 text-base font-bold text-slate-900 tabular-nums">
            <span>
              {result.cut70PercentileAvg !== null
                ? `${result.cut70PercentileAvg.toFixed(1)}%`
                : '미등록'}
            </span>
            {result.percentileDiffFrom70 !== null && (
              <span
                className={`text-xs font-semibold ${
                  result.percentileDiffFrom70 >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                ({formatDiff(result.percentileDiffFrom70, '%p')})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Sibling Admissions / Groups Comparison */}
      {siblingResults.length > 0 && (
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
          <h3 className="mb-2 text-xs font-bold text-indigo-950">
            같은 대학·같은 학과의 다른 군/전형 비교 ({siblingResults.length}건)
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {siblingResults.map((sib) => (
              <button
                key={sib.department.id}
                type="button"
                onClick={() => onSelectDepartment?.(sib.department.id)}
                className="flex items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-left text-xs transition hover:border-indigo-400"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900">
                    {sib.department.group}군 · {sib.department.admissionType}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {sib.myScore !== null && sib.cut70Score !== null
                      ? `내 점수 ${sib.myScore.toFixed(1)} / 70%컷 ${sib.cut70Score.toFixed(1)}`
                      : `백분위컷 ${sib.cut70PercentileAvg ?? '-'}%`}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${getVerdictBadgeStyle(
                    sib.verdict
                  )}`}
                >
                  {sib.verdict}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Applied Rules Transparency */}
      <div className="rounded-xl border border-slate-200 p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-800">
            이 대학·학과에 적용된 계산 조건
          </h3>
          <div className="flex flex-wrap gap-1">
            {result.advantageTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <ul className="space-y-1 text-xs text-slate-600">
          {result.appliedRulesSummary.map((line, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
          ※ 2027학년도부터 전국 모든 대학 정시 전형에서 학교폭력 조치사항(1–9호)이 의무 반영됩니다.
        </p>
      </div>

      {/* Breakdown Table */}
      {result.breakdown.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700">
            영역별 환산점수 상세 내역
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/50 text-[11px] text-slate-500">
                <tr>
                  <th className="px-3.5 py-2 font-medium">영역</th>
                  <th className="px-3.5 py-2 font-medium">입력 원점수</th>
                  <th className="px-3.5 py-2 text-right font-medium">반영값</th>
                  <th className="px-3.5 py-2 font-medium">비율/규칙</th>
                  <th className="px-3.5 py-2 text-right font-medium">환산 기여점수</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.breakdown.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2 font-semibold text-slate-800">
                      {item.area}
                    </td>
                    <td className="px-3.5 py-2 text-slate-600">
                      <div>{item.rawInput}</div>
                      {item.note && (
                        <div className="text-[11px] font-medium text-indigo-600">
                          {item.note}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-right text-slate-700 tabular-nums">
                      {item.convertedValue.toFixed(2)}
                    </td>
                    <td className="px-3.5 py-2 text-slate-600">{item.weightLabel}</td>
                    <td
                      className={`px-3.5 py-2 text-right font-bold tabular-nums ${
                        item.contribution < 0 ? 'text-rose-600' : 'text-slate-900'
                      }`}
                    >
                      {item.contribution > 0 ? `+${item.contribution.toFixed(2)}` : item.contribution.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td colSpan={4} className="px-3.5 py-2 text-right">
                    총 환산점수 ({result.scale}점 기준)
                  </td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    {result.myScore?.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
