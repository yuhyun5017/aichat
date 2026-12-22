import logging
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from httpx import RequestError
from postgrest.exceptions import APIError
from pydantic import BaseModel

from src.api.db_api import DatabaseConfigurationError
import src.app.aichat_app as aichat
import src.app.board_app as board
import src.app.item_app as item

app = FastAPI(title="Total API Server")
web_dir = Path(__file__).resolve().parents[1] / "web"
logger = logging.getLogger(__name__)


class ErrorResponse(BaseModel):
    detail: str


@app.exception_handler(DatabaseConfigurationError)
@app.exception_handler(RequestError)
@app.exception_handler(APIError)
async def database_error(request: Request, error: Exception):
    code = error.code if isinstance(error, APIError) else None
    logger.warning("Supabase request failed (%s, code=%s)", type(error).__name__, code)
    if isinstance(error, DatabaseConfigurationError):
        detail = "서버의 Supabase 연결 설정을 확인해 주세요."
    elif code in {"PGRST205", "42P01"}:
        detail = "필요한 Supabase 테이블이 없습니다. DB 초기화 상태를 확인해 주세요."
    elif code == "42501":
        detail = "서버에 Supabase 테이블 접근 권한이 없습니다."
    else:
        detail = "Supabase 요청에 실패했습니다. 연결과 서버 로그를 확인해 주세요."
    return JSONResponse(status_code=503, content={"detail": detail})


database_unavailable = {503: {"model": ErrorResponse, "description": "Supabase 요청 실패"}}

app.mount("/assets", StaticFiles(directory=web_dir), name="web-assets")


@app.get("/", include_in_schema=False)
@app.get("/ui/chat", include_in_schema=False)
@app.get("/ui/boards", include_in_schema=False)
@app.get("/ui/items", include_in_schema=False)
def web_page():
    return FileResponse(web_dir / "index.html")

app.include_router(
    aichat.app.router,
    prefix="/aichat",
    tags=["Ai Chat"],
    responses={
        **database_unavailable,
        502: {"model": ErrorResponse, "description": "AI 모델 요청 실패"},
    },
)
app.include_router(
    board.app.router,
    prefix="/board",
    tags=["Board API"],
    responses=database_unavailable,
)
app.include_router(
    item.app.router,
    prefix="/item",
    tags=["Item API"],
    responses=database_unavailable,
)

@app.get("/health")
def health():
    return {"status": "OK"}
