import type { Verdict } from '../engine/types.ts';

export function getVerdictBadgeStyle(verdict: Verdict): string {
  switch (verdict) {
    case '최초합':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case '추합 안정':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case '추합 적정':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case '추합 소신':
      return 'bg-orange-100 text-orange-800 border-orange-200';
    case '불합격':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case '지원불가':
      return 'bg-slate-200 text-slate-700 border-slate-300';
    case '입결미등록':
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function getVerdictBannerStyle(verdict: Verdict): string {
  switch (verdict) {
    case '최초합':
      return 'border-emerald-200 bg-emerald-50/80 text-emerald-950';
    case '추합 안정':
      return 'border-sky-200 bg-sky-50/80 text-sky-950';
    case '추합 적정':
      return 'border-amber-200 bg-amber-50/80 text-amber-950';
    case '추합 소신':
      return 'border-orange-200 bg-orange-50/80 text-orange-950';
    case '불합격':
      return 'border-rose-200 bg-rose-50/80 text-rose-950';
    case '지원불가':
    case '입결미등록':
      return 'border-slate-200 bg-slate-100/80 text-slate-900';
  }
}

export function getVerdictPriority(verdict: Verdict): number {
  switch (verdict) {
    case '최초합':
      return 1;
    case '추합 안정':
      return 2;
    case '추합 적정':
      return 3;
    case '추합 소신':
      return 4;
    case '불합격':
      return 5;
    case '입결미등록':
      return 6;
    case '지원불가':
      return 7;
  }
}
