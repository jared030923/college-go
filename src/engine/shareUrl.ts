import type { PortfolioSlots, StudentScore } from './types.ts';

export const SHARE_DATASET_VERSION = 'v11';
export const SHARE_HASH_PREFIX = '#s=';

export interface SharePayloadV1 {
  v: 1;
  dv: string;
  slots: PortfolioSlots;
  score?: StudentScore;
  compareIds?: string[];
}

export type DecodeShareResult =
  | { ok: true; payload: SharePayloadV1 }
  | { ok: false; reason: string }
  | null;

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(b64url: string): string {
  const pad = b64url.length % 4 === 0 ? '' : '='.repeat(4 - (b64url.length % 4));
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidSlotValue(v: unknown): v is string | null {
  return v === null || (typeof v === 'string' && v.length > 0 && v.length <= 64);
}

function isFiniteNum(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

function isValidScore(raw: unknown): raw is StudentScore {
  if (!isPlainObject(raw)) return false;
  const { korean, math, english, history, inquiry1, inquiry2 } = raw;
  if (!isPlainObject(korean) || !isPlainObject(math)) return false;
  if (!isPlainObject(english) || !isPlainObject(history)) return false;
  if (!isPlainObject(inquiry1) || !isPlainObject(inquiry2)) return false;

  const korOk =
    (korean.subject === '화법과 작문' || korean.subject === '언어와 매체') &&
    isFiniteNum(korean.stdScore, 0, 200) &&
    isFiniteNum(korean.percentile, 0, 100) &&
    isFiniteNum(korean.grade, 1, 9);

  const mathOk =
    (math.subject === '확률과 통계' || math.subject === '미적분' || math.subject === '기하') &&
    isFiniteNum(math.stdScore, 0, 200) &&
    isFiniteNum(math.percentile, 0, 100) &&
    isFiniteNum(math.grade, 1, 9);

  const engHistOk =
    isFiniteNum(english.grade, 1, 9) && isFiniteNum(history.grade, 1, 9);

  const checkInq = (inq: Record<string, unknown>) =>
    (inq.category === '사탐' || inq.category === '과탐') &&
    typeof inq.subject === 'string' &&
    inq.subject.length > 0 &&
    isFiniteNum(inq.stdScore, 0, 100) &&
    isFiniteNum(inq.percentile, 0, 100) &&
    isFiniteNum(inq.grade, 1, 9);

  return korOk && mathOk && engHistOk && checkInq(inquiry1) && checkInq(inquiry2);
}

export function encodeSharePayload(payload: SharePayloadV1): string {
  return encodeBase64Url(JSON.stringify(payload));
}

export function buildShareUrl(payload: SharePayloadV1): string {
  const encoded = encodeSharePayload(payload);
  return `${window.location.origin}${window.location.pathname}${SHARE_HASH_PREFIX}${encoded}`;
}

export function decodeShareHash(hash: string): DecodeShareResult {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const rawToken = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!rawToken) return { ok: false, reason: '공유 링크 데이터가 비어 있습니다.' };

  try {
    const parsed: unknown = JSON.parse(decodeBase64Url(rawToken));
    if (!isPlainObject(parsed) || parsed.v !== 1 || typeof parsed.dv !== 'string') {
      return { ok: false, reason: '지원하지 않는 공유 링크 형식입니다.' };
    }
    if (!isPlainObject(parsed.slots)) {
      return { ok: false, reason: '공유 링크의 포트폴리오 정보가 손상되었습니다.' };
    }
    const { 가, 나, 다 } = parsed.slots;
    if (!isValidSlotValue(가) || !isValidSlotValue(나) || !isValidSlotValue(다)) {
      return { ok: false, reason: '공유 링크의 군별 모집단위 정보가 유효하지 않습니다.' };
    }

    let score: StudentScore | undefined;
    if (parsed.score !== undefined) {
      if (!isValidScore(parsed.score)) {
        return { ok: false, reason: '공유 링크의 성적 데이터가 유효하지 않습니다.' };
      }
      score = parsed.score;
    }

    let compareIds: string[] | undefined;
    if (parsed.compareIds !== undefined) {
      if (
        !Array.isArray(parsed.compareIds) ||
        parsed.compareIds.some((id) => typeof id !== 'string' || id.length === 0)
      ) {
        return { ok: false, reason: '공유 링크의 비교 목록이 유효하지 않습니다.' };
      }
      compareIds = parsed.compareIds.slice(0, 4);
    }

    return {
      ok: true,
      payload: {
        v: 1,
        dv: parsed.dv,
        slots: { 가, 나, 다 },
        ...(score ? { score } : {}),
        ...(compareIds && compareIds.length > 0 ? { compareIds } : {}),
      },
    };
  } catch {
    return { ok: false, reason: '공유 링크를 해석할 수 없습니다.' };
  }
}
