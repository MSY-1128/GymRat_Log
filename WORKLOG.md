# 작업 기록

여러 PC에서 Claude Code로 작업할 때, 다른 PC에서도 무엇을 요청했고 어디까지 했는지 알 수 있도록 남기는 기록이에요. Claude Code의 대화 내용과 메모리는 PC마다 따로 저장돼서 다른 PC에서는 볼 수 없어요.

수정할 일은 [FIXES.md](FIXES.md)에 따로 정리해요. 이 파일에는 요청, 결과, 결정을 적어요.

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

1. **데스크톱에서** (아직 안 함)
   ```powershell
   git status        # 커밋하지 않은 수정이 있는지 먼저 확인
   git pull
   docker compose up -d --wait
   tailscale serve --bg --tcp 5433 tcp://127.0.0.1:5433
   ```
2. **노트북에서** (데스크톱 설정 후): `.env`의 `SPRING_DATASOURCE_URL`을 `jdbc:postgresql://<데스크톱 이름>.<tailnet>.ts.net:5433/fitlog`로 바꾸고 백엔드를 다시 실행한다. 데스크톱 이름은 `tailscale status`로 확인한다. 비밀번호는 데스크톱 `.env`의 `POSTGRES_PASSWORD`와 같아야 한다.
3. **FIXES.md의 수정 9건:** 문서 끝의 작업 순서대로 진행한다.

### 노트북 환경 메모

- **Java:** PATH에는 Java 8만 있다(프로젝트는 21 필요). 이번에는 VS Code Java 확장에 들어 있는 JDK 25로 빌드했다. JDK 21 설치를 권장한다.
- **Node:** v14라 너무 낮다(22.12+ 필요). 프런트는 Docker의 `node:22-alpine` 컨테이너(`fitlog-frontend`)로 띄웠다.
- **Docker CLI:** PATH에 없다. `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin`에 있다.
- **Tailscale:** 2026-12-09 설치(1.106.4). VS Code를 다시 시작해야 터미널에서 `tailscale` 명령이 잡힌다.
- **분석용 임시 계정:** `claude_probe`를 노트북 DB에 만들었다가 분석 후 삭제했다.
