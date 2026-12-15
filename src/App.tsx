import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Database,
  GraduationCap,
  Info,
  ListFilter,
  Loader2,
  RefreshCw,
  Scale,
  Sparkles,
  X,
} from 'lucide-react';
import { AllDepartmentsTable } from './components/AllDepartmentsTable.tsx';
import { CompareModal } from './components/CompareModal.tsx';
import { DataManagerModal } from './components/DataManagerModal.tsx';
import { DepartmentEditorModal } from './components/DepartmentEditorModal.tsx';
import { DepartmentExplorer } from './components/DepartmentExplorer.tsx';
import { PortfolioPanel } from './components/PortfolioPanel.tsx';
import { RecommendationDashboard } from './components/RecommendationDashboard.tsx';
import { ScoreInputPanel } from './components/ScoreInputPanel.tsx';
import { SCORE_PRESETS } from './data/examStats.ts';
import { predictAll } from './engine/predictor.ts';
import {
  SHARE_DATASET_VERSION,
  buildShareUrl,
  decodeShareHash,
} from './engine/shareUrl.ts';
import type {
  AdmissionGroup,
  DatasetBundle,
  DepartmentEntry,
  PortfolioSlots,
  PredictionResult,
  SavedPortfolio,
  StudentScore,
  UniversityRecord,
} from './engine/types.ts';

