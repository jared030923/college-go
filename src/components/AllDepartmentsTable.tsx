import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookmarkCheck,
  BookmarkPlus,
  Scale,
  Search,
} from 'lucide-react';
import type {
  AdmissionGroup,
  PortfolioSlots,
  PredictionMode,
  PredictionResult,
  Region,
  Track,
  Verdict,
} from '../engine/types.ts';
import {
  getVerdictBadgeStyle,
  getVerdictPriority,
} from './verdictStyles.ts';

interface AllDepartmentsTableProps {
  results: PredictionResult[];
  portfolioSlots: PortfolioSlots;
  onSelectResult: (result: PredictionResult) => void;
  onTogglePortfolio: (result: PredictionResult) => void;
  compareIds?: string[];
  onToggleCompare?: (deptId: string) => void;
}

type SortKey = 'verdict' | 'diff' | 'percentileCut' | 'name';

export const AllDepartmentsTable: React.FC<AllDepartmentsTableProps> = ({
  results,
  portfolioSlots,
  onSelectResult,
  onTogglePortfolio,
  compareIds = [],
  onToggleCompare,
}) => {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<'전체' | Region>('전체');
  const [group, setGroup] = useState<'전체' | AdmissionGroup>('전체');
  const [track, setTrack] = useState<'전체' | Track>('전체');
  const [verdictFilter, setVerdictFilter] = useState<'전체' | Verdict>('전체');
  const [modeFilter, setModeFilter] = useState<'전체' | PredictionMode>('전체');
  const [onlyVerified2027, setOnlyVerified2027] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('verdict');
  const [visibleCount, setVisibleCount] = useState(100);

  const resetPaging = () => setVisibleCount(100);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = results.filter((r) => {
      if (onlyVerified2027 && r.department.ruleStatus !== '2027확정') return false;
      if (region !== '전체' && r.university.region !== region) return false;
      if (group !== '전체' && r.department.group !== group) return false;
      if (track !== '전체' && r.department.track !== track) return false;
      if (verdictFilter !== '전체' && r.verdict !== verdictFilter) return false;
      if (modeFilter !== '전체' && r.mode !== modeFilter) return false;
      if (
        q &&
        !r.university.name.toLowerCase().includes(q) &&
        !r.department.name.toLowerCase().includes(q) &&
        !r.department.college.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortKey === 'verdict') {
        const pDiff = getVerdictPriority(a.verdict) - getVerdictPriority(b.verdict);
        if (pDiff !== 0) return pDiff;
        return (b.scoreDiffFrom70 ?? b.percentileDiffFrom70 ?? -999) -
          (a.scoreDiffFrom70 ?? a.percentileDiffFrom70 ?? -999);
      }
      if (sortKey === 'diff') {
        return (
          (b.scoreDiffFrom70 ?? b.percentileDiffFrom70 ?? -999) -
          (a.scoreDiffFrom70 ?? a.percentileDiffFrom70 ?? -999)
        );
      }
      if (sortKey === 'percentileCut') {
        return (b.cut70PercentileAvg ?? -1) - (a.cut70PercentileAvg ?? -1);
      }
      return `${a.university.name} ${a.department.name}`.localeCompare(
        `${b.university.name} ${b.department.name}`,
        'ko'
      );
    });
  }, [results, query, onlyVerified2027, region, group, track, verdictFilter, modeFilter, sortKey]);

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            전체 대학·학과 조건 탐색 ({filtered.length} / {results.length}건)
          </h2>
          <p className="text-xs text-slate-500">
            행을 클릭하면 [대학·학과 정밀 예측] 탭에서 상세 산출 내역과 적용 조건을 바로 확인할 수 있습니다.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-emerald-700">
            <input
              type="checkbox"
              checked={onlyVerified2027}
              onChange={(e) => setOnlyVerified2027(e.target.checked)}
              className="rounded border-emerald-300 text-emerald-600"
            />
            2027 요강만
          </label>
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={sortKey}
            onChange={(e) => { setSortKey(e.target.value as SortKey); resetPaging(); }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
          >
            <option value="verdict">판정 유리순</option>
            <option value="diff">70% 컷 대비 여유순</option>
            <option value="percentileCut">백분위 70%컷 높은순</option>
            <option value="name">대학·학과 가나다순</option>
          </select>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); resetPaging(); }}
            placeholder="대학, 단과대, 학과명 검색..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={region}
          onChange={(e) => { setRegion(e.target.value as '전체' | Region); resetPaging(); }}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="전체">전체 지역</option>
          <option value="서울">서울</option>
          <option value="경기·인천">경기·인천</option>
          <option value="충청">충청</option>
          <option value="영남">영남</option>
          <option value="호남">호남</option>
          <option value="강원·제주">강원·제주</option>
        </select>

        <select
          value={group}
          onChange={(e) => { setGroup(e.target.value as '전체' | AdmissionGroup); resetPaging(); }}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="전체">전체 군</option>
          <option value="가">가군</option>
          <option value="나">나군</option>
          <option value="다">다군</option>
          <option value="군외">군외</option>
        </select>

        <select
          value={track}
          onChange={(e) => { setTrack(e.target.value as '전체' | Track); resetPaging(); }}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="전체">전체 계열</option>
          <option value="인문">인문</option>
          <option value="자연">자연</option>
          <option value="의약학">의약학</option>
          <option value="통합">통합</option>
        </select>

        <div className="flex gap-1.5">
          <select
            value={verdictFilter}
            onChange={(e) => setVerdictFilter(e.target.value as '전체' | Verdict)}
            className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
          >
            <option value="전체">전체 판정</option>
            <option value="최초합">최초합</option>
            <option value="추합 안정">추합 안정</option>
            <option value="추합 적정">추합 적정</option>
            <option value="추합 소신">추합 소신</option>
            <option value="불합격">불합격</option>
            <option value="지원불가">지원불가</option>
            <option value="입결미등록">입결미등록</option>
          </select>
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as '전체' | PredictionMode)}
            className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
          >
            <option value="전체">전체 방식</option>
            <option value="precise">정밀환산</option>
            <option value="percentile-approx">백분위근사</option>
            <option value="no-cutline">입결미등록</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="max-h-[540px] overflow-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">대학 · 모집단위</th>
              <th className="px-2.5 py-2.5 font-semibold">군/계열</th>
              <th className="px-2.5 py-2.5 font-semibold">예측방식</th>
              <th className="px-2.5 py-2.5 text-right font-semibold">내 환산 / 70%컷</th>
              <th className="px-2.5 py-2.5 text-right font-semibold">컷 대비</th>
              <th className="px-2.5 py-2.5 text-right font-semibold">백분위컷</th>
              <th className="px-2.5 py-2.5 text-center font-semibold">예측 판정</th>
              <th className="px-2.5 py-2.5 text-center font-semibold">담기</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.slice(0, visibleCount).map((r) => {
              const g = r.department.group;
              const isAdded = g !== '군외' && portfolioSlots[g] === r.department.id;
              return (
                <tr
                  key={r.department.id}
                  onClick={() => onSelectResult(r)}
                  className="cursor-pointer transition hover:bg-indigo-50/40"
                >
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1 font-bold text-slate-900">
                      <span>
                        {r.university.name} {r.department.name}
                      </span>
                      {r.department.ruleStatus === '2027확정' && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          2027
                        </span>
                      )}
                      {r.department.isCarryoverOnly && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          수시이월
                        </span>
                      )}
                      {r.department.convTableStatus === '미공지' && (
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                          변표미공지
                        </span>
                      )}
                      {r.department.isGroupMoved && (
                        <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">
                          군 이동
                        </span>
                      )}
                      {r.nonCsatWarning && (
                        <span
                          className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                          title={r.nonCsatWarning}
                        >
                          수능외요소
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {r.university.region} · {r.department.college} · {r.department.admissionType}
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap">
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                      {r.department.group}
                    </span>{' '}
                    <span className="text-slate-600">{r.department.track}</span>
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] ${
                        r.mode === 'precise'
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.mode === 'percentile-approx'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {r.mode === 'precise'
                        ? '정밀환산'
                        : r.mode === 'percentile-approx'
                          ? '백분위근사'
                          : '미등록'}
                    </span>
                  </td>
                  <td
                    className="px-2.5 py-2.5 text-right tabular-nums"
                    title={
                      r.adjustedCut70Score != null && r.cut70Score != null && r.cutShift2026To2027 != null
                        ? `2026 원 컷 ${r.cut70Score.toFixed(1)} (2027 표점변동 ${r.cutShift2026To2027 > 0 ? '+' : ''}${r.cutShift2026To2027.toFixed(2)})`
                        : undefined
                    }
                  >
                    {r.myScore !== null ? (
                      <>
                        <span className="font-semibold text-slate-900">
                          {r.myScore.toFixed(1)}
                        </span>
                        <span className="text-slate-400">
                          {' / '}
                          {(r.adjustedCut70Score ?? r.cut70Score) !== null
                            ? (r.adjustedCut70Score ?? r.cut70Score)!.toFixed(1)
                            : '-'}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums">
                    {r.scoreDiffFrom70 !== null ? (
                      <span
                        className={
                          r.scoreDiffFrom70 >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }
                      >
                        {r.scoreDiffFrom70 > 0 ? '+' : ''}
                        {r.scoreDiffFrom70.toFixed(2)}점
                      </span>
                    ) : r.percentileDiffFrom70 !== null ? (
                      <span
                        className={
                          r.percentileDiffFrom70 >= 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }
                      >
                        {r.percentileDiffFrom70 > 0 ? '+' : ''}
                        {r.percentileDiffFrom70.toFixed(2)}%p
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-slate-600 tabular-nums">
                    {r.cut70PercentileAvg !== null ? (
                      <div>
                        <div>{r.cut70PercentileAvg.toFixed(1)}%</div>
                        {r.percentileDiffFrom70 !== null && (
                          <div
                            className={`text-[10px] font-semibold ${
                              r.percentileDiffFrom70 >= 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {r.percentileDiffFrom70 > 0 ? '+' : ''}
                            {r.percentileDiffFrom70.toFixed(1)}%p
                          </div>
                        )}
                      </div>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${getVerdictBadgeStyle(
                        r.verdict
                      )}`}
                    >
                      {r.verdict}
                    </span>
                  </td>
                  <td
                    className="px-2.5 py-2.5 text-center whitespace-nowrap"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <div className="inline-flex items-center gap-1">
                      {onToggleCompare && (() => {
                        const isComp = compareIds.includes(r.department.id);
                        const compOff = !isComp && compareIds.length >= 4;
                        return (
                          <button
                            type="button"
                            disabled={compOff}
                            onClick={() => onToggleCompare(r.department.id)}
                            className={`rounded-lg p-1.5 transition ${
                              isComp
                                ? 'bg-indigo-600 text-white'
                                : compOff
                                  ? 'cursor-not-allowed bg-slate-50 text-slate-300'
                                  : 'bg-slate-100 text-slate-500 hover:bg-indigo-100 hover:text-indigo-700'
                            }`}
                            title={compOff ? '최대 4개까지 비교 가능합니다.' : '학과 비교 담기'}
                          >
                            <Scale className="h-3.5 w-3.5" />
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        disabled={g === '군외'}
                        onClick={() => {
                          if (g !== '군외') onTogglePortfolio(r);
                        }}
                        className={`rounded-lg p-1.5 transition ${
                          g === '군외'
                            ? 'cursor-not-allowed bg-slate-50 text-slate-300'
                            : isAdded
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-500 hover:bg-indigo-100 hover:text-indigo-700'
                        }`}
                        title={
                          g === '군외'
                            ? '군외 모집단위는 가·나·다군 3장 포트폴리오 제한에 포함되지 않습니다.'
                            : `${g}군 포트폴리오 담기`
                        }
                      >
                        {isAdded ? (
                          <BookmarkCheck className="h-3.5 w-3.5" />
                        ) : (
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  검색 조건에 맞는 학과가 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > visibleCount && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            현재 {Math.min(visibleCount, filtered.length)}건 표시 중 (전체 {filtered.length}건)
          </span>
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + 100)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 hover:bg-slate-100"
          >
            100개 더 보기 (현재 {Math.min(visibleCount, filtered.length)} / 전체 {filtered.length}건)
          </button>
        </div>
      )}
    </div>
  );
};
