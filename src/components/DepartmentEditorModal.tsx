import React, { useState } from 'react';
import { X } from 'lucide-react';
import type {
  AdmissionGroup,
  DepartmentEntry,
  DepartmentOverride,
  FormulaProfile,
  InquiryCategory,
  MathSubject,
  Region,
  Track,
  UniversityRecord,
} from '../engine/types.ts';

interface DepartmentEditorModalProps {
  universities: UniversityRecord[];
  formulas: FormulaProfile[];
  initialDepartment?: DepartmentEntry;
  presetUniversityId?: string;
  onClose: () => void;
  onSave: (payload: {
    newUniversity?: UniversityRecord;
    department: DepartmentEntry;
  }) => void;
}

export const DepartmentEditorModal: React.FC<DepartmentEditorModalProps> = ({
  universities,
  formulas,
  initialDepartment,
  presetUniversityId,
  onClose,
  onSave,
}) => {
  const isEditing = Boolean(initialDepartment);
  const [univMode, setUnivMode] = useState<'existing' | 'new'>('existing');
  const [universityId, setUniversityId] = useState(
    initialDepartment?.universityId ??
      presetUniversityId ??
      universities[0]?.id ??
      ''
  );
  const [newUnivName, setNewUnivName] = useState('');
  const [newUnivRegion, setNewUnivRegion] = useState<Region>('서울');

  const [college, setCollege] = useState(initialDepartment?.college ?? '');
  const [name, setName] = useState(initialDepartment?.name ?? '');
  const [group, setGroup] = useState<AdmissionGroup>(
    initialDepartment?.group ?? '가'
  );
  const [track, setTrack] = useState<Track>(initialDepartment?.track ?? '인문');
  const [admissionType, setAdmissionType] = useState(
    initialDepartment?.admissionType ?? '일반전형'
  );
  const [formulaId, setFormulaId] = useState(
    initialDepartment?.formulaId ?? ''
  );

  const [quota, setQuota] = useState(
    String(initialDepartment?.prevYear.quota ?? 30)
  );
  const [competitionRate, setCompetitionRate] = useState(
    initialDepartment?.prevYear.competitionRate !== undefined
      ? String(initialDepartment.prevYear.competitionRate)
      : ''
  );
  const [additionalPassRank, setAdditionalPassRank] = useState(
    initialDepartment?.prevYear.additionalPassRank !== undefined
      ? String(initialDepartment.prevYear.additionalPassRank)
      : ''
  );
  const [cut70Score, setCut70Score] = useState(
    initialDepartment?.prevYear.cut70Score !== undefined
      ? String(initialDepartment.prevYear.cut70Score)
      : ''
  );
  const [cut70PercentileAvg, setCut70PercentileAvg] = useState(
    initialDepartment?.prevYear.cut70PercentileAvg !== undefined
      ? String(initialDepartment.prevYear.cut70PercentileAvg)
      : ''
  );
  const [nonCsatFactor, setNonCsatFactor] = useState(
    initialDepartment?.nonCsatFactor ?? ''
  );

  const [requireCalcGeo, setRequireCalcGeo] = useState(
    Boolean(
      initialDepartment?.override?.requiredMath?.includes('미적분') &&
        initialDepartment?.override?.requiredMath?.includes('기하')
    )
  );
  const [requiredInq, setRequiredInq] = useState<'' | InquiryCategory>(
    initialDepartment?.override?.requiredInquiryCategory ?? ''
  );
  const [inquiryCountOverride, setInquiryCountOverride] = useState<'' | '1' | '2'>(
    initialDepartment?.override?.inquiryCount
      ? (String(initialDepartment.override.inquiryCount) as '1' | '2')
      : ''
  );
  const [allowSecondLang, setAllowSecondLang] = useState(
    Boolean(initialDepartment?.override?.allowSecondLangReplace)
  );

  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('학과(모집단위) 이름을 입력해주세요.');
      return;
    }

    let targetUnivId = universityId;
    let newUniversity: UniversityRecord | undefined;

    if (univMode === 'new') {
      if (!newUnivName.trim()) {
        setError('새 대학교 이름을 입력해주세요.');
        return;
      }
      targetUnivId = `custom-univ-${Date.now()}`;
      newUniversity = {
        id: targetUnivId,
        name: newUnivName.trim(),
        region: newUnivRegion,
      };
    }

    const override: DepartmentOverride = {
      ...(initialDepartment?.override ?? {}),
    };
    if (requireCalcGeo) {
      override.requiredMath = ['미적분', '기하'] as MathSubject[];
    } else {
      delete override.requiredMath;
    }
    if (requiredInq) {
      override.requiredInquiryCategory = requiredInq;
      override.minInquiryCategoryCount = 2;
    } else {
      delete override.requiredInquiryCategory;
      delete override.minInquiryCategoryCount;
    }
    if (inquiryCountOverride) {
      override.inquiryCount = Number(inquiryCountOverride) as 1 | 2;
    } else {
      delete override.inquiryCount;
    }
    if (allowSecondLang) {
      override.allowSecondLangReplace = true;
    } else {
      delete override.allowSecondLangReplace;
    }

    const hasOverride = Object.keys(override).length > 0;
    const optNum = (s: string): number | undefined => {
      const t = s.trim();
      if (!t) return undefined;
      const n = Number(t);
      return Number.isFinite(n) ? n : undefined;
    };

    const dept: DepartmentEntry = {
      id: initialDepartment?.id ?? `custom-dept-${Date.now()}`,
      universityId: targetUnivId,
      college: college.trim() || '단과대학',
      name: name.trim(),
      group,
      track,
      admissionType: admissionType.trim() || '일반전형',
      formulaId: formulaId || undefined,
      override: hasOverride ? override : undefined,
      nonCsatFactor: nonCsatFactor.trim() || undefined,
      prevYear: {
        year: initialDepartment?.prevYear.year ?? 2026,
        quota: optNum(quota) ?? 30,
        competitionRate: optNum(competitionRate),
        additionalPassRank: optNum(additionalPassRank),
        cut70Score: optNum(cut70Score),
        cut70PercentileAvg: optNum(cut70PercentileAvg),
      },
      dataSource: '사용자입력',
    };

    onSave({ newUniversity, department: dept });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isEditing ? '학과 조건 및 입결 직접 수정' : '새 대학·학과 추가'}
            </h3>
            <p className="text-xs text-slate-500">
              환산식이 없는 대학은 [환산식 없음]으로 두고 백분위 70% 컷만 입력해도 즉시 근사 예측이 가능합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* 대학 선택/신규 */}
          {!isEditing && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="mb-2 flex items-center gap-3">
                <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="radio"
                    checked={univMode === 'existing'}
                    onChange={() => setUnivMode('existing')}
                  />
                  기존 대학 선택
                </label>
                <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="radio"
                    checked={univMode === 'new'}
                    onChange={() => setUnivMode('new')}
                  />
                  새 대학교 직접 등록
                </label>
              </div>

              {univMode === 'existing' ? (
                <select
                  value={universityId}
                  onChange={(e) => setUniversityId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                >
                  {universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.region})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newUnivName}
                    onChange={(e) => setNewUnivName(e.target.value)}
                    placeholder="예: 충남대학교"
                    className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  />
                  <select
                    value={newUnivRegion}
                    onChange={(e) => setNewUnivRegion(e.target.value as Region)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="서울">서울</option>
                    <option value="경기·인천">경기·인천</option>
                    <option value="충청">충청</option>
                    <option value="영남">영남</option>
                    <option value="호남">호남</option>
                    <option value="강원·제주">강원·제주</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* 기본 정보 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="col-span-2 block">
              <span className="mb-1 block font-semibold text-slate-700">
                학과(모집단위)명 *
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 컴퓨터공학과"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-semibold text-slate-700">단과대학</span>
              <input
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="예: 공과대학"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block font-semibold text-slate-700">군</span>
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value as AdmissionGroup)}
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                >
                  <option value="가">가군</option>
                  <option value="나">나군</option>
                  <option value="다">다군</option>
                  <option value="군외">군외</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-slate-700">계열</span>
                <select
                  value={track}
                  onChange={(e) => setTrack(e.target.value as Track)}
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                >
                  <option value="인문">인문</option>
                  <option value="자연">자연</option>
                  <option value="의약학">의약학</option>
                  <option value="통합">통합</option>
                </select>
              </label>
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block font-semibold text-slate-700">
              정시 전형명 (예: 일반전형, 교과우수전형, 일반전형1(4영역))
            </span>
            <input
              type="text"
              value={admissionType}
              onChange={(e) => setAdmissionType(e.target.value)}
              placeholder="일반전형"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </label>

          {/* 환산식 연결 */}
          <label className="block">
            <span className="mb-1 block font-semibold text-slate-700">
              적용 환산식 규칙
            </span>
            <select
              value={formulaId}
              onChange={(e) => setFormulaId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
            >
              <option value="">
                환산식 없음 (국·수·탐 백분위 70% 컷 기반 근사 모드)
              </option>
              {formulas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} ({f.id})
                </option>
              ))}
            </select>
          </label>

          {/* 전년도 입결 */}
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 font-bold text-slate-800">전년도 입시결과(입결)</div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <label className="block">
                <span className="mb-1 block text-slate-500">모집인원</span>
                <input
                  type="number"
                  value={quota}
                  onChange={(e) => setQuota(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-right tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-slate-500">경쟁률</span>
                <input
                  type="number"
                  step="0.1"
                  value={competitionRate}
                  onChange={(e) => setCompetitionRate(e.target.value)}
                  placeholder="4.5"
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-right tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-slate-500">충원합격 번호</span>
                <input
                  type="number"
                  value={additionalPassRank}
                  onChange={(e) => setAdditionalPassRank(e.target.value)}
                  placeholder="15"
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-right tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-indigo-700">
                  환산 70% 컷
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={cut70Score}
                  onChange={(e) => setCut70Score(e.target.value)}
                  placeholder="정밀예측용"
                  className="w-full rounded-lg border border-indigo-200 px-2 py-1.5 text-right tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-amber-700">
                  백분위 70% 컷
                </span>
                <input
                  type="number"
                  step="0.1"
                  value={cut70PercentileAvg}
                  onChange={(e) => setCut70PercentileAvg(e.target.value)}
                  placeholder="예: 91.5"
                  className="w-full rounded-lg border border-amber-200 px-2 py-1.5 text-right tabular-nums"
                />
              </label>
            </div>
          </div>

          {/* 학과별 세부 조건 예외 */}
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 font-bold text-slate-800">
              학과별 세부 예외 조건 (선택)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={requireCalcGeo}
                  onChange={(e) => setRequireCalcGeo(e.target.checked)}
                />
                수학 미적분/기하 필수 지정
              </label>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={allowSecondLang}
                  onChange={(e) => setAllowSecondLang(e.target.checked)}
                />
                제2외국어·한문 사탐 1과목 대체 허용
              </label>
              <label className="block">
                <span className="mb-1 block text-slate-500">탐구 필수 지정</span>
                <select
                  value={requiredInq}
                  onChange={(e) =>
                    setRequiredInq(e.target.value as '' | InquiryCategory)
                  }
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                >
                  <option value="">제한 없음</option>
                  <option value="과탐">과탐 2과목 필수</option>
                  <option value="사탐">사탐 2과목 필수</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-slate-500">탐구 반영 과목 수</span>
                <select
                  value={inquiryCountOverride}
                  onChange={(e) =>
                    setInquiryCountOverride(e.target.value as '' | '1' | '2')
                  }
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                >
                  <option value="">환산식 기본값 따름</option>
                  <option value="2">2과목 모두 반영</option>
                  <option value="1">우수 1과목만 반영</option>
                </select>
              </label>
            </div>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-slate-500">
                수능 외 반영 요소 경고 문구 (예: 면접 10%, 교과평가 20%)
              </span>
              <input
                type="text"
                value={nonCsatFactor}
                onChange={(e) => setNonCsatFactor(e.target.value)}
                placeholder="비워두면 수능 100% 학과로 표시"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
            >
              저장 후 즉시 반영
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
