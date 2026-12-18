from src.api.db_api import *

def create_chat(user_id, question, answer, model):
    """새로운 AI 채팅 내역을 저장합니다."""
    record = {
        "id": get_date_key(),  # <-- 이 줄을 반드시 추가해야 합니다!
        "user_id": user_id,
        "question": question,
        "answer": answer,
        "model": model
    }
    result = get_client().table("aichat").insert(record).execute().data[0]
    return result

def list_chat(user_id, limit=10):
    """사용자별(또는 전체) 대화 목록을 최신순으로 조회합니다."""
    if user_id is None or user_id == "":
        result = get_client().table("aichat").select("*").order("created_at", desc=True).limit(limit).execute().data
    else:
        result = get_client().table("aichat").select("*").eq("user_id", user_id).order("created_at", desc=True).limit(limit).execute().data
    return result

def delete_chat_history(user_id: str) -> int:
    """특정 user_id의 모든 대화 이력을 삭제하고 삭제된 건수를 반환합니다."""
    rows = get_client().table("aichat").delete().eq("user_id", user_id).execute().data
    return len(rows) if rows else 0

def delete_chat_by_id(chat_id: str) -> dict | None:
    """고유 id 기준으로 특정 대화 1건만 선택 삭제하고 삭제된 데이터를 반환합니다."""
    rows = get_client().table("aichat").delete().eq("id", chat_id).execute().data
    return rows[0] if rows else None