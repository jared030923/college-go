import React, { useState } from 'react';
import { AlertTriangle, Bookmark, Check, CheckCircle2, Link2, Save, Trash2, X } from 'lucide-react';
import { ADMISSION_GROUPS, diagnosePortfolio } from '../engine/portfolio.ts';
import type {
  AdmissionGroup,
  PortfolioSlots,
  PredictionResult,
  SavedPortfolio,
} from '../engine/types.ts';
import { getVerdictBadgeStyle } from './verdictStyles.ts';

interface PortfolioPanelProps {
  slots: PortfolioSlots;
  resultsByDeptId: Map<string, PredictionResult>;
  savedPortfolios: SavedPortfolio[];
  onRemoveSlot: (group: AdmissionGroup) => void;
  onSelectDepartment: (univId: string, deptId: string) => void;
  onSavePortfolio: (name: string) => void;
  onLoadPortfolio: (saved: SavedPortfolio) => void;
  onDeletePortfolio: (id: string) => void;
  onCopyShareLink?: (includeScore: boolean) => Promise<boolean> | boolean;
}

export const PortfolioPanel: React.FC<PortfolioPanelProps> = ({
  slots,
  resultsByDeptId,
  savedPortfolios,
  onRemoveSlot,
  onSelectDepartment,
  onSavePortfolio,
  onLoadPortfolio,
  onDeletePortfolio,
  onCopyShareLink,
}) => {
  const [comboName, setComboName] = useState('');
  const [includeScoreInShare, setIncludeScoreInShare] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const diagnosis = diagnosePortfolio(slots, resultsByDeptId);

  const handleShareClick = async () => {
    if (!onCopyShareLink) return;
    const ok = await onCopyShareLink(includeScoreInShare);
    if (ok) {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    }
  };

  const bannerColors =
    diagnosis.riskLevel === '고위험'
      ? 'border-rose-200 bg-rose-50 text-rose-900'
      : diagnosis.riskLevel === '상향공격형'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : diagnosis.riskLevel === '안정형' || diagnosis.riskLevel === '균형형'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
          : 'border-slate-200 bg-slate-50 text-slate-700';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      comboName.trim() || `조합 ${savedPortfolios.length + 1}`;
    onSavePortfolio(label);
    setComboName('');
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">
            가·나·다군 3장 지원 포트폴리오
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCopyShareLink && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeScoreInShare}
                  onChange={(e) => setIncludeScoreInShare(e.target.checked)}
                  className="h-3.5 w-3.5 accent-indigo-600"
                />
                내 성적 포함
              </label>
              <button
                type="button"
                onClick={() => void handleShareClick()}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
              >
                {shareCopied ? (
                  <>
                    <Check className="h-3 w-3" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Link2 className="h-3 w-3" />
                    링크 복사
                  </>
                )}
              </button>
            </div>
          )}

          <form onSubmit={handleSave} className="flex items-center gap-1.5">
            <input
              type="text"
              value={comboName}
              onChange={(e) => setComboName(e.target.value)}
              placeholder="조합 이름 (예: 안정)"
              className="w-40 rounded-lg border border-slate-200 px-2.5 py-1 text-xs focus:border-indigo-400 focus:outline-none sm:w-44"
            />
            <button
              type="submit"
              disabled={diagnosis.selectedCount === 0}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              저장
            </button>
          </form>
        </div>
      </div>

      {/* 3군 카드 */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {ADMISSION_GROUPS.map((group) => {
          const deptId = slots[group];
          const res = deptId ? resultsByDeptId.get(deptId) : undefined;
          return (
            <div
              key={group}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3"
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                  {group}군
                </span>
                {res && (
                  <button
                    type="button"
                    onClick={() => onRemoveSlot(group)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    title="제거"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {res ? (
                <button
                  type="button"
                  onClick={() =>
                    onSelectDepartment(res.university.id, res.department.id)
                  }
                  className="text-left"
                >
                  <div className="truncate text-xs font-bold text-slate-900">
                    {res.university.name}
                  </div>
                  <div className="truncate text-xs text-slate-600">
                    {res.department.name}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${getVerdictBadgeStyle(
                        res.verdict
                      )}`}
                    >
                      {res.verdict}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {res.scoreDiffFrom70 !== null
                        ? `${res.scoreDiffFrom70 > 0 ? '+' : ''}${res.scoreDiffFrom70.toFixed(1)}점`
                        : res.percentileDiffFrom70 !== null
                          ? `${res.percentileDiffFrom70 > 0 ? '+' : ''}${res.percentileDiffFrom70.toFixed(1)}%p`
                          : ''}
                    </span>
                  </div>
                </button>
              ) : (
                <div className="py-3 text-center text-xs text-slate-400">
                  {group}군 모집단위 미선택
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 조합 진단 */}
      <div
        className={`mt-3 flex items-start gap-2 rounded-xl border p-3 text-xs ${bannerColors}`}
      >
        {diagnosis.riskLevel === '고위험' ||
        diagnosis.riskLevel === '상향공격형' ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <div>
          <div className="font-bold">{diagnosis.headline}</div>
          <div className="mt-0.5 opacity-90">{diagnosis.advice}</div>
        </div>
      </div>

      {/* 저장된 조합 목록 */}
      {savedPortfolios.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-2.5">
          <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
            저장된 조합 ({savedPortfolios.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {savedPortfolios.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onLoadPortfolio(item)}
                  className="font-medium text-slate-700 hover:text-indigo-600"
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePortfolio(item.id)}
                  className="text-slate-400 hover:text-rose-600"
                  title="삭제"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
