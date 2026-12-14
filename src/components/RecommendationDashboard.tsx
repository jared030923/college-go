import React, { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Scale,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  pickBalancedCombo,
  recommendByGroup,
  type RecommendTier,
} from '../engine/recommender.ts';
import type {
  PortfolioSlots,
  PredictionResult,
  Region,
  Track,
} from '../engine/types.ts';
import { getVerdictBadgeStyle } from './verdictStyles.ts';

interface RecommendationDashboardProps {
  results: PredictionResult[];
  portfolioSlots: PortfolioSlots;
  compareIds: string[];
  onSelectResult: (result: PredictionResult) => void;
  onTogglePortfolio: (result: PredictionResult) => void;
  onApplyCombo: (slots: PortfolioSlots) => void;
  onToggleCompare: (deptId: string) => void;
}

const REGIONS: ('전체' | Region)[] = [
  '전체',
  '서울',
  '경기·인천',
  '충청',
  '영남',
  '호남',
  '강원·제주',
];

const TRACKS: ('전체' | Track)[] = ['전체', '인문', '자연', '통합', '의약학'];
const TIERS: RecommendTier[] = ['안정', '적정', '소신'];

const TIER_STYLES: Record<RecommendTier, string> = {
  안정: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  적정: 'bg-sky-50 text-sky-700 border-sky-200',
  소신: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const RecommendationDashboard: React.FC<RecommendationDashboardProps> = ({
  results,
  portfolioSlots,
  compareIds,
  onSelectResult,
  onTogglePortfolio,
  onApplyCombo,
  onToggleCompare,
}) => {
  const [region, setRegion] = useState<'전체' | Region>('전체');
  const [track, setTrack] = useState<'전체' | Track>('전체');
  const [onlyPrecise, setOnlyPrecise] = useState(true);
  const [excludeCarryover, setExcludeCarryover] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<
    Record<'가' | '나' | '다', boolean>
  >({ 가: false, 나: false, 다: false });

  const groupRecs = useMemo(
    () =>
      recommendByGroup(
        results,
        { region, track, onlyPrecise, excludeCarryover },
        5
      ),
    [results, region, track, onlyPrecise, excludeCarryover]
  );

  const balancedCombo = useMemo(() => pickBalancedCombo(groupRecs), [groupRecs]);
  const hasAnyRec = Boolean(balancedCombo.가 || balancedCombo.나 || balancedCombo.다);

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            가·나·다군 자동 추천 대시보드
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            군별 안정·적정·소신 대표 학과 각 1개(최대 9개)를 요약 표시합니다. 더 보기로 군별 최대 15개까지 확장할 수 있습니다.
          </p>
        </div>

        <button
          type="button"
          disabled={!hasAnyRec}
          onClick={() => onApplyCombo(balancedCombo)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Wand2 className="h-3.5 w-3.5" />
          균형 3장 추천 담기
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          aria-label="추천 지역 필터"
          value={region}
          onChange={(e) => setRegion(e.target.value as '전체' | Region)}
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700 focus:border-indigo-400 focus:outline-none"
        >
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r === '전체' ? '전체 지역' : r}
            </option>
          ))}
        </select>

        <select
          aria-label="추천 계열 필터"
          value={track}
          onChange={(e) => setTrack(e.target.value as '전체' | Track)}
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700 focus:border-indigo-400 focus:outline-none"
        >
          {TRACKS.map((t) => (
            <option key={t} value={t}>
              {t === '전체' ? '전체 계열' : t}
            </option>
          ))}
        </select>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700">
          <input
            type="checkbox"
            checked={onlyPrecise}
            onChange={(e) => setOnlyPrecise(e.target.checked)}
            className="h-3.5 w-3.5 accent-indigo-600"
          />
          정밀환산만
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700">
          <input
            type="checkbox"
            checked={excludeCarryover}
            onChange={(e) => setExcludeCarryover(e.target.checked)}
            className="h-3.5 w-3.5 accent-indigo-600"
          />
          수시이월 전용 제외
        </label>
      </div>

      {/* 3-group grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {groupRecs.map(({ group, tiers }) => {
          const isExpanded = expandedGroups[group];
          const totalAvail = TIERS.reduce((sum, t) => sum + tiers[t].length, 0);
          const extraCount = TIERS.reduce(
            (sum, t) => sum + Math.max(0, tiers[t].length - 1),
            0
          );

          return (
            <div
              key={group}
              className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/60 p-3"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
                    {group}군
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    추천 {totalAvail}개 후보
                  </span>
                </div>
                {extraCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((prev) => ({ ...prev, [group]: !isExpanded }))
                    }
                    className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    {isExpanded ? (
                      <>
                        접기
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        더 보기 (+{extraCount})
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {TIERS.map((tier) => {
                  const list = isExpanded ? tiers[tier] : tiers[tier].slice(0, 1);
                  return (
                    <div key={tier} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${TIER_STYLES[tier]}`}
                        >
                          {tier} ({tiers[tier].length})
                        </span>
                      </div>

                      {list.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-3 py-2.5 text-center text-[11px] text-slate-400">
                          조건에 맞는 {tier} 후보 없음
                        </div>
                      ) : (
                        list.map((r) => {
                          const isAdded = portfolioSlots[group] === r.department.id;
                          const isCompared = compareIds.includes(r.department.id);
                          const compareDisabled = !isCompared && compareIds.length >= 4;
                          const diffText =
                            r.mode === 'precise' && r.scoreDiffFrom70 !== null
                              ? `${r.scoreDiffFrom70 > 0 ? '+' : ''}${r.scoreDiffFrom70.toFixed(1)}점`
                              : r.percentileDiffFrom70 !== null
                                ? `${r.percentileDiffFrom70 > 0 ? '+' : ''}${r.percentileDiffFrom70.toFixed(1)}%p`
                                : '-';

                          return (
                            <div
                              key={r.department.id}
                              onClick={() => onSelectResult(r)}
                              className="cursor-pointer rounded-xl border border-slate-200 bg-white p-2.5 transition hover:border-indigo-300 hover:shadow-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold text-slate-900">
                                    {r.university.name}
                                  </div>
                                  <div className="truncate text-xs text-slate-600">
                                    {r.department.name}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${getVerdictBadgeStyle(
                                    r.verdict
                                  )}`}
                                >
                                  {r.verdict}
                                </span>
                              </div>

                              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                    {r.department.track}
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                      r.mode === 'precise'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-amber-50 text-amber-700'
                                    }`}
                                  >
                                    {r.mode === 'precise' ? '정밀' : '백분위'}
                                  </span>
                                  {r.department.nonCsatFactor &&
                                    r.department.nonCsatFactor !== '없음' && (
                                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                        수능외
                                      </span>
                                    )}
                                </div>
                                <span className="font-bold text-slate-800 tabular-nums">
                                  {diffText}
                                </span>
                              </div>

                              <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-1.5 text-[11px]">
                                <span className="text-slate-400 tabular-nums">
                                  {r.cut70PercentileAvg !== null
                                    ? `백 ${r.cut70PercentileAvg}%`
                                    : ''}
                                  {r.department.prevYear.competitionRate !== undefined
                                    ? ` · ${r.department.prevYear.competitionRate}:1`
                                    : ''}
                                </span>
                                <div
                                  className="flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={compareDisabled}
                                    onClick={() => onToggleCompare(r.department.id)}
                                    className={`inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                      isCompared
                                        ? 'border-indigo-600 bg-indigo-600 text-white'
                                        : compareDisabled
                                          ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-300'
                                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    <Scale className="h-3 w-3" />
                                    {isCompared ? '비교됨' : '비교'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onTogglePortfolio(r)}
                                    className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                                      isAdded
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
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
                                        담기
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
