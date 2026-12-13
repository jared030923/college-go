import {
  CSAT_2027_CURVES,
  GRADE_CUMULATIVE_PERCENTILES,
  type SubjectCurveSpec,
} from '../data/scoreDistribution.ts';

export interface StdLookupResult {
  stdScore: number;
  percentile: number;
  grade: number;
  minStd: number;
  maxStd: number;
  clamped: boolean;
}

function getCurve(subjectKey: string): SubjectCurveSpec {
  return CSAT_2027_CURVES[subjectKey] ?? CSAT_2027_CURVES['사회·문화'];
}

export function getSubjectStdBounds(subjectKey: string): {
  minStd: number;
  maxStd: number;
  grade1Cut: number;
} {
  const c = getCurve(subjectKey);
  return {
    minStd: c.minStd,
    maxStd: c.maxStd,
    grade1Cut: c.gradeCuts[0],
  };
}

function buildAnchorPoints(curve: SubjectCurveSpec): [number, number][] {
  const pcts = curve.gradePercentiles ?? GRADE_CUMULATIVE_PERCENTILES;
  const maxPct = curve.maxPercentile ?? 100;
  const pts: [number, number][] = [[curve.minStd, 0]];
  for (let i = curve.gradeCuts.length - 1; i >= 0; i--) {
    const s = curve.gradeCuts[i];
    const p = pcts[i];
    if (pts[pts.length - 1][0] === s) {
      pts[pts.length - 1] = [s, Math.max(pts[pts.length - 1][1], p)];
    } else {
      pts.push([s, p]);
    }
  }
  if (pts[pts.length - 1][0] === curve.maxStd) {
    pts[pts.length - 1] = [curve.maxStd, maxPct];
  } else {
    pts.push([curve.maxStd, maxPct]);
  }
  return pts;
}

export function lookupScoreFromStd(
  subjectKey: string,
  rawStdScore: number
): StdLookupResult {
  const curve = getCurve(subjectKey);
  const rounded = Math.round(rawStdScore);
  const clampedVal = Math.min(curve.maxStd, Math.max(curve.minStd, rounded));
  const clamped = clampedVal !== rounded;

  let grade = 9;
  for (let i = 0; i < curve.gradeCuts.length; i++) {
    if (clampedVal >= curve.gradeCuts[i]) {
      grade = i + 1;
      break;
    }
  }

  const maxPct = curve.maxPercentile ?? 100;
  let percentile = 0;

  if (curve.exactPercentiles && curve.exactPercentiles.values.length > 0) {
    const { startStd, values } = curve.exactPercentiles;
    if (clampedVal <= startStd) {
      percentile = values[0];
    } else if (clampedVal >= startStd + values.length - 1) {
      percentile = values[values.length - 1];
    } else {
      percentile = values[clampedVal - startStd];
    }
  } else {
    const anchors = buildAnchorPoints(curve);
    if (clampedVal >= curve.maxStd) {
      percentile = maxPct;
    } else if (clampedVal <= curve.minStd) {
      percentile = 0;
    } else {
      for (let i = 0; i < anchors.length - 1; i++) {
        const [s1, p1] = anchors[i];
        const [s2, p2] = anchors[i + 1];
        if (clampedVal >= s1 && clampedVal <= s2) {
          const ratio = s2 === s1 ? 1 : (clampedVal - s1) / (s2 - s1);
          percentile = Math.round(p1 + (p2 - p1) * ratio);
          break;
        }
      }
    }
  }

  return {
    stdScore: clampedVal,
    percentile: Math.min(100, Math.max(0, percentile)),
    grade,
    minStd: curve.minStd,
    maxStd: curve.maxStd,
    clamped,
  };
}

export function lookupStdFromPercentile(
  subjectKey: string,
  rawPercentile: number
): { stdScore: number; grade: number } {
  const curve = getCurve(subjectKey);
  const p = Math.min(100, Math.max(0, rawPercentile));
  let stdScore = curve.minStd;
  const maxPct = curve.maxPercentile ?? 100;
  if (curve.exactPercentiles && curve.exactPercentiles.values.length > 0) {
    const { startStd, values } = curve.exactPercentiles;
    if (p >= values[values.length - 1]) {
      stdScore = startStd + values.length - 1;
    } else if (p <= values[0]) {
      stdScore = startStd;
    } else {
      let bestStd = startStd;
      let bestDiff = Infinity;
      for (let i = 0; i < values.length; i++) {
        const diff = Math.abs(values[i] - p);
        if (diff <= bestDiff) {
          bestDiff = diff;
          bestStd = startStd + i;
        }
      }
      stdScore = bestStd;
    }
  } else {
    const anchors = buildAnchorPoints(curve);
    if (p >= maxPct) {
      stdScore = curve.maxStd;
    } else if (p <= 0) {
      stdScore = curve.minStd;
    } else {
      for (let i = 0; i < anchors.length - 1; i++) {
        const [s1, p1] = anchors[i];
        const [s2, p2] = anchors[i + 1];
        if (p >= p1 && p <= p2) {
          const ratio = p2 === p1 ? 1 : (p - p1) / (p2 - p1);
          stdScore = Math.round(s1 + (s2 - s1) * ratio);
          break;
        }
      }
    }
  }

  let grade = 9;
  for (let i = 0; i < curve.gradeCuts.length; i++) {
    if (stdScore >= curve.gradeCuts[i]) {
      grade = i + 1;
      break;
    }
  }

  return { stdScore, grade };
}
