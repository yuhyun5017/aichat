# AI MARKET

AI 기능이 탑재된 휴대용 전자제품을 카테고리별로 탐색하고 상품 사진, 설명, 가격을 확인할 수 있는 쇼핑몰 카탈로그입니다. FastAPI가 웹 화면과 API를 함께 제공하고, Supabase에 상품·공지·채팅 이력을 저장합니다.

## 로컬 실행

### 1. Python 환경 준비

Windows PowerShell에서 저장소 루트로 이동해 실행합니다. `.venv`가 이미 있다면 첫 줄을 건너뜁니다.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

### 2. 환경 변수와 Supabase 준비

| 환경 변수 | 용도 |
| --- | --- |
| `SUPABASE_URL` | Supabase 프로젝트 URL |
| `SUPABASE_SERVICE_ROLE_KEY` | FastAPI 서버에서 사용하는 Supabase 서버용 키 |
| `OPENAI_API_KEY` | AI 채팅 호출에 사용하는 OpenAI API 키 |
| `OPENAI_MODEL` | AI 채팅 모델 이름 |

값은 프로젝트 루트의 `.env`에 설정합니다. 실제 키는 서버 환경에만 보관합니다. 개발용 Supabase의 SQL Editor에서 [schema.sql](sql/schema.sql)을 실행하면 `aichat`, `board`, `item`을 준비할 수 있습니다. 기존 프로젝트에 상품의 `category`, `description`, `image_url` 컬럼이 없다면 같은 SQL을 적용합니다. 이미 스키마가 적용된 프로젝트에서는 이 단계를 건너뜁니다.

### 3. 서버 실행

```powershell
.\.venv\Scripts\python.exe -m uvicorn src.app.main:app --host 127.0.0.1 --port 8000
```

포트 `8000`이 이미 사용 중이면 `--port 8011`로 실행하고 아래 주소의 포트도 바꿉니다. 환경 변수 값을 변경한 뒤에는 서버를 재시작합니다.

## 화면과 API

| 화면 | 용도 |
| --- | --- |
| [홈](http://127.0.0.1:8000/) | 추천 상품과 카테고리 바로가기 |
| [상품](http://127.0.0.1:8000/ui/items) | 카테고리 필터, 상품 상세, 가격 및 설명 |
| [공지](http://127.0.0.1:8000/ui/boards) | 공지 목록과 상세 |
| [AI 채팅](http://127.0.0.1:8000/ui/chat) | 로컬 개발용 채팅 화면 |
| [Swagger](http://127.0.0.1:8000/docs) | API 요청과 응답 확인 |
| [상태 확인](http://127.0.0.1:8000/health) | FastAPI 서버 실행 여부 확인 |

상품 목록은 `GET /item/getall`에서 조회하며, `category` 쿼리로 카테고리를 지정할 수 있습니다. 상세는 `GET /item/get/{item_id}`입니다. 공지 조회는 `/board`, 채팅 요청은 `POST /aichat/`를 사용합니다.

로컬에서 쓰기 화면을 확인하려면 [상품 관리 화면](http://127.0.0.1:8000/ui/items?manage=1) 또는 [공지 관리 화면](http://127.0.0.1:8000/ui/boards?manage=1)을 엽니다. 이 옵션은 화면 전환용입니다. 외부 공개 전에 상품·공지 쓰기 권한과 인증된 사용자별 채팅 이력 격리를 적용해야 합니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `src/app/` | FastAPI 진입점과 상품·공지·채팅 라우트 |
| `src/model/` | 요청 모델과 입력 검증 |
| `src/db/`, `src/api/` | Supabase 데이터 접근과 외부 모델 연결 |
| `src/web/` | HTML, CSS, JavaScript 화면 |
| [sql/schema.sql](sql/schema.sql) | Supabase 통합 스키마 |

현재 범위는 상품 탐색과 공지 조회입니다. 옵션별 재고, 장바구니, 주문·결제는 후속 범위입니다.

[백엔드 개발 계획](backend_plan.md) · [프런트엔드 개발 계획](FRONTEND_PLAN.md)
