import React, { useMemo, useState } from 'react';
import { Building2, Plus, Search } from 'lucide-react';
import type {
  AdmissionGroup,
  PortfolioSlots,
  PredictionResult,
  Region,
  Track,
  UniversityRecord,
} from '../engine/types.ts';
import { PredictionDetailCard } from './PredictionDetailCard.tsx';
import { getVerdictBadgeStyle } from './verdictStyles.ts';

interface DepartmentExplorerProps {
  universities: UniversityRecord[];
  results: PredictionResult[];
  selectedUniversityId: string;
  selectedDepartmentId: string;
  onSelectUniversity: (univId: string) => void;
  onSelectDepartment: (deptId: string) => void;
  portfolioSlots: PortfolioSlots;
  onTogglePortfolio: (result: PredictionResult) => void;
  onEditDepartment: (result: PredictionResult) => void;
  onOpenAddDepartment: (presetUnivId?: string) => void;
  compareIds?: string[];
  onToggleCompare?: (deptId: string) => void;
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

export const DepartmentExplorer: React.FC<DepartmentExplorerProps> = ({
  universities,
  results,
  selectedUniversityId,
  selectedDepartmentId,
  onSelectUniversity,
  onSelectDepartment,
  portfolioSlots,
  onTogglePortfolio,
  onEditDepartment,
  onOpenAddDepartment,
  compareIds = [],
  onToggleCompare,
}) => {
  const [regionFilter, setRegionFilter] = useState<'전체' | Region>('전체');
  const [onlyVerified2027, setOnlyVerified2027] = useState(false);
  const [univQuery, setUnivQuery] = useState('');
  const [deptQuery, setDeptQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'전체' | AdmissionGroup>('전체');
  const [trackFilter, setTrackFilter] = useState<'전체' | Track>('전체');

  const verifiedUnivIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of results) {
      if (r.department.ruleStatus === '2027확정') {
        set.add(r.university.id);
      }
    }
    return set;
  }, [results]);

  const deptCountByUniv = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of results) {
      map.set(r.university.id, (map.get(r.university.id) ?? 0) + 1);
    }
    return map;
  }, [results]);

  const filteredUniversities = useMemo(() => {
    const q = univQuery.trim().toLowerCase();
    return universities.filter((u) => {
      if (onlyVerified2027 && !verifiedUnivIds.has(u.id)) return false;
      if (regionFilter !== '전체' && u.region !== regionFilter) return false;
      if (q && !u.name.toLowerCase().includes(q) && !(u.shortName ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [universities, onlyVerified2027, verifiedUnivIds, regionFilter, univQuery]);

  const universityDepartments = useMemo(() => {
    const q = deptQuery.trim().toLowerCase();
    return results.filter((r) => {
      if (r.university.id !== selectedUniversityId) return false;
      if (groupFilter !== '전체' && r.department.group !== groupFilter) return false;
      if (trackFilter !== '전체' && r.department.track !== trackFilter) return false;
      if (
        q &&
        !r.department.name.toLowerCase().includes(q) &&
        !r.department.college.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [results, selectedUniversityId, groupFilter, trackFilter, deptQuery]);

  const selectedResult = useMemo(
    () => results.find((r) => r.department.id === selectedDepartmentId) ?? null,
    [results, selectedDepartmentId]
  );

  const siblingResults = useMemo(() => {
    if (!selectedResult) return [];
    return results.filter(
      (r) =>
        r.university.id === selectedResult.university.id &&
        r.department.name === selectedResult.department.name &&
        r.department.id !== selectedResult.department.id
    );
  }, [results, selectedResult]);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Step 1 & 2 Selectors */}
      <div className="space-y-4 xl:col-span-5">
        {/* 1. 대학 선택 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-indigo-600" />
              1. 대학교 선택 ({filteredUniversities.length}개교)
            </h3>
            <button
              type="button"
              onClick={() => onOpenAddDepartment()}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              대학·학과 추가
            </button>
          </div>

          <div className="mb-2 flex flex-wrap gap-1">
            {REGIONS.map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  regionFilter === reg
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <input
                type="checkbox"
                checked={onlyVerified2027}
                onChange={(e) => setOnlyVerified2027(e.target.checked)}
                className="rounded border-emerald-300 text-emerald-600"
              />
              2027 요강 검증 대학만 보기 ({verifiedUnivIds.size}개교)
            </label>
          </div>

          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={univQuery}
              onChange={(e) => setUnivQuery(e.target.value)}
              placeholder="대학명 검색 (예: 서울대, 부산대...)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
            {filteredUniversities.map((u) => {
              const active = u.id === selectedUniversityId;
              const count = deptCountByUniv.get(u.id) ?? 0;
              const is2027 = verifiedUnivIds.has(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    onSelectUniversity(u.id);
                    const firstDept = results.find((r) => r.university.id === u.id);
                    if (firstDept) {
                      onSelectDepartment(firstDept.department.id);
                    }
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    active
                      ? 'bg-indigo-600 font-semibold text-white shadow-sm'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span>{u.name}</span>
                    {is2027 && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          active
                            ? 'bg-emerald-400/30 text-white'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        2027
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      active ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    {u.region} · {count}학과
                  </span>
                </button>
              );
            })}
            {filteredUniversities.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-400">
                검색 조건에 맞는 대학이 없습니다.
              </p>
            )}
          </div>
        </div>

        {/* 2. 학과 선택 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              2. 학과(모집단위) 선택 ({universityDepartments.length}개)
            </h3>
            <button
              type="button"
              onClick={() => onOpenAddDepartment(selectedUniversityId)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <Plus className="h-3 w-3" />
              이 대학 학과 추가
            </button>
          </div>

          <div className="mb-2 flex flex-wrap gap-1.5">
            {(['전체', '가', '나', '다', '군외'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  groupFilter === g
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {g === '전체' ? '전체군' : g === '군외' ? '군외' : `${g}군`}
              </button>
            ))}
            <select
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value as '전체' | Track)}
              className="ml-auto rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700"
            >
              <option value="전체">전체 계열</option>
              <option value="인문">인문</option>
              <option value="자연">자연</option>
              <option value="의약학">의약학</option>
              <option value="통합">통합</option>
            </select>
          </div>

          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={deptQuery}
              onChange={(e) => setDeptQuery(e.target.value)}
              placeholder="학과·단과대명 검색..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {universityDepartments.map((r) => {
              const active = r.department.id === selectedDepartmentId;
              return (
                <button
                  key={r.department.id}
                  type="button"
                  onClick={() => onSelectDepartment(r.department.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200/80 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 truncate font-semibold text-slate-900">
                      <span className="truncate">{r.department.name}</span>
                      {r.department.isCarryoverOnly && (
                        <span className="shrink-0 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold text-amber-800">
                          수시이월
                        </span>
                      )}
                      {r.department.convTableStatus === '미공지' && (
                        <span className="shrink-0 rounded bg-sky-100 px-1 py-0.5 text-[9px] font-semibold text-sky-800">
                          변표미공지
                        </span>
                      )}
                      {r.department.isGroupMoved && (
                        <span className="shrink-0 rounded bg-orange-100 px-1 py-0.5 text-[9px] font-semibold text-orange-800">
                          군 이동
                        </span>
                      )}
                      {r.nonCsatWarning && (
                        <span
                          className="shrink-0 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold text-amber-800"
                          title={r.nonCsatWarning}
                        >
                          수능외
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {r.department.group === '군외' ? '군외' : `${r.department.group}군`} · {r.department.admissionType} · {r.department.track}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${getVerdictBadgeStyle(
                      r.verdict
                    )}`}
                  >
                    {r.verdict}
                  </span>
                </button>
              );
            })}
            {universityDepartments.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-400">
                조건에 해당하는 모집단위가 없습니다.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Step 3 Detail Report */}
      <div className="xl:col-span-7">
        <PredictionDetailCard
          result={selectedResult}
          siblingResults={siblingResults}
          onSelectDepartment={onSelectDepartment}
          portfolioSlots={portfolioSlots}
          onTogglePortfolio={onTogglePortfolio}
          onEditDepartment={onEditDepartment}
          compareIds={compareIds}
          onToggleCompare={onToggleCompare}
        />
      </div>
    </div>
  );
};
