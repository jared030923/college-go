import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_EXAM_STATS } from '../data/examStats.ts';
import {
  decodeCsvBuffer,
  exportDatasetJson,
  generateCutlineTemplateCsv,
  importCutlineCsv,
  importDatasetJson,
  importPublicCatalogCsv,
} from '../engine/csvAdapter.ts';
import type { DatasetBundle } from '../engine/types.ts';
import { validateDataset } from '../engine/validator.ts';

interface DataManagerModalProps {
  dataset: DatasetBundle;
  onUpdateDataset: (next: DatasetBundle) => void;
  onResetDefault: () => void;
  onClose: () => void;
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DataManagerModal: React.FC<DataManagerModalProps> = ({
  dataset,
  onUpdateDataset,
  onResetDefault,
  onClose,
}) => {
  const [tab, setTab] = useState<'stats' | 'import' | 'validate'>('import');
  const [koreanMax, setKoreanMax] = useState(
    String(dataset.examStats.koreanMaxStd)
  );
  const [mathMax, setMathMax] = useState(String(dataset.examStats.mathMaxStd));
  const [inqMax, setInqMax] = useState(
    String(dataset.examStats.inquiryMaxStd)
  );
  const [yearLabel, setYearLabel] = useState(dataset.examStats.yearLabel);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);

  const report = validateDataset(dataset);

  const handleSaveStats = (e: React.FormEvent) => {
    e.preventDefault();
    const k = Number(koreanMax);
    const m = Number(mathMax);
    const i = Number(inqMax);
    if (!Number.isFinite(k) || !Number.isFinite(m) || !Number.isFinite(i) || k <= 0 || m <= 0 || i <= 0) {
      setFeedback({
        type: 'err',
        message: '표준점수 최고점은 0보다 큰 숫자여야 합니다.',
      });
      return;
    }
    onUpdateDataset({
      ...dataset,
      examStats: {
        ...dataset.examStats,
        yearLabel: yearLabel.trim() || dataset.examStats.yearLabel,
        koreanMaxStd: k,
        mathMaxStd: m,
        inquiryMaxStd: i,
      },
    });
    setFeedback({
      type: 'ok',
      message: '평가원 표준점수 최고점 기준이 업데이트되었습니다.',
    });
  };

