from src.api.db_api import *

def create_chat(user_id, question, answer, model):
    record = {
        "user_id": user_id,
        "question": question,
        "answer": answer,
        "model": model
    }
    return get_client().table("aichat").insert(record).execute().data[0]

def list_chat(user_id, limit=10):
    if user_id is None or user_id == "":
        return get_client().table("aichat").select("*").order("created_at", desc=True).limit(limit).execute().data
    return get_client().table("aichat").select("*").eq("user_id", user_id).order("created_at", desc=True).limit(limit).execute().data

def delete_chat_history(user_id: str) -> int:
    rows = get_client().table("aichat").delete().eq("user_id", user_id).execute().data
    return len(rows) if rows else 0

def delete_chat_by_id(chat_id: str) -> dict | None:
    rows = get_client().table("aichat").delete().eq("id", chat_id).execute().data
    return rows[0] if rows else None
