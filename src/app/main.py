import logging
from pathlib import Path

from fastapi import FastAPI, Request, Response, HTTPException
from supabase_auth.errors import AuthApiError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from httpx import RequestError
from postgrest.exceptions import APIError
from pydantic import BaseModel

from src.api.db_api import DatabaseConfigurationError, get_client
import src.app.aichat_app as aichat
import src.app.board_app as board
import src.app.item_app as item

app = FastAPI(title="Total API Server")
web_dir = Path(__file__).resolve().parents[1] / "web"
logger = logging.getLogger(__name__)


class ErrorResponse(BaseModel):
    detail: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ResetRequest(BaseModel):
    email: str


@app.post("/auth/signup", tags=["회원"])
def signup(body: LoginRequest):
    if "@" not in body.email or len(body.password) < 8:
        raise HTTPException(status_code=422, detail="이메일과 8자 이상의 비밀번호를 입력해 주세요.")
    try:
        get_client().auth.sign_up({"email": body.email.strip(), "password": body.password})
    except AuthApiError:
        raise HTTPException(status_code=400, detail="가입 요청을 처리하지 못했습니다. 입력값을 확인하거나 잠시 후 다시 시도해 주세요.") from None
    return {"detail": "가입 요청을 처리했습니다. 이메일 인증이 필요한 경우 받은편지함을 확인해 주세요."}


@app.post("/auth/reset-password", tags=["회원"])
def reset_password(body: ResetRequest):
    if "@" not in body.email:
        raise HTTPException(status_code=422, detail="가입한 이메일을 입력해 주세요.")
    try:
        get_client().auth.reset_password_for_email(body.email.strip())
    except AuthApiError:
        raise HTTPException(status_code=400, detail="메일 발송 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.") from None
    return {"detail": "등록된 이메일이라면 비밀번호 재설정 안내가 발송됩니다."}


class CartRequest(BaseModel):
    items: dict[str, int]


@app.post("/cart/quote", tags=["장바구니"])
def cart_quote(body: CartRequest, request: Request, response: Response):
    if not body.items or len(body.items) > 100 or any(
        quantity < 1 or quantity > 99 for quantity in body.items.values()
    ):
        raise HTTPException(status_code=422, detail="상품 수량을 확인해 주세요.")
    email = member(request, response)["email"]
    rows = get_client().table("item").select("*").in_("id", list(body.items)).execute().data
    if len(rows) != len(body.items):
        raise HTTPException(status_code=409, detail="판매 정보를 확인할 수 없는 상품이 있습니다.")
    lines = []
    for row in rows:
        regular = row["price"]
        member_price = row.get("member_price")
        price = min(regular, member_price) if email and member_price else regular
        if email:
            price = max(1, price * 90 // 100)
        quantity = body.items[row["id"]]
        lines.append({"id": row["id"], "name": row["name"], "quantity": quantity,
                      "price": price, "subtotal": price * quantity,
                      "saving": (regular - price) * quantity})
    return {"items": lines, "total": sum(line["subtotal"] for line in lines),
            "saving": sum(line["saving"] for line in lines), "member": bool(email)}


@app.post("/auth/login", tags=["회원"])
def login(body: LoginRequest, request: Request, response: Response):
    identifier = body.email.strip()
    credentials = {"password": body.password}
    if "@" in identifier:
        credentials["email"] = identifier
    else:
        phone = identifier.replace(" ", "").replace("-", "")
        if phone.startswith("010"):
            phone = "+82" + phone[1:]
        if not phone.startswith("+") or not phone[1:].isascii() or not phone[1:].isdigit() or not 8 <= len(phone[1:]) <= 15:
            raise HTTPException(status_code=422, detail="이메일 또는 국가번호가 포함된 전화번호를 입력해 주세요.")
        credentials["phone"] = phone
    try:
        result = get_client().auth.sign_in_with_password(credentials)
    except AuthApiError:
        raise HTTPException(status_code=401, detail="이메일 또는 전화번호와 비밀번호를 확인해 주세요.") from None
    if not result.session or not result.user:
        raise HTTPException(status_code=401, detail="로그인하지 못했습니다.")
    response.set_cookie("market_session", result.session.access_token, httponly=True,
                        samesite="strict", secure=request.url.scheme == "https",
                        max_age=result.session.expires_in)
    response.headers["Cache-Control"] = "no-store"
    return {"email": result.user.email or result.user.phone}


@app.get("/auth/me", tags=["회원"])
def member(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    token = request.cookies.get("market_session")
    if not token:
        return {"email": None}
    try:
        result = get_client().auth.get_user(token)
    except AuthApiError:
        response.delete_cookie("market_session")
        return {"email": None}
    return {"email": (result.user.email or result.user.phone) if result.user else None}


@app.post("/auth/logout", tags=["회원"])
def logout(response: Response):
    response.delete_cookie("market_session")
    return {"ok": True}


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
