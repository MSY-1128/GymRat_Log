# 작업 기록

여러 PC에서 Claude Code로 작업할 때, 다른 PC에서도 무엇을 요청했고 어디까지 했는지 알 수 있도록 남기는 기록이에요. Claude Code의 대화 내용과 메모리는 PC마다 따로 저장돼서 다른 PC에서는 볼 수 없어요.

수정할 일은 [FIXES.md](FIXES.md)에 따로 정리해요. 이 파일에는 요청, 결과, 결정을 적어요.

## 2026-12-09 · 데스크톱

### 요청과 결과

| 요청 | 결과 |
|---|---|
| 노트북 커밋 pull | `a17f8df`·`67c15d0`·`d9c7bd5`를 받음(fast-forward, 충돌 없음) |
| 재빌드·테스트·사이트 실행 | 백엔드 테스트 119개 통과 후 API(18080) 재시작. 사이트 http://127.0.0.1:5173, Tailscale https://desktop-domhtqd.taildf6196.ts.net |
| WORKLOG "남은 일" 1번(데스크톱) | `git pull`, DB 실행 중. DB 포트 공유 `tailscale serve --bg --tcp 5433 tcp://127.0.0.1:5433` 실행(tailnet 전용, `desktop-domhtqd.taildf6196.ts.net:5433`). 데스크톱에서 tailnet 주소로 5433 접속 확인 |
| FIXES.md 9건 | 모두 고침(자세한 내용은 CHANGELOG "FIXES.md 수정 9건"). 1번은 방법 ①(기본값 표 + 음식별 1개 무게 + 기록에 단위·수량 저장)로 진행 |
| 검증 | 백엔드 테스트 124개, 프런트 typecheck·테스트 72개·빌드 통과. 브라우저(390×844 모바일)에서 9건 확인: 고르기 전 결과 2개 → 6개, 김밥 6알 = 138g·207kcal, 뒤로 가기로 창만 닫힘, "정보 부족" 배지 |

### 결정

- **1번 개수 단위:** 방법 ①. 1개 무게는 `food`에 열을 두지 않고 사용자별 표(`food_piece`)에 둔다. 식약처·샘플 음식은 여러 사용자가 함께 쓰는데, 한 사람이 고친 무게가 다른 사람 기록에 쓰이지 않게 하려고.
- **7번 삭제 확인:** 되돌리기가 있는 식단 기록만 확인 창을 뺐다. 되돌리기가 없는 삭제(식약처 음식·운동·체성분)는 확인 창을 유지한다.

### 남은 일

1. **데스크톱 DB 마이그레이션 V14 적용됨**(V13 논문 스크랩 `7b4dfba`, V14 헬스 세트 시간 `e861d32`, 둘 다 push 완료). 노트북이 이 DB에 붙기 전에 반드시 pull해야 한다(옛 코드는 Flyway 검증에서 V13·V14를 몰라 시작하지 못한다).
2. **DB 포트 공유:** 완료(2026-12-09). `tailscale serve status`에 `tcp://desktop-domhtqd.taildf6196.ts.net:5433 (tailnet only)`가 보인다. 끄려면 `tailscale serve --tcp=5433 off`.
3. **8번 기기 확인:** 실제 안드로이드 휴대폰에서 음식 추가 창을 열고 뒤로 버튼을 눌러 창만 닫히는지 본다.
4. **노트북 연결(노트북에서):** `git pull`(V14 포함 코드 필수) → 데스크톱 `.env`를 복사하되 `SPRING_DATASOURCE_URL`만 `jdbc:postgresql://desktop-domhtqd.taildf6196.ts.net:5433/fitlog`로 바꾼다(데스크톱 값 `127.0.0.1:5433`은 노트북 자기 자신을 가리킴) → `docker compose down` → 백엔드 재실행. `.env`는 비밀번호·API 키가 있으니 git·채팅이 아닌 USB·직접 입력 등으로 옮긴다. 데스크톱 쪽 설정(`tailscale serve` 5433)은 끝나 있어 데스크톱 `.env`는 바꿀 것이 없다. 논문 탭은 키 없이 동작한다(`NCBI_API_KEY`는 선택).

### 데스크톱 환경 메모

- JDK·Node가 PC에 없어서 빌드·테스트는 Docker로 한다(`eclipse-temurin:21-jdk`, `node:22-alpine`). 실행 중인 컨테이너: `fitlog-api`(127.0.0.1:18080), `fitlog-web`(127.0.0.1:5173), `fitlog-db-1`(127.0.0.1:5433). 8080·5432는 다른 프로그램이 쓰고 있다.
- `fitlog-web`은 Windows 폴더를 그대로 쓰지만 파일 변경 알림이 컨테이너로 전달되지 않는다. 프런트를 고친 뒤 화면에 안 보이면 `docker restart fitlog-web`.
- 확인용 임시 계정은 `zz-` 이름으로 만들고 끝나면 지웠다.

