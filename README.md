# Chat with LLM
## Database & LLM
- openai, gemini
- Supabase
- FastAPI

## 로컬 실행

저장소 루트에서 Python 3.12로 실행합니다.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

`.env`가 이미 있다면 복사 단계를 건너뜁니다. Supabase 연결 값과 OpenAI 모델·키를 설정하고, 개발용 Supabase에서 [초기 스키마](sql/schema.sql)를 적용합니다.

```powershell
.\.venv\Scripts\python.exe -m uvicorn src.app.main:app --host 127.0.0.1 --port 8000
```

[홈](http://127.0.0.1:8000/) · [AI 채팅](http://127.0.0.1:8000/ui/chat) · [게시판](http://127.0.0.1:8000/ui/boards) · [상품](http://127.0.0.1:8000/ui/items)

채팅의 사용자 ID는 로컬 개발용입니다. 외부 공개 전에 인증된 사용자별 이력 격리와 게시판·상품 접근 권한을 적용해야 합니다.

[상태 확인](http://127.0.0.1:8000/health) · [API 문서](http://127.0.0.1:8000/docs) · [프로젝트 점검](PROJECT_REVIEW.md) · [화면 개발 계획](FRONTEND_PLAN.md)
