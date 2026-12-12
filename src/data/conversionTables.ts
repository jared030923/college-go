import type { ConversionTable } from '../engine/types.ts';

function buildLinearTable(anchors: [number, number][]): Record<number, number> {
  const result: Record<number, number> = {};
  for (let i = 0; i < anchors.length - 1; i++) {
    const [p1, v1] = anchors[i];
    const [p2, v2] = anchors[i + 1];
    for (let p = p1; p <= p2; p++) {
      const ratio = p2 === p1 ? 0 : (p - p1) / (p2 - p1);
      result[p] = Math.round((v1 + (v2 - v1) * ratio) * 100) / 100;
    }
  }
  return result;
}

export const DEFAULT_CONVERSION_TABLES: ConversionTable[] = [
  {
    id: 'conv-sky-hum',
    label: '연고대 인문 통합 변표 (참고)',
    points: buildLinearTable([
      [0, 35.0],
      [30, 48.0],
      [50, 54.5],
      [70, 59.5],
      [80, 62.2],
      [85, 63.7],
      [90, 65.3],
      [93, 66.3],
      [95, 67.1],
      [97, 68.0],
      [99, 69.2],
      [100, 70.0],
    ]),
  },
  {
    id: 'conv-sky-nat',
    label: '연고대 자연 통합 변표 (참고)',
    points: buildLinearTable([
      [0, 36.0],
      [30, 48.5],
      [50, 55.0],
      [70, 60.0],
      [80, 62.8],
      [85, 64.2],
      [90, 65.8],
      [93, 66.8],
      [95, 67.6],
      [97, 68.5],
      [99, 69.6],
      [100, 70.5],
    ]),
  },
  {
    id: 'conv-major-integrated',
    label: '주요 사립대 공통 변표 (참고)',
    points: buildLinearTable([
      [0, 35.0],
      [30, 47.5],
      [50, 54.0],
      [70, 59.2],
      [80, 62.0],
      [85, 63.5],
      [90, 65.1],
      [93, 66.1],
      [95, 66.9],
      [97, 67.8],
      [99, 69.0],
      [100, 69.8],
    ]),
  },
];
