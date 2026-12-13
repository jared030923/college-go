import React, { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  SCIENCE_SUBJECTS,
  SCORE_PRESETS,
  SECOND_LANG_SUBJECTS,
  SOCIAL_SUBJECTS,
} from '../data/examStats.ts';
import { getSubjectStdBounds, lookupScoreFromStd } from '../engine/scoreLookup.ts';
import type {
  InquiryCategory,
  KoreanSubject,
  MathSubject,
  StudentScore,
} from '../engine/types.ts';

interface ScoreInputPanelProps {
  score: StudentScore;
  onChange: (next: StudentScore) => void;
}

function clampInt(val: string, min: number, max: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export const ScoreInputPanel: React.FC<ScoreInputPanelProps> = ({
  score,
  onChange,
}) => {
  const [autoMapStd, setAutoMapStd] = useState(true);
  const [showSecondLang, setShowSecondLang] = useState(
    Boolean(score.secondLang?.enabled)
  );

  const sameInquirySelected =
    score.inquiry1.category === score.inquiry2.category &&
    score.inquiry1.subject === score.inquiry2.subject;

  const avgPercentile = (
    (score.korean.percentile +
      score.math.percentile +
      (score.inquiry1.percentile + score.inquiry2.percentile) / 2) /
    3
  ).toFixed(2);

  const korBounds = getSubjectStdBounds('국어');
  const mathBounds = getSubjectStdBounds('수학');

  const handleKoreanStdChange = (raw: string) => {
    const num = clampInt(raw, 0, 200);
    if (autoMapStd) {
      const mapped = lookupScoreFromStd('국어', num);
      onChange({
        ...score,
        korean: {
          ...score.korean,
          stdScore: num > korBounds.maxStd ? korBounds.maxStd : num,
          percentile: mapped.percentile,
          grade: mapped.grade,
        },
      });
    } else {
      onChange({
        ...score,
        korean: { ...score.korean, stdScore: num },
      });
    }
  };

  const handleMathStdChange = (raw: string) => {
    const num = clampInt(raw, 0, 200);
    if (autoMapStd) {
      const mapped = lookupScoreFromStd('수학', num);
      onChange({
        ...score,
        math: {
          ...score.math,
          stdScore: num > mathBounds.maxStd ? mathBounds.maxStd : num,
          percentile: mapped.percentile,
          grade: mapped.grade,
        },
      });
    } else {
      onChange({
        ...score,
        math: { ...score.math, stdScore: num },
      });
    }
  };

  const handleInquiryStdChange = (
    slot: 'inquiry1' | 'inquiry2',
    raw: string
  ) => {
    const item = score[slot];
    const bounds = getSubjectStdBounds(item.subject);
    const num = clampInt(raw, 0, 100);
    if (autoMapStd) {
      const mapped = lookupScoreFromStd(item.subject, num);
      onChange({
        ...score,
        [slot]: {
          ...item,
          stdScore: num > bounds.maxStd ? bounds.maxStd : num,
          percentile: mapped.percentile,
          grade: mapped.grade,
        },
      });
    } else {
      onChange({
        ...score,
        [slot]: { ...item, stdScore: num },
      });
    }
  };

  const updateInquiryCategory = (
    slot: 'inquiry1' | 'inquiry2',
    category: InquiryCategory
  ) => {
    const list = category === '사탐' ? SOCIAL_SUBJECTS : SCIENCE_SUBJECTS;
    const otherSlot = slot === 'inquiry1' ? score.inquiry2 : score.inquiry1;
    const fallbackSubject =
      list.find((s) => s !== otherSlot.subject) ?? list[0];
    if (autoMapStd) {
      const mapped = lookupScoreFromStd(fallbackSubject, score[slot].stdScore);
      onChange({
        ...score,
        [slot]: {
          ...score[slot],
          category,
          subject: fallbackSubject,
          stdScore: mapped.stdScore,
          percentile: mapped.percentile,
          grade: mapped.grade,
        },
      });
    } else {
      onChange({
        ...score,
        [slot]: {
          ...score[slot],
          category,
          subject: fallbackSubject,
        },
      });
    }
  };

  const updateInquirySubject = (
    slot: 'inquiry1' | 'inquiry2',
    subject: string
  ) => {
    const item = score[slot];
    if (autoMapStd) {
      const mapped = lookupScoreFromStd(subject, item.stdScore);
      onChange({
        ...score,
        [slot]: {
          ...item,
          subject,
          stdScore: mapped.stdScore,
          percentile: mapped.percentile,
          grade: mapped.grade,
        },
      });
    } else {
      onChange({
        ...score,
        [slot]: { ...item, subject },
      });
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            수능 성적표 입력
          </h2>
          <p className="text-xs text-slate-500">
            국·수·탐 평균 백분위{' '}
            <span className="font-semibold text-indigo-600 tabular-nums">
              {avgPercentile}
            </span>
            %
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(SCORE_PRESETS[0].score)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          title="기본 성적으로 되돌리기"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          초기화
        </button>
      </div>

      {/* 2027 표점 -> 백분위/등급 자동입력 토글 */}
      <div className="mb-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-indigo-900">
            <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
            2027 표점 입력 시 백분위·등급 자동계산
          </span>
          <input
            type="checkbox"
            checked={autoMapStd}
            onChange={(e) => setAutoMapStd(e.target.checked)}
            className="h-4 w-4 rounded border-indigo-300 text-indigo-600"
          />
        </label>
        <p className="mt-1 text-[10px] leading-snug text-indigo-700/80">
          2027 평가원 공식 1점 단위 표준점수 도수분포표 기준 자동 변환입니다. 성적통지표와 다르면 백분위·등급 칸을 직접 수정하세요.
        </p>
      </div>

      {/* 원클릭 성적 프리셋 */}
      <div className="mb-3 space-y-1.5">
        <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          <Sparkles className="h-3 w-3 text-indigo-500" />
          예시 성적 빠른 입력
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
          {SCORE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChange(preset.score);
                setShowSecondLang(Boolean(preset.score.secondLang?.enabled));
              }}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/60"
            >
              <div className="text-xs font-semibold text-slate-800">
                {preset.label}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {preset.description}
              </div>
            </button>
          ))}
        </div>
      </div>

      {sameInquirySelected && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>탐구1과 탐구2에 동일한 과목이 선택되어 있습니다.</span>
        </div>
      )}

      <div className="space-y-3 text-xs">
        {/* 국어 */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <span className="font-semibold text-slate-800">국어</span>
              <span className="ml-1.5 text-[10px] text-slate-400 tabular-nums">
                (최고 {korBounds.maxStd} / 1컷 {korBounds.grade1Cut})
              </span>
            </div>
            <select
              value={score.korean.subject}
              onChange={(e) =>
                onChange({
                  ...score,
                  korean: {
                    ...score.korean,
                    subject: e.target.value as KoreanSubject,
                  },
                })
              }
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
            >
              <option value="화법과 작문">화법과 작문</option>
              <option value="언어와 매체">언어와 매체</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-indigo-700">
                표준점수
              </span>
              <input
                type="number"
                min={korBounds.minStd}
                max={autoMapStd ? korBounds.maxStd : 200}
                value={score.korean.stdScore}
                onChange={(e) => handleKoreanStdChange(e.target.value)}
                className="w-full rounded-md border border-indigo-200 bg-white px-2 py-1 text-right font-semibold tabular-nums"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-500">
                백분위{autoMapStd ? '(자동)' : ''}
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={score.korean.percentile}
                onChange={(e) =>
                  onChange({
                    ...score,
                    korean: {
                      ...score.korean,
                      percentile: clampInt(e.target.value, 0, 100),
                    },
                  })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-medium tabular-nums"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-500">
                등급{autoMapStd ? '(자동)' : ''}
              </span>
              <input
                type="number"
                min={1}
                max={9}
                value={score.korean.grade}
                onChange={(e) =>
                  onChange({
                    ...score,
                    korean: {
                      ...score.korean,
                      grade: clampInt(e.target.value, 1, 9),
                    },
                  })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-medium tabular-nums"
              />
            </label>
          </div>
        </div>

        {/* 수학 */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <span className="font-semibold text-slate-800">수학</span>
              <span className="ml-1.5 text-[10px] text-slate-400 tabular-nums">
                (최고 {mathBounds.maxStd} / 1컷 {mathBounds.grade1Cut})
              </span>
            </div>
            <select
              value={score.math.subject}
              onChange={(e) =>
                onChange({
                  ...score,
                  math: {
                    ...score.math,
                    subject: e.target.value as MathSubject,
                  },
                })
              }
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
            >
              <option value="확률과 통계">확률과 통계</option>
              <option value="미적분">미적분</option>
              <option value="기하">기하</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-indigo-700">
                표준점수
              </span>
              <input
                type="number"
                min={mathBounds.minStd}
                max={autoMapStd ? mathBounds.maxStd : 200}
                value={score.math.stdScore}
                onChange={(e) => handleMathStdChange(e.target.value)}
                className="w-full rounded-md border border-indigo-200 bg-white px-2 py-1 text-right font-semibold tabular-nums"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-500">
                백분위{autoMapStd ? '(자동)' : ''}
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={score.math.percentile}
                onChange={(e) =>
                  onChange({
                    ...score,
                    math: {
                      ...score.math,
                      percentile: clampInt(e.target.value, 0, 100),
                    },
                  })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-medium tabular-nums"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-500">
                등급{autoMapStd ? '(자동)' : ''}
              </span>
              <input
                type="number"
                min={1}
                max={9}
                value={score.math.grade}
                onChange={(e) =>
                  onChange({
                    ...score,
                    math: {
                      ...score.math,
                      grade: clampInt(e.target.value, 1, 9),
                    },
                  })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-medium tabular-nums"
              />
            </label>
          </div>
        </div>

        {/* 영어 & 한국사 */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5">
            <span className="mb-1.5 block font-semibold text-slate-800">
              영어 (절대평가)
            </span>
            <select
              value={score.english.grade}
              onChange={(e) =>
                onChange({
                  ...score,
                  english: { grade: clampInt(e.target.value, 1, 9) },
                })
              }
              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-medium tabular-nums"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                <option key={g} value={g}>
                  {g}등급
                </option>
              ))}
            </select>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5">
            <span className="mb-1.5 block font-semibold text-slate-800">
              한국사 (절대평가)
            </span>
            <select
              value={score.history.grade}
              onChange={(e) =>
                onChange({
                  ...score,
                  history: { grade: clampInt(e.target.value, 1, 9) },
                })
              }
              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-medium tabular-nums"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                <option key={g} value={g}>
                  {g}등급
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 탐구 1, 2 */}
        {(['inquiry1', 'inquiry2'] as const).map((slot, idx) => {
          const item = score[slot];
          const subjectList =
            item.category === '사탐' ? SOCIAL_SUBJECTS : SCIENCE_SUBJECTS;
          const inqBounds = getSubjectStdBounds(item.subject);
          return (
            <div
              key={slot}
              className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5"
            >
              <div className="mb-2 flex items-center justify-between gap-1.5">
                <div>
                  <span className="font-semibold text-slate-800">
                    탐구 {idx + 1}
                  </span>
                  <span className="ml-1 text-[10px] text-slate-400 tabular-nums">
                    (최고 {inqBounds.maxStd}/1컷 {inqBounds.grade1Cut})
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <select
                    value={item.category}
                    onChange={(e) =>
                      updateInquiryCategory(
                        slot,
                        e.target.value as InquiryCategory
                      )
                    }
                    className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs font-medium text-slate-700"
                  >
                    <option value="사탐">사탐</option>
                    <option value="과탐">과탐</option>
                  </select>
                  <select
                    value={item.subject}
                    onChange={(e) => updateInquirySubject(slot, e.target.value)}
                    className="max-w-[110px] rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {subjectList.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-indigo-700">
                    표준점수
                  </span>
                  <input
                    type="number"
                    min={inqBounds.minStd}
                    max={autoMapStd ? inqBounds.maxStd : 100}
                    value={item.stdScore}
                    onChange={(e) =>
                      handleInquiryStdChange(slot, e.target.value)
                    }
                    className="w-full rounded-md border border-indigo-200 bg-white px-2 py-1 text-right font-semibold tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-500">
                    백분위{autoMapStd ? '(자동)' : ''}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={item.percentile}
                    onChange={(e) =>
                      onChange({
                        ...score,
                        [slot]: {
                          ...item,
                          percentile: clampInt(e.target.value, 0, 100),
                        },
                      })
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-medium tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-500">
                    등급{autoMapStd ? '(자동)' : ''}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={9}
                    value={item.grade}
                    onChange={(e) =>
                      onChange({
                        ...score,
                        [slot]: {
                          ...item,
                          grade: clampInt(e.target.value, 1, 9),
                        },
                      })
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-medium tabular-nums"
                  />
                </label>
              </div>
            </div>
          );
        })}

        {/* 제2외국어/한문 접이식 */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5">
          <button
            type="button"
            onClick={() => setShowSecondLang((prev) => !prev)}
            className="flex w-full items-center justify-between text-left font-semibold text-slate-700"
          >
            <span>
              제2외국어/한문{' '}
              <span className="font-normal text-slate-400">(선택)</span>
            </span>
            {showSecondLang ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showSecondLang && (
            <div className="mt-2.5 space-y-2 border-t border-slate-200 pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(score.secondLang?.enabled)}
                  onChange={(e) =>
                    onChange({
                      ...score,
                      secondLang: {
                        enabled: e.target.checked,
                        subject: score.secondLang?.subject ?? '아랍어Ⅰ',
                        grade: score.secondLang?.grade ?? 2,
                      },
                    })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                사탐 대체 가능 대학에 제2외국어 반영
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={score.secondLang?.subject ?? '아랍어Ⅰ'}
                  onChange={(e) =>
                    onChange({
                      ...score,
                      secondLang: {
                        enabled: score.secondLang?.enabled ?? true,
                        subject: e.target.value,
                        grade: score.secondLang?.grade ?? 2,
                      },
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  {SECOND_LANG_SUBJECTS.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
                <select
                  value={score.secondLang?.grade ?? 2}
                  onChange={(e) =>
                    onChange({
                      ...score,
                      secondLang: {
                        enabled: score.secondLang?.enabled ?? true,
                        subject: score.secondLang?.subject ?? '아랍어Ⅰ',
                        grade: clampInt(e.target.value, 1, 9),
                      },
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                    <option key={g} value={g}>
                      {g}등급
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