  const handleCutlineCsvUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = decodeCsvBuffer(await file.arrayBuffer());
    const res = importCutlineCsv(text, dataset);
    onUpdateDataset(res.bundle);
    setFeedback({
      type: res.errors.length > 0 && res.addedCount + res.updatedCount === 0 ? 'err' : 'ok',
      message: `입결 CSV 반영 완료: 신규 ${res.addedCount}건, 갱신 ${res.updatedCount}건, 건너뜀 ${res.skippedCount}건${
        res.errors.length > 0 ? ` (참고: ${res.errors[0]})` : ''
      }`,
    });
    e.target.value = '';
  };

  const handlePublicCsvUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = decodeCsvBuffer(await file.arrayBuffer());
    const res = importPublicCatalogCsv(text, dataset);
    if (res.errors.length > 0) {
      setFeedback({ type: 'err', message: res.errors.join(' ') });
    } else {
      onUpdateDataset(res.bundle);
      setFeedback({
        type: 'ok',
        message: `공공데이터포털 학과 목록 임포트 완료: 신규 ${res.addedCount}개 학과 추가 (총 ${res.bundle.universities.length}개 대학 / ${res.bundle.departments.length}개 학과)`,
      });
    }
    e.target.value = '';
  };

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importDatasetJson(text);
    if (!res.bundle) {
      setFeedback({ type: 'err', message: res.errors.join(' ') });
    } else {
      onUpdateDataset(res.bundle);
      setFeedback({
        type: 'ok',
        message: `JSON 데이터셋 복원 완료 (${res.bundle.universities.length}개교 / ${res.bundle.departments.length}개 학과)`,
      });
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                입시 데이터 · 수능 기준값 관리
              </h3>
              <p className="text-xs text-slate-500">
                공공데이터포털 전국 학과 CSV와 입결 CSV/JSON을 업로드해 전국 대학으로 확장하세요.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex gap-1.5 border-b border-slate-200 pb-2 text-xs">
          {(
            [
              ['import', 'CSV · 공공데이터 가져오기'],
              ['stats', '평가원 표점 최고점 설정'],
              ['validate', '데이터 무결성 검증'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setFeedback(null);
              }}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                tab === key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {feedback && (
          <div
            className={`mb-4 flex items-start gap-2 rounded-xl border p-3 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {tab === 'import' && (
          <div className="space-y-4 text-xs">
            {/* 1. 입결 CSV 템플릿 & 업로드 */}
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h4 className="font-bold text-slate-900">
                1. 입결·학과 CSV 템플릿 다운로드 및 업로드
              </h4>
              <p className="mt-1 text-slate-500">
                각 대학 입학처·어디가에서 확인한 최신 70% 컷, 충원순위, 백분위 컷을 엑셀로 정리한 뒤 업로드하세요.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      generateCutlineTemplateCsv(),
                      'college-go-cutline-template.csv',
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  입결 CSV 템플릿 내려받기
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700">
                  <Upload className="h-3.5 w-3.5" />
                  입결 CSV 업로드
                  <input
                    type="file"
                    accept=".csv"
                    onChange={handleCutlineCsvUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* 2. 공공데이터포털 전국대학별학과정보표준데이터 */}
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h4 className="font-bold text-slate-900">
                2. 공공데이터포털 [전국대학별학과정보표준데이터.csv] 일괄 반영
              </h4>
              <p className="mt-1 text-slate-500">
                공공데이터포털(`data.go.kr`)에서 받은 전국 4년제 대학·학과 표준 CSV(UTF-8/EUC-KR 자동 인식)를 업로드하면 기존 정밀 학과는 유지한 채 전국 대학·학과 목록을 한 번에 추가합니다.
              </p>
              <div className="mt-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  공공데이터포털 CSV 불러오기
                  <input
                    type="file"
                    accept=".csv"
                    onChange={handlePublicCsvUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* 3. 전체 JSON 백업 / 복원 */}
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h4 className="font-bold text-slate-900">
                3. 전체 데이터셋 JSON 내보내기 / 복원
              </h4>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      exportDatasetJson(dataset),
                      `college-go-dataset-${dataset.updatedAt}.json`,
                      'application/json;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  현재 데이터셋 JSON 저장
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100">
                  <Upload className="h-3.5 w-3.5" />
                  JSON 데이터셋 불러오기
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleJsonUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {tab === 'stats' && (
          <form onSubmit={handleSaveStats} className="space-y-3 text-xs">
            <p className="text-slate-500">
              표준점수 최고점 대비 비율을 반영하는 대학(연·고·성·한·시립 등) 계산에 사용됩니다. 수능 채점 발표 후 평가원 공식 최고점으로 맞춰주세요.
            </p>
            <label className="block">
              <span className="mb-1 block font-semibold text-slate-700">
                기준 학년도 라벨
              </span>
              <input
                type="text"
                value={yearLabel}
                onChange={(e) => setYearLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="mb-1 block font-semibold text-slate-700">
                  국어 표점 최고점
                </span>
                <input
                  type="number"
                  value={koreanMax}
                  onChange={(e) => setKoreanMax(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-right tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-slate-700">
                  수학 표점 최고점
                </span>
                <input
                  type="number"
                  value={mathMax}
                  onChange={(e) => setMathMax(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-right tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-slate-700">
                  탐구 대표 최고점
                </span>
                <input
                  type="number"
                  value={inqMax}
                  onChange={(e) => setInqMax(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-right tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setYearLabel(DEFAULT_EXAM_STATS.yearLabel);
                  setKoreanMax(String(DEFAULT_EXAM_STATS.koreanMaxStd));
                  setMathMax(String(DEFAULT_EXAM_STATS.mathMaxStd));
                  setInqMax(String(DEFAULT_EXAM_STATS.inquiryMaxStd));
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
              >
                기본값 복원
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-1.5 font-semibold text-white hover:bg-indigo-700"
              >
                기준값 저장
              </button>
            </div>
          </form>
        )}

        {tab === 'validate' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-500">등록 대학</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {report.stats.universities}개교
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-500">등록 모집단위</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {report.stats.departments}개
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <div className="text-emerald-700">정밀 환산 가능</div>
                <div className="mt-0.5 text-base font-bold text-emerald-900 tabular-nums">
                  {report.stats.preciseReadyCount}건
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="text-amber-700">백분위 근사 / 미등록</div>
                <div className="mt-0.5 text-base font-bold text-amber-900 tabular-nums">
                  {report.stats.percentileApproxCount} / {report.stats.noCutlineCount}
                </div>
              </div>
            </div>

            {report.errors.length > 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900">
                <div className="mb-1 font-bold">오류 ({report.errors.length}건)</div>
                <ul className="list-disc space-y-0.5 pl-4">
                  {report.errors.slice(0, 10).map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                데이터셋 참조 무결성 검증 통과 (오류 0건)
              </div>
            )}

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  onResetDefault();
                  setFeedback({
                    type: 'ok',
                    message: '기본 내장 데이터셋으로 초기화했습니다.',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                전체 데이터 기본값으로 초기화
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