const STORAGE_KEYS = {
  score: 'collegego.score.v4',
  dataset: 'collegego.dataset.v16',
  slots: 'collegego.portfolioSlots.v4',
  savedPortfolios: 'collegego.savedPortfolios.v4',
  compareIds: 'collegego.compare.v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const App: React.FC = () => {
  const [score, setScore] = useState<StudentScore>(() =>
    loadJson(STORAGE_KEYS.score, SCORE_PRESETS[0].score)
  );
  const [defaultDataset, setDefaultDataset] = useState<DatasetBundle | null>(null);
  const [customDataset, setCustomDataset] = useState<DatasetBundle | null>(() =>
    loadJson<DatasetBundle | null>(STORAGE_KEYS.dataset, null)
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchDefaultDataset = useCallback(async () => {
    setLoadError(null);
    try {
      const url = `${import.meta.env.BASE_URL}data/masterDataset.json?v=${SHARE_DATASET_VERSION}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`데이터셋을 불러오지 못했습니다 (HTTP ${res.status})`);
      }
      const data = (await res.json()) as DatasetBundle;
      setDefaultDataset(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : '데이터셋 로딩 중 오류가 발생했습니다.'
      );
    }
  }, []);

  useEffect(() => {
    void fetchDefaultDataset();
  }, [fetchDefaultDataset]);

  const dataset = customDataset ?? defaultDataset;

  const [portfolioSlots, setPortfolioSlots] = useState<PortfolioSlots>(() =>
    loadJson(STORAGE_KEYS.slots, { 가: null, 나: null, 다: null })
  );
  const [savedPortfolios, setSavedPortfolios] = useState<SavedPortfolio[]>(() =>
    loadJson(STORAGE_KEYS.savedPortfolios, [])
  );
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.compareIds, [])
  );
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [shareNotice, setShareNotice] = useState<{
    kind: 'info' | 'warning';
    text: string;
  } | null>(null);
  const hydratedHashRef = useRef(false);

  const [activeTab, setActiveTab] = useState<'recommend' | 'explorer' | 'all'>('explorer');
  const [selectedUniversityId, setSelectedUniversityId] = useState<string>('snu');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>('D0001');

  useEffect(() => {
    if (!dataset) return;
    const hasUniv = dataset.universities.some((u) => u.id === selectedUniversityId);
    const nextUnivId = hasUniv
      ? selectedUniversityId
      : (dataset.universities[0]?.id ?? 'snu');
    if (nextUnivId !== selectedUniversityId) {
      setSelectedUniversityId(nextUnivId);
    }
    const hasDept = dataset.departments.some(
      (d) => d.id === selectedDepartmentId && d.universityId === nextUnivId
    );
    if (!hasDept) {
      const firstDept =
        dataset.departments.find((d) => d.universityId === nextUnivId)?.id ??
        dataset.departments[0]?.id ??
        '';
      if (firstDept) setSelectedDepartmentId(firstDept);
    }
  }, [dataset, selectedUniversityId, selectedDepartmentId]);

  const [showDataManager, setShowDataManager] = useState(false);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    department?: DepartmentEntry;
    presetUnivId?: string;
  }>({ open: false });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.score, JSON.stringify(score));
    } catch {
      // ignore storage quota errors
    }
  }, [score]);

  useEffect(() => {
    try {
      if (!customDataset) {
        localStorage.removeItem(STORAGE_KEYS.dataset);
      } else {
        localStorage.setItem(STORAGE_KEYS.dataset, JSON.stringify(customDataset));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [customDataset]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.slots, JSON.stringify(portfolioSlots));
    } catch {
      // ignore
    }
  }, [portfolioSlots]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.savedPortfolios,
        JSON.stringify(savedPortfolios)
      );
    } catch {
      // ignore
    }
  }, [savedPortfolios]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.compareIds, JSON.stringify(compareIds));
    } catch {
      // ignore
    }
  }, [compareIds]);

  useEffect(() => {
    if (!dataset || hydratedHashRef.current) return;
    hydratedHashRef.current = true;

    const decoded = decodeShareHash(window.location.hash);
    if (!decoded) return;

    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search
    );

    if (!decoded.ok) {
      setShareNotice({ kind: 'warning', text: decoded.reason });
      return;
    }

    const { payload } = decoded;
    const deptIds = new Set(dataset.departments.map((d) => d.id));
    let missingCount = 0;
    const cleanSlots: PortfolioSlots = { 가: null, 나: null, 다: null };
    for (const g of ['가', '나', '다'] as const) {
      const id = payload.slots[g];
      if (!id) continue;
      if (deptIds.has(id)) {
        cleanSlots[g] = id;
      } else {
        missingCount++;
      }
    }
    setPortfolioSlots(cleanSlots);

    if (payload.score) {
      setScore(payload.score);
    }
    if (payload.compareIds) {
      setCompareIds(payload.compareIds.filter((id) => deptIds.has(id)).slice(0, 4));
    }

    const firstId = cleanSlots.가 ?? cleanSlots.나 ?? cleanSlots.다;
    if (firstId) {
      const targetDept = dataset.departments.find((d) => d.id === firstId);
      if (targetDept) {
        setSelectedUniversityId(targetDept.universityId);
        setSelectedDepartmentId(targetDept.id);
      }
    }

    const versionNote =
      payload.dv !== SHARE_DATASET_VERSION
        ? ` (공유 버전 ${payload.dv} → 현재 ${SHARE_DATASET_VERSION} 기준 반영)`
        : '';
    const missingNote =
      missingCount > 0 ? `, 폐지·변경된 모집단위 ${missingCount}건 제외` : '';
    const scopeLabel = payload.score ? '성적과 포트폴리오' : '지원 포트폴리오';
    setShareNotice({
      kind: payload.dv !== SHARE_DATASET_VERSION || missingCount > 0 ? 'warning' : 'info',
      text: `공유 링크에서 ${scopeLabel}를 불러왔습니다${versionNote}${missingNote}.`,
    });
  }, [dataset]);

  const results = useMemo(
    () => (dataset ? predictAll(score, dataset) : []),
    [score, dataset]
  );

  const resultsByDeptId = useMemo(
    () => new Map(results.map((r) => [r.department.id, r])),
    [results]
  );

  const compareItems = useMemo(
    () =>
      compareIds
        .map((id) => resultsByDeptId.get(id))
        .filter((r): r is PredictionResult => Boolean(r)),
    [compareIds, resultsByDeptId]
  );

  const handleToggleCompare = useCallback((deptId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(deptId)) return prev.filter((id) => id !== deptId);
      if (prev.length >= 4) return prev;
      return [...prev, deptId];
    });
  }, []);

  const handleCopyShareLink = useCallback(
    async (includeScore: boolean): Promise<boolean> => {
      const url = buildShareUrl({
        v: 1,
        dv: SHARE_DATASET_VERSION,
        slots: portfolioSlots,
        ...(includeScore ? { score } : {}),
        ...(compareIds.length > 0 ? { compareIds } : {}),
      });
      try {
        await navigator.clipboard.writeText(url);
        return true;
      } catch {
        window.prompt('아래 공유 링크를 복사하세요.', url);
        return true;
      }
    },
    [portfolioSlots, score, compareIds]
  );

  const handleTogglePortfolio = (result: PredictionResult) => {
    const g = result.department.group;
    if (g === '군외') return;
    setPortfolioSlots((prev) => ({
      ...prev,
      [g]: prev[g] === result.department.id ? null : result.department.id,
    }));
  };

  const handleRemoveSlot = (group: AdmissionGroup) => {
    if (group === '군외') return;
    setPortfolioSlots((prev) => ({ ...prev, [group]: null }));
  };

  const handleSavePortfolio = (name: string) => {
    const newItem: SavedPortfolio = {
      id: `pf-${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      slots: { ...portfolioSlots },
    };
    setSavedPortfolios((prev) => [newItem, ...prev]);
  };

  const handleSaveDepartment = ({
    newUniversity,
    department,
  }: {
    newUniversity?: UniversityRecord;
    department: DepartmentEntry;
  }) => {
    if (!dataset) return;
    const universities = newUniversity
      ? [...dataset.universities, newUniversity]
      : dataset.universities;
    const exists = dataset.departments.some((d) => d.id === department.id);
    const departments = exists
      ? dataset.departments.map((d) => (d.id === department.id ? department : d))
      : [department, ...dataset.departments];
    setCustomDataset({
      ...dataset,
      updatedAt: new Date().toISOString().slice(0, 10),
      universities,
      departments,
    });
    setSelectedUniversityId(department.universityId);
    setSelectedDepartmentId(department.id);
    setActiveTab('explorer');
  };

  const handleResetDataset = () => {
    setCustomDataset(null);
    if (defaultDataset) {
      setSelectedUniversityId(defaultDataset.universities[0]?.id ?? 'snu');
      setSelectedDepartmentId(defaultDataset.departments[0]?.id ?? '');
    }
  };

  const datasetStats = useMemo(() => {
    if (!dataset) return null;
    let precise = 0;
    let pctApprox = 0;
    for (const d of dataset.departments) {
      if (d.prevYear?.cut70Score !== undefined) precise++;
      else if (d.prevYear?.cut70PercentileAvg !== undefined) pctApprox++;
    }
    return {
      precise,
      pctApprox,
      totalCovered: precise + pctApprox,
    };
  }, [dataset]);

  if (!dataset) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          {loadError ? (
            <>
              <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-rose-500" />
              <h2 className="text-base font-bold text-slate-900">
                입시 데이터셋을 불러오지 못했습니다
              </h2>
              <p className="mt-1 text-xs text-slate-500">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchDefaultDataset()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                다시 불러오기
              </button>
            </>
          ) : (
            <>
              <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">
                2027 정시 데이터셋 불러오는 중
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                전국 168개 대학 · 5,509개 모집단위 반영공식을 준비하고 있습니다.
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                CollegeGo 정시 진학 예측기
              </h1>
              <p className="break-keep text-[11px] text-slate-500">
                {dataset.examStats.yearLabel} · {dataset.universities.length}개 대학 ·{' '}
                {dataset.departments.length}개 모집단위
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <div className="flex flex-1 rounded-xl bg-slate-100 p-1 text-[11px] font-semibold sm:flex-none sm:text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('recommend')}
                className={`inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 transition sm:flex-none sm:gap-1.5 sm:px-3 ${
                  activeTab === 'recommend'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                맞춤 추천
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('explorer')}
                className={`inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 transition sm:flex-none sm:gap-1.5 sm:px-3 ${
                  activeTab === 'explorer'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">정밀 예측</span>
                <span className="hidden sm:inline">대학·학과 정밀 예측</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 transition sm:flex-none sm:gap-1.5 sm:px-3 ${
                  activeTab === 'all'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListFilter className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">전체 탐색</span>
                <span className="hidden sm:inline">전체 학과 탐색</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowDataManager(true)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs"
            >
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              데이터 관리
            </button>
          </div>
        </div>

        {/* Disclaimer Bar */}
        <div className="border-t border-slate-100 bg-indigo-50/60 px-4 py-1.5 text-center text-[11px] text-indigo-900 break-keep">
          <span className="inline-flex items-center gap-1">
            <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
            2027학년도 수능 확정 등급컷·표준점수 자동 연동 · 정시 수능위주 전형 전용(실기·수시 제외). [데이터 관리]에서 대학별 최신 확정 변표·70% 컷을 업로드할 수 있습니다.
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 pb-20">
        {shareNotice && (
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
              shareNotice.kind === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-indigo-200 bg-indigo-50 text-indigo-900'
            }`}
          >
            <span>{shareNotice.text}</span>
            <button
              type="button"
              onClick={() => setShareNotice(null)}
              className="rounded p-0.5 hover:bg-black/5"
              aria-label="공유 알림 닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Score Input */}
          <aside className="lg:col-span-4 xl:col-span-3">
            <div className="lg:sticky lg:top-24">
              <ScoreInputPanel score={score} onChange={setScore} />
            </div>
          </aside>

          {/* Right: Main Recommender / Explorer / All Table + Portfolio */}
          <div className="space-y-5 lg:col-span-8 xl:col-span-9">
            {activeTab === 'recommend' ? (
              <RecommendationDashboard
                results={results}
                portfolioSlots={portfolioSlots}
                compareIds={compareIds}
                onSelectResult={(res) => {
                  setSelectedUniversityId(res.university.id);
                  setSelectedDepartmentId(res.department.id);
                  setActiveTab('explorer');
                }}
                onTogglePortfolio={handleTogglePortfolio}
                onApplyCombo={(slots) => setPortfolioSlots(slots)}
                onToggleCompare={handleToggleCompare}
              />
            ) : activeTab === 'explorer' ? (
              <DepartmentExplorer
                universities={dataset.universities}
                results={results}
                selectedUniversityId={selectedUniversityId}
                selectedDepartmentId={selectedDepartmentId}
                onSelectUniversity={setSelectedUniversityId}
                onSelectDepartment={setSelectedDepartmentId}
                portfolioSlots={portfolioSlots}
                onTogglePortfolio={handleTogglePortfolio}
                onEditDepartment={(res) =>
                  setEditorState({ open: true, department: res.department })
                }
                onOpenAddDepartment={(presetUnivId) =>
                  setEditorState({ open: true, presetUnivId })
                }
                compareIds={compareIds}
                onToggleCompare={handleToggleCompare}
              />
            ) : (
              <AllDepartmentsTable
                results={results}
                portfolioSlots={portfolioSlots}
                onSelectResult={(res) => {
                  setSelectedUniversityId(res.university.id);
                  setSelectedDepartmentId(res.department.id);
                  setActiveTab('explorer');
                }}
                onTogglePortfolio={handleTogglePortfolio}
                compareIds={compareIds}
                onToggleCompare={handleToggleCompare}
              />
            )}

            <PortfolioPanel
              slots={portfolioSlots}
              resultsByDeptId={resultsByDeptId}
              savedPortfolios={savedPortfolios}
              onRemoveSlot={handleRemoveSlot}
              onSelectDepartment={(univId, deptId) => {
                setSelectedUniversityId(univId);
                setSelectedDepartmentId(deptId);
                setActiveTab('explorer');
              }}
              onSavePortfolio={handleSavePortfolio}
              onLoadPortfolio={(saved) => setPortfolioSlots(saved.slots)}
              onDeletePortfolio={(id) =>
                setSavedPortfolios((prev) => prev.filter((p) => p.id !== id))
              }
              onCopyShareLink={handleCopyShareLink}
            />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer
        className={`border-t border-slate-200 bg-white/80 px-4 py-5 text-xs text-slate-500 ${
          compareItems.length > 0 ? 'pb-24' : ''
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-slate-700">
              {dataset.examStats.yearLabel} · 전국 4년제 {dataset.universities.length}개 대학/캠퍼스 ·{' '}
              {dataset.departments.length}개 모집단위 (예측 가능{' '}
              {datasetStats?.totalCovered.toLocaleString()}건: 정밀환산{' '}
              {datasetStats?.precise.toLocaleString()}건 + 백분위근사{' '}
              {datasetStats?.pctApprox.toLocaleString()}건)
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              본 예측은 2027 정시 요강과 2026 어디가 공식 70%컷 기반 참고 자료이며, 탐구 변표 미공지 대학은 2027 공통 기준 변표로 근사 계산됩니다. 최종 원서접수 전 반드시 각 대학 입학처 최종 요강과 확정 변표를 확인하세요.
            </p>
          </div>
          <div className="shrink-0 text-[11px] text-slate-400">
            기준일: {dataset.updatedAt}
          </div>
        </div>
      </footer>

      {/* Floating Compare Bar */}
      {compareItems.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto max-w-3xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Scale className="h-4 w-4 text-indigo-600" />
              <span className="font-bold text-slate-900">
                비교함 ({compareItems.length}/4)
              </span>
              {compareItems.map((r) => (
                <span
                  key={r.department.id}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                >
                  {r.university.shortName ?? r.university.name} {r.department.name}
                  <button
                    type="button"
                    onClick={() => handleToggleCompare(r.department.id)}
                    className="text-slate-400 hover:text-rose-600"
                    aria-label={`${r.department.name} 비교에서 제거`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                비우기
              </button>
              <button
                type="button"
                disabled={compareItems.length < 2}
                onClick={() => setShowCompareModal(true)}
                className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                비교하기 ({compareItems.length}/4)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showCompareModal && compareItems.length >= 2 && (
        <CompareModal
          items={compareItems}
          formulas={dataset.formulas}
          portfolioSlots={portfolioSlots}
          onTogglePortfolio={handleTogglePortfolio}
          onRemove={handleToggleCompare}
          onSelectDepartment={(univId, deptId) => {
            setSelectedUniversityId(univId);
            setSelectedDepartmentId(deptId);
            setActiveTab('explorer');
          }}
          onClose={() => setShowCompareModal(false)}
        />
      )}

      {editorState.open && (
        <DepartmentEditorModal
          universities={dataset.universities}
          formulas={dataset.formulas}
          initialDepartment={editorState.department}
          presetUniversityId={editorState.presetUnivId}
          onClose={() => setEditorState({ open: false })}
          onSave={handleSaveDepartment}
        />
      )}

      {showDataManager && (
        <DataManagerModal
          dataset={dataset}
          onUpdateDataset={setCustomDataset}
          onResetDefault={handleResetDataset}
          onClose={() => setShowDataManager(false)}
        />
      )}
    </div>
  );
};

export default App;
