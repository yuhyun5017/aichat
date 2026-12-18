import os
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

TABLE_NAME = "aichat"
KST = timezone(timedelta(hours=9))

class DBError(Exception):
    pass

def get_client():
    url = os.getenv("SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        raise DBError(".env에 SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY를 입력하세요.")
    try:
        return create_client(url, key)
    except Exception:
        raise DBError("Supabase 연결 설정을 확인하세요.") from None

def get_ko_time(str_date: str | None) -> str:
    """UTC ISO 문자열을 한국 표준시(YYYY년MM월DD일 HH:MM:SS)로 변환합니다."""
    if not str_date:
        return ""
    try:
        iso_date = datetime.fromisoformat(str_date.replace("Z", "+00:00"))
        if iso_date.tzinfo is None:
            iso_date = iso_date.replace(tzinfo=timezone.utc)
        return iso_date.astimezone(KST).strftime("%Y년%m월%d일 %H:%M:%S")
    except Exception:
        return str(str_date)

def get_date_key() -> str:
    """현재 한국 시간(마이크로초 포함)으로 고유 ID 문자열을 생성합니다."""
    return datetime.now(KST).strftime("%Y%m%d%H%M%S%f")

def list_chat(user_id: str | None = None, limit: int = 10) -> list[dict]:
    """user_id가 없으면 전체 최신순 조회, 있으면 해당 사용자만 조회합니다."""
    try:
        query = get_client().table(TABLE_NAME).select("*")
        if user_id:
            query = query.eq("user_id", user_id)
        rows = query.order("created_at", desc=True).limit(limit).execute().data
        return rows or []
    except DBError:
        raise
    except Exception:
        raise DBError("대화 이력 조회에 실패했습니다.") from None

def create_chat(user_id: str, question: str, answer: str, model: str = "") -> dict:
    """사용자 ID, 질문, 답변, 사용 모델을 aichat 테이블에 저장합니다."""
    now_iso = datetime.now(KST).isoformat()
    record = {
        "id": get_date_key(),
        "user_id": user_id,
        "question": question,
        "answer": answer,
        "model": model,
        "created_at": now_iso,
    }
    try:
        rows = get_client().table(TABLE_NAME).insert(record).execute().data
        return rows[0] if rows else record
    except DBError:
        raise
    except Exception:
        raise DBError("대화 내역 저장에 실패했습니다.") from None

def delete_chat_history(user_id: str) -> int:
    """특정 user_id의 모든 대화 이력을 삭제하고 삭제된 건수를 반환합니다."""
    try:
        rows = (
            get_client()
            .table(TABLE_NAME)
            .delete()
            .eq("user_id", user_id)
            .execute()
            .data
        )
        return len(rows) if rows else 0
    except DBError:
        raise
    except Exception:
        raise DBError("사용자 대화 이력 삭제에 실패했습니다.") from None

def delete_chat_by_id(chat_id: str) -> dict | None:
    """대화 고유 id 기준으로 특정 대화 1건만 선택 삭제하고 삭제된 데이터를 반환합니다."""
    try:
        rows = (
            get_client()
            .table(TABLE_NAME)
            .delete()
            .eq("id", chat_id)
            .execute()
            .data
        )
        return rows[0] if rows else None
    except DBError:
        raise
    except Exception:
        raise DBError("단건 대화 삭제에 실패했습니다.") from None
