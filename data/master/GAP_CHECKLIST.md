# 2027 정시 표준 데이터셋(3-테이블) 결손 점검 체크리스트

현재 [rules.csv](file:///c:/Users/jared/Desktop/college_go/data/master/rules.csv), [departments.csv](file:///c:/Users/jared/Desktop/college_go/data/master/departments.csv), [conversion_tables.csv](file:///c:/Users/jared/Desktop/college_go/data/master/conversion_tables.csv) 기준 실시간 검증·집계 결과입니다.

## 1. 전체 현황 요약
- **공식 테이블 (`rules.csv`)**: **518개** 고유 환산 규칙 (고정비율 136 · 가변형 65 · 미확인 1 · 합계불일치 0)
- **학과·입결 테이블 (`departments.csv`)**: **5502행** (학과단위 5501행 · 계열요약 1행 · 숫자 모집인원 확보 5502행)
- **확보된 입결**: 환산점수 70%컷 **3243건** · 평균백분위 70%컷 **3681건** · 경쟁률 **4116건** · 충원인원 **3762건**
- **변환표준점수 테이블 (`conversion_tables.csv`)**: 기본 참고표 3개 + 대학별 관리 대상 **41개교** (미공지/미확인 37개교 · 공지완료 4개교)

---

## P0. 공식 요강 PDF 원문 대조 필요 (2차 출처 포함 대학)
총 **1개교**의 일부 또는 전체 규칙에 2차 출처 표기가 있습니다.

| 구분 | 그룹 | 원천 대학명 | 해당 규칙 수 |
| :--- | :--- | :--- | ---: |
| 비수도권 | `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` | 제주국제대학교 | 1 |

## P1. 환산식 빈칸 보강 대상 (`rules.csv`)
- **반영비율 미확인/합계불일치/한국사비율추정 (1개 규칙)**:
  - `R0883` (비수도권 · 제주국제대학교): 비율 미확인

- **영어환산표 미확인 (1개교)**: 제주국제대학교(비수도권)
- **환산만점(`scale`) 미확인 (4개교)**: 서강대학교(수도권), 한국과학기술원(비수도권), 울산과학기술원(비수도권), 한국에너지공과대학교(비수도권)
- **한국사환산 미확인 (1개교, 수도권 우선)**: 없음 (외 비수도권 1개교)

## P2. 계열 요약행 → 학과별 전수표 분리 필요 대학 (`departments.csv`)

- **`group-L-regional-private-chungcheong-jeolla-gangwon-jeju` (1개교)**: 제주국제대학교

## P3. 그룹별 학과 정원·전년도 70%컷 보강 현황 (`departments.csv`)

| 그룹 | 전체 행 | 학과단위 | 계열요약 | 숫자정원 | 입결숫자확보 | 입결확보율 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `group-A-seoul-top` | 554 | 554 | 0 | 554 | 543 | 98.0% |
| `group-B-seoul-others` | 377 | 377 | 0 | 377 | 310 | 82.2% |
| `group-C-capital` | 415 | 415 | 0 | 415 | 328 | 79.0% |
| `group-D-chungcheong` | 602 | 602 | 0 | 602 | 439 | 72.9% |
| `group-E-jeolla-gangwon-jeju` | 656 | 656 | 0 | 656 | 465 | 70.9% |
| `group-F-gyeongsang` | 831 | 831 | 0 | 831 | 605 | 72.8% |
| `group-G-seoul-remaining` | 177 | 177 | 0 | 177 | 144 | 81.4% |
| `group-H-seoul-gyeonggi` | 104 | 104 | 0 | 104 | 69 | 66.3% |
| `group-I-capital-remaining` | 200 | 200 | 0 | 200 | 170 | 85.0% |
| `group-J-regional-national` | 166 | 166 | 0 | 166 | 98 | 59.0% |
| `group-K-capital-remaining-campuses` | 97 | 97 | 0 | 97 | 79 | 81.4% |
| `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` | 750 | 749 | 1 | 750 | 397 | 52.9% |
| `group-M-regional-private-gyeongsang` | 434 | 434 | 0 | 434 | 297 | 68.4% |
| `group-O-remaining-4year` | 139 | 139 | 0 | 139 | 101 | 72.7% |

## P4. 탐구 변환표준점수 현황 (`conversion_tables.csv`)

- `group-A-seoul-top` **경희대학교** [미공지] (관련 규칙 5개)
- `group-A-seoul-top` **고려대학교** [미공지] (관련 규칙 4개)
- `group-A-seoul-top` **서강대학교** [미공지] (관련 규칙 2개)
- `group-A-seoul-top` **서울시립대학교** [미공지] (관련 규칙 3개)
- `group-A-seoul-top` **성균관대학교** [미공지] (관련 규칙 5개)
- `group-A-seoul-top` **연세대학교** [미공지] (관련 규칙 5개)
- `group-A-seoul-top` **이화여자대학교** [미공지] (관련 규칙 4개)
- `group-A-seoul-top` **중앙대학교** [미공지] (관련 규칙 4개)
- `group-A-seoul-top` **한양대학교** [미공지] (관련 규칙 4개)
- `group-B-seoul-others` **건국대학교** [미공지] (관련 규칙 3개)
- `group-B-seoul-others` **광운대학교** [미공지] (관련 규칙 3개)
- `group-B-seoul-others` **동국대학교** [미공지] (관련 규칙 5개)
- `group-B-seoul-others` **세종대학교** [공지완료] (관련 규칙 4개)
- `group-B-seoul-others` **숙명여자대학교** [공지완료] (관련 규칙 4개)
- `group-B-seoul-others` **숭실대학교** [공지완료] (관련 규칙 5개)
- `group-B-seoul-others` **한국외국어대학교** [미공지] (관련 규칙 3개)
- `group-C-capital` **아주대학교** [미공지] (관련 규칙 8개)
- `group-C-capital` **인하대학교** [미공지] (관련 규칙 12개)
- `group-C-capital` **한양대학교 ERICA** [미공지] (관련 규칙 6개)
- `group-D-chungcheong` **건국대학교 글로컬** [불필요] (관련 규칙 0개)
- `group-D-chungcheong` **한국과학기술원** [미공지] (관련 규칙 1개)
- `group-E-jeolla-gangwon-jeju` **강원대학교** [불필요] (관련 규칙 0개)
- `group-E-jeolla-gangwon-jeju` **광주과학기술원** [미공지] (관련 규칙 1개)
- `group-E-jeolla-gangwon-jeju` **전북대학교** [미공지] (관련 규칙 6개)
- `group-F-gyeongsang` **경북대학교** [미공지] (관련 규칙 5개)
- `group-F-gyeongsang` **부산대학교** [미공지] (관련 규칙 4개)
- `group-I-capital-remaining` **가톨릭대학교** [미공지] (관련 규칙 3개)
- `group-K-capital-remaining-campuses` **차의과학대학교** [미공지] (관련 규칙 1개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **목포가톨릭대학교** [불필요] (관련 규칙 0개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **상명대학교** [불필요] (관련 규칙 0개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **세한대학교** [불필요] (관련 규칙 0개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **을지대학교** [불필요] (관련 규칙 0개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **제주국제대학교** [미확인] (관련 규칙 0개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **초당대학교** [불필요] (관련 규칙 0개)
- `group-L-regional-private-chungcheong-jeolla-gangwon-jeju` **한림대학교** [불필요] (관련 규칙 0개)
- `group-M-regional-private-gyeongsang` **동의대학교** [공지완료] (관련 규칙 1개)
- `group-O-remaining-4year` **우석대학교** [불필요] (관련 규칙 0개)
- `group-O-remaining-4year` **화성의과학대학교** [미공지] (관련 규칙 1개)
- `group-D-chungcheong` **고려대학교 (세종캠퍼스)** [미공지] (관련 규칙 6개)
- `group-F-gyeongsang` **울산과학기술원** [미공지] (관련 규칙 1개)
- `group-F-gyeongsang` **대구경북과학기술원** [미공지] (관련 규칙 1개)
