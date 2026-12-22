from uuid import uuid4

from src.api.db_api import get_client

def create_chat(user_id, question, answer, model):
    record = {
        "id": str(uuid4()),
        "user_id": user_id,
        "question": question,
        "answer": answer,
        "model": model
    }
    result = get_client().table("aichat").insert(record).execute().data[0]
    return result


def list_chat( user_id, limit= 10 ):
    if not user_id or not user_id.strip():
        raise ValueError("사용자 ID를 입력하세요.")

    return (
        get_client()
        .table("aichat")
        .select("question,answer")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
        .data
    )
