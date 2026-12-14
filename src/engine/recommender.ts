import type {
  PortfolioSlots,
  PredictionResult,
  Region,
  Track,
} from './types.ts';

export type RecommendTier = '안정' | '적정' | '소신';

export interface RecommendationFilter {
  region: '전체' | Region;
  track: '전체' | Track;
  onlyPrecise: boolean;
  excludeCarryover: boolean;
}

export interface GroupRecommendation {
  group: '가' | '나' | '다';
  tiers: Record<RecommendTier, PredictionResult[]>;
}

const GROUPS: ('가' | '나' | '다')[] = ['가', '나', '다'];
const TIERS: RecommendTier[] = ['안정', '적정', '소신'];
const SPECIAL_ADMISSION_RE =
  /농어촌|저소득|기초|장애인|만학도|서해|군사|국가보훈|지역의사|특성화|기회균형|다자녀|특수교육|사회배려/;

function toTier(verdict: PredictionResult['verdict']): RecommendTier | null {
  if (verdict === '최초합' || verdict === '추합 안정') return '안정';
  if (verdict === '추합 적정') return '적정';
  if (verdict === '추합 소신') return '소신';
  return null;
}

function cutlineRankScore(r: PredictionResult): number {
  if (typeof r.cut70PercentileAvg === 'number') return r.cut70PercentileAvg;
  const cut = r.adjustedCut70Score ?? r.cut70Score;
  if (typeof cut === 'number' && typeof r.scale === 'number' && r.scale > 0) {
    return (cut / r.scale) * 100;
  }
  return 0;
}

function compareRecommendation(a: PredictionResult, b: PredictionResult): number {
  const preciseDiff = (b.mode === 'precise' ? 1 : 0) - (a.mode === 'precise' ? 1 : 0);
  if (preciseDiff !== 0) return preciseDiff;

  const cutDiff = cutlineRankScore(b) - cutlineRankScore(a);
  if (Math.abs(cutDiff) > 0.05) return cutDiff;

  return (b.department.prevYear.quota ?? 0) - (a.department.prevYear.quota ?? 0);
}

/**
 * 성적 예측 결과를 가·나·다군 및 안정/적정/소신 3티어로 분류·정렬해 추천 목록을 만든다.
 */
export function recommendByGroup(
  results: PredictionResult[],
  filter: RecommendationFilter,
  limitPerTier = 5
): GroupRecommendation[] {
  const buckets = new Map<'가' | '나' | '다', Record<RecommendTier, PredictionResult[]>>();
  for (const g of GROUPS) {
    buckets.set(g, { 안정: [], 적정: [], 소신: [] });
  }

  for (const r of results) {
    if (!r.eligible || r.mode === 'no-cutline') continue;
    if (r.department.group === '군외') continue;
    if (SPECIAL_ADMISSION_RE.test(`${r.department.admissionType} ${r.department.name}`)) continue;
    if (filter.region !== '전체' && r.university.region !== filter.region) continue;
    if (filter.track !== '전체' && r.department.track !== filter.track) continue;
    if (filter.onlyPrecise && r.mode !== 'precise') continue;
    if (filter.excludeCarryover && r.department.isCarryoverOnly) continue;

    const tier = toTier(r.verdict);
    if (!tier) continue;
    buckets.get(r.department.group)![tier].push(r);
  }

  return GROUPS.map((group) => {
    const t = buckets.get(group)!;
    for (const tier of TIERS) {
      t[tier].sort(compareRecommendation);
      if (t[tier].length > limitPerTier) {
        t[tier] = t[tier].slice(0, limitPerTier);
      }
    }
    return { group, tiers: t };
  });
}

const TIER_PERMS: [RecommendTier, RecommendTier, RecommendTier][] = [
  ['안정', '적정', '소신'],
  ['안정', '소신', '적정'],
  ['적정', '안정', '소신'],
  ['적정', '소신', '안정'],
  ['소신', '안정', '적정'],
  ['소신', '적정', '안정'],
];

/**
 * 가·나·다군에서 안정 1 + 적정 1 + 소신 1 균형 조합을 우선 선택하고, 빈 티어는 가용 후보로 채운다.
 */
export function pickBalancedCombo(recs: GroupRecommendation[]): PortfolioSlots {
  const byGroup = new Map(recs.map((r) => [r.group, r.tiers]));

  let bestScore = -1;
  let bestSlots: PortfolioSlots = { 가: null, 나: null, 다: null };

  for (const perm of TIER_PERMS) {
    const candidate: PortfolioSlots = { 가: null, 나: null, 다: null };
    let filled = 0;
    let exactMatch = 0;

    GROUPS.forEach((g, i) => {
      const tiers = byGroup.get(g);
      if (!tiers) return;
      const desired = perm[i];
      if (tiers[desired][0]) {
        candidate[g] = tiers[desired][0].department.id;
        filled++;
        exactMatch++;
      } else {
        const fallback = TIERS.map((t) => tiers[t][0]).find(Boolean);
        if (fallback) {
          candidate[g] = fallback.department.id;
          filled++;
        }
      }
    });

    const totalScore = filled * 10 + exactMatch;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestSlots = candidate;
    }
  }

  return bestSlots;
}
