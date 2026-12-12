import type {
  PortfolioDiagnosis,
  PortfolioSlots,
  PredictionResult,
} from './types.ts';

export const ADMISSION_GROUPS: ('가' | '나' | '다')[] = ['가', '나', '다'];

export function diagnosePortfolio(
  slots: PortfolioSlots,
  resultsByDeptId: Map<string, PredictionResult>
): PortfolioDiagnosis {
  const selectedResults: PredictionResult[] = [];

  for (const group of ADMISSION_GROUPS) {
    const deptId = slots[group];
    if (!deptId) continue;
    const res = resultsByDeptId.get(deptId);
    if (res && res.department.group === group) {
      selectedResults.push(res);
    }
  }

  let stableCount = 0;
  let moderateCount = 0;
  let reachCount = 0;
  let riskyCount = 0;
  let unpredictableCount = 0;

  for (const r of selectedResults) {
    switch (r.verdict) {
      case '최초합':
      case '추합 안정':
        stableCount++;
        break;
      case '추합 적정':
        moderateCount++;
        break;
      case '추합 소신':
        reachCount++;
        break;
      case '불합격':
      case '지원불가':
        riskyCount++;
        break;
      case '입결미등록':
        unpredictableCount++;
        break;
    }
  }

  const selectedCount = selectedResults.length;
  if (selectedCount < 3) {
    return {
      selectedCount,
      stableCount,
      moderateCount,
      reachCount,
      riskyCount,
      unpredictableCount,
      riskLevel: '미완성',
      headline: `가·나·다군 중 ${selectedCount}/3장 선택됨`,
      advice:
        '가군, 나군, 다군에서 각각 1개씩 총 3개 모집단위를 담으면 전체 지원 포트폴리오 안정성을 진단해드립니다.',
    };
  }

  if (riskyCount >= 2 || (riskyCount === 1 && reachCount === 2)) {
    return {
      selectedCount,
      stableCount,
      moderateCount,
      reachCount,
      riskyCount,
      unpredictableCount,
      riskLevel: '고위험',
      headline: '고위험 조합 — 3패(전부 탈락) 가능성 주의',
      advice:
        '불합격·지원불가 또는 소신 카드 비중이 매우 높습니다. 최소 1개 군은 최초합/추합 안정권으로 낮춰 안전판을 확보하세요.',
    };
  }

  if (stableCount === 0 && (reachCount >= 2 || riskyCount >= 1)) {
    return {
      selectedCount,
      stableCount,
      moderateCount,
      reachCount,
      riskyCount,
      unpredictableCount,
      riskLevel: '상향공격형',
      headline: '상향 공격형 조합 — 안정 카드 없음',
      advice:
        '적정·소신 위주의 공격적 배치입니다. 재수 불사 전략이 아니라면 1개 군을 추합 안정 이상으로 조정하는 것을 권장합니다.',
    };
  }

  if (stableCount >= 2 && reachCount === 0 && riskyCount === 0) {
    return {
      selectedCount,
      stableCount,
      moderateCount,
      reachCount,
      riskyCount,
      unpredictableCount,
      riskLevel: '안정형',
      headline: '안정 중심 조합 — 합격 가능성 높음',
      advice:
        '안정 카드가 2장 이상 확보되어 있습니다. 여력이 있다면 1개 군은 적정·소신 카드로 상향 지원을 검토해보세요.',
    };
  }

  return {
    selectedCount,
    stableCount,
    moderateCount,
    reachCount,
    riskyCount,
    unpredictableCount,
    riskLevel: '균형형',
    headline: '이상적인 균형 조합 (안정·적정·소신 배분)',
    advice:
      '안정권과 적정/소신권이 균형 있게 배치되어 있습니다. 전년도 충원율과 수능 외 반영 요소(교과·면접)를 최종 확인하세요.',
  };
}