## 2026-12-09 · 노트북

### 요청과 결과

| 요청 | 결과 |
|---|---|
| VS Code, 프로젝트, Claude Code가 잘 연결됐는지 확인 | 정상. 확인하다가 Java 오류 1건 발견 |
| 발견한 오류 수정 | `MfdsCandidateCache`의 익명 `LinkedHashMap` 안에서 `Entry`가 `Map.Entry`로 해석되던 문제를 `MfdsCandidateCache.Entry`로 명시해 수정 (`a17f8df`) |
| 노트북과 데스크톱을 동시에 켜 둬도 되는지 | 프로그램끼리 충돌은 없음. 다만 DB가 PC마다 따로라는 점을 확인 |
| 커밋 전에 브랜치 확인 | 데스크톱에서 push한 커밋 4개를 pull한 뒤 커밋·push |
| 백엔드 빌드와 테스트 | `mvnw clean verify` 성공, 테스트 119개 통과 |
| 사이트 실행 | DB(5433), 백엔드(8080), 프런트(5173)를 띄움 |
| 로그인이 안 되는 이유 | 막힌 것이 아니라 노트북 DB에 계정이 0개였음. 데스크톱 계정은 데스크톱 DB에만 있음 |
| 두 PC에서 DB를 하나로 쓰기 | 데스크톱 DB를 기준으로 Tailscale을 통해 공유하기로 결정(아래 "결정"). README에 방법 추가 (`67c15d0`) |
| 노트북에 Tailscale 설치 | 설치하고 로그인함. 데스크톱이 tailnet에 온라인으로 보임 |
| 식단 탭에서 김밥·유부초밥을 개수(EA)로 입력 | 지금은 g·인분만 가능. 방법을 정리하고 나중에 하기로 함 → FIXES.md 1번 |
| 개발 중인 사이트(FitLog) 분석 | 식단 흐름(검색 → 선택 → 저장)을 화면·HTTP·코드로 분석한 보고서를 claude.ai 아티팩트 "FitLog 식단 흐름 분석"으로 만듦. 발견한 문제 8건 → FIXES.md 2~9번 |
| 수정할 일을 md 파일 하나로 | FIXES.md 작성(코드는 수정하지 않음) |

### 결정

- **DB 공유:** 데스크톱 DB 하나를 기준으로 쓴다. 데스크톱이 `tailscale serve`로 DB 포트를 내 tailnet 기기에만 전달하고, 노트북 백엔드는 `.env`의 `SPRING_DATASOURCE_URL`을 데스크톱 주소로 바꿔 접속한다. 자세한 방법은 README "여러 PC에서 하나의 DB 쓰기".
- **마이그레이션 규칙:** DB를 공유하므로 Flyway 마이그레이션을 추가하면 바로 커밋·push하고, 다른 PC에서 바로 pull한다.
- **개수 단위 기능:** 바로 만들지 않고 나중에 방법(FIXES.md 1번의 ① 또는 ②)을 정한 뒤 진행한다.

### 남은 일

1. **데스크톱에서** (2026-12-09 데스크톱에서 완료: pull·DB 실행·tailscale serve)
   ```powershell
   git status        # 커밋하지 않은 수정이 있는지 먼저 확인
   git pull
   docker compose up -d --wait
   tailscale serve --bg --tcp 5433 tcp://127.0.0.1:5433
   ```
2. **노트북에서** (데스크톱 설정 후): `.env`의 `SPRING_DATASOURCE_URL`을 `jdbc:postgresql://<데스크톱 이름>.<tailnet>.ts.net:5433/fitlog`로 바꾸고 백엔드를 다시 실행한다. 데스크톱 이름은 `tailscale status`로 확인한다. 비밀번호는 데스크톱 `.env`의 `POSTGRES_PASSWORD`와 같아야 한다.
3. **FIXES.md의 수정 9건:** 2026-12-09 데스크톱에서 완료(8번 기기 확인만 남음).

### 노트북 환경 메모

- **Java:** PATH에는 Java 8만 있다(프로젝트는 21 필요). 이번에는 VS Code Java 확장에 들어 있는 JDK 25로 빌드했다. JDK 21 설치를 권장한다.
- **Node:** v14라 너무 낮다(22.12+ 필요). 프런트는 Docker의 `node:22-alpine` 컨테이너(`fitlog-frontend`)로 띄웠다.
- **Docker CLI:** PATH에 없다. `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin`에 있다.
- **Tailscale:** 2026-12-09 설치(1.106.4). VS Code를 다시 시작해야 터미널에서 `tailscale` 명령이 잡힌다.
- **분석용 임시 계정:** `claude_probe`를 노트북 DB에 만들었다가 분석 후 삭제했다.
