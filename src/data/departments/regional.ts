import { buildDepartments, type DeptTuple } from './builder.ts';

const NAT_MED_OVERRIDE = {
  requiredMath: ['미적분', '기하'] as ('미적분' | '기하')[],
  requiredInquiryCategory: '과탐' as const,
  minInquiryCategoryCount: 2,
};

const TUPLES: DeptTuple[] = [
  // 영남대
  ['yu', '의과대학', '의예과', '나', '의약학', '일반전형', 'yu-nat', 28, 97.6, { override: NAT_MED_OVERRIDE }],
  ['yu', '약학대학', '약학부', '나', '의약학', '일반전형', 'yu-nat', 25, 95.3, { override: NAT_MED_OVERRIDE }],
  ['yu', '소프트웨어융합', '컴퓨터공학과', '가', '자연', '일반전형', 'yu-nat', 42, 75.2],
  ['yu', '공과대학', '기계공학부', '나', '자연', '일반전형', 'yu-nat', 58, 73.6],
  ['yu', '상경대학', '경영학과', '다', '인문', '일반전형', 'yu-hum', 52, 74.4],
  ['yu', '사회과학대학', '경찰행정학과', '가', '인문', '일반전형', 'yu-hum', 24, 77.5],

  // 동아대
  ['donga', '의과대학', '의예과', '가', '의약학', '일반전형', 'donga-common', 20, 97.5, { override: NAT_MED_OVERRIDE }],
  ['donga', '석당인재학부', '석당인재학부', '가', '통합', '일반전형', 'donga-common', 20, 79.0],
  ['donga', '공과대학', '컴퓨터공학과', '다', '자연', '일반전형', 'donga-common', 34, 72.8],
  ['donga', '경영대학', '경영학과', '나', '인문', '일반전형', 'donga-common', 46, 72.4],

  // 조선대
  ['chosun', '의과대학', '의예과', '가', '의약학', '일반전형', 'chosun-common', 32, 97.5, { override: NAT_MED_OVERRIDE }],
  ['chosun', '치과대학', '치의예과', '가', '의약학', '일반전형', 'chosun-common', 22, 96.0, { override: NAT_MED_OVERRIDE }],
  ['chosun', '약학대학', '약학과', '나', '의약학', '일반전형', 'chosun-common', 18, 95.1, { override: NAT_MED_OVERRIDE }],
  ['chosun', 'IT융합대학', '컴퓨터공학과', '가', '자연', '일반전형', 'chosun-common', 38, 71.2],
  ['chosun', '경상대학', '경영학부', '나', '인문', '일반전형', 'chosun-common', 42, 70.8],

  // 원광대
  ['wku', '의과대학', '의예과', '나', '의약학', '일반전형', 'wku-med', 26, 97.4, { override: NAT_MED_OVERRIDE }],
  ['wku', '치과대학', '치의예과(자연)', '나', '의약학', '일반전형', 'wku-med', 22, 96.0, { override: NAT_MED_OVERRIDE }],
  ['wku', '한의과대학', '한의예과(자연)', '나', '의약학', '일반전형', 'wku-med', 24, 95.8, { override: NAT_MED_OVERRIDE }],
  ['wku', '한의과대학', '한의예과(인문)', '나', '의약학', '일반전형(인문)', 'wku-med', 8, 96.3],
  ['wku', '약학대학', '약학과', '나', '의약학', '일반전형', 'wku-med', 16, 95.2, { override: NAT_MED_OVERRIDE }],

  // 순천향대 (다군 의예과 대표)
  ['sch', '의과대학', '의예과', '다', '의약학', '일반전형', 'sch-med', 32, 98.2, { override: NAT_MED_OVERRIDE }],
  ['sch', '의료과학대학', '간호학과', '다', '의약학', '일반전형', 'sch-med', 28, 82.8],
  ['sch', 'SW융합대학', '컴퓨터소프트웨어공학과', '다', '자연', '일반전형', 'sch-top3', 32, 74.0],
  ['sch', '글로벌경영대학', '경영학과', '나', '인문', '일반전형', 'sch-top3', 30, 73.2],

  // 한림대 (가/다군)
  ['hallym', '의과대학', '의예과', '가', '의약학', '일반전형', 'hallym-med', 36, 98.3],
  ['hallym', '정보과학대학', '소프트웨어학부', '다', '자연', '일반전형', 'hallym-top3', 34, 74.2],
  ['hallym', '경영대학', '경영학과', '다', '인문', '일반전형', 'hallym-top3', 28, 73.6],

  // 인제대
  ['inje', '의과대학', '의예과', '가', '의약학', '일반전형', 'inje-med', 34, 98.1, { override: NAT_MED_OVERRIDE }],
  ['inje', '약학대학', '약학과', '가', '의약학', '일반전형', 'inje-med', 14, 95.4, { override: NAT_MED_OVERRIDE }],
  ['inje', '간호대학', '간호학과', '나', '의약학', '일반전형', 'inje-med', 30, 82.2],
  ['inje', 'AI융합대학', '컴퓨터공학과', '다', '자연', '일반전형', 'inje-med', 26, 71.5],

  // 계명대 (다군 의예과 대표)
  ['kmu', '의과대학', '의예과', '다', '의약학', '일반전형', 'kmu-common', 28, 97.9, { override: NAT_MED_OVERRIDE }],
  ['kmu', '약학대학', '약학과', '다', '의약학', '일반전형', 'kmu-common', 12, 95.4, { override: NAT_MED_OVERRIDE }],
  ['kmu', '공과대학', '컴퓨터공학과', '가', '자연', '일반전형', 'kmu-common', 34, 72.5],
  ['kmu', '경영대학', '경영학과', '나', '인문', '일반전형', 'kmu-common', 40, 71.8],
];

export const REGIONAL_DEPARTMENTS = buildDepartments(TUPLES);
