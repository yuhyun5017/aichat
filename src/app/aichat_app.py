import os
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from src.api.llm_api import ask_llm
from model.AiChatModel import AiChatModel
import src.db.aichat as aichat

app = FastAPI(title="AI Chat", description="AI Chat 입니다.")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_index_html_path() -> Path:
    candidates = [
        Path.cwd() / "static" / "index.html",
        Path(__file__).resolve().parents[2] / "static" / "index.html",
        Path(__file__).resolve().parents[1] / "static" / "index.html",
    ]
    for path in candidates:
        if path.exists():
            return path
    raise FileNotFoundError(f"index.html을 찾을 수 없습니다. 탐색 경로: {[str(p) for p in candidates]}")

def _format_rows_kst(rows: list[dict]) -> list[dict]:
    for r in rows:
        if r.get("created_at") and hasattr(aichat, "get_ko_time"):
            r["created_at"] = aichat.get_ko_time(r["created_at"])
    return rows

def verify_admin(admin_password: str):
    expected_pw = os.getenv("ADMIN_PASSWORD", "1234").strip()
    if admin_password != expected_pw:
        raise HTTPException(status_code=401, detail="관리자 비밀번호가 일치하지 않습니다.")
    return True

# ==========================================
# 서버 상태
# ==========================================
@app.get("/health", tags=["서버 상태"])
def health():
    return {"status": "ok"}

# ==========================================
# AI 채팅
# ==========================================
@app.get("/", tags=["AI 채팅"])
def serve_chat_ui():
    """브라우저 메인 접속 시 채팅 웹 화면(index.html)을 반환합니다."""
    try:
        return FileResponse(get_index_html_path())
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.get("/chat/history/{user_id}", tags=["AI 채팅"])
def get_chat_history(user_id: str, limit: int = 15):
    """특정 사용자 ID의 과거 대화 목록을 최신순으로 조회 합니다."""
    try:
        rows = _format_rows_kst(aichat.list_chat(user_id, limit))
        return {
            "user_id": user_id,
            "total": len(rows),
            "history": rows,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/chat/history/{user_id}", tags=["AI 채팅"])
def clear_chat_history(user_id: str):
    """특정 사용자 ID의 과거 대화 이력을 모두 초기화(삭제) 합니다."""
    try:
        deleted_count = aichat.delete_chat_history(user_id)
        if deleted_count == 0:
            return {
                "user_id": user_id,
                "deleted_count": 0,
                "message": "삭제할 대화 이력이 없습니다.",
            }
        return {
            "user_id": user_id,
            "deleted_count": deleted_count,
            "message": f"{user_id} 사용자의 대화 이력 {deleted_count}건이 초기화되었습니다.",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/chat", tags=["AI 채팅"])
def chat(chat_model: AiChatModel):
    """사용자는 사용자 ID와 질문을 입력 한다."""
    try:
        raw_history = aichat.list_chat(chat_model.user_id, 15)
        history_text = "\n".join(
            f"질문: {h['question']} / 답변: {h['answer']}" for h in reversed(raw_history)
        ) if raw_history else "없음"

        prompt = f"""
            너는 한국말을 잘하는 도우미야
            다음 질문에 대해 친절하게 답변해줘:
            {chat_model.question}
            지금까지 대화 내용은 다음과 같아:
            {history_text}
        """

        provider = getattr(chat_model, "provider", "openai")
        answer = ask_llm(prompt, provider)
        aichat.create_chat(
            chat_model.user_id,
            chat_model.question,
            answer["answer"],
            answer["model"],
        )

        return answer["answer"]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# 관리자 (Swagger에 '관리자' 카테고리 추가)
# ==========================================
@app.get("/admin/chats", tags=["관리자"], dependencies=[Depends(verify_admin)])
def admin_get_all_chats(limit: int = 50):
    """[관리자] 전체 대화 내역을 최신순으로 조회합니다."""
    try:
        rows = _format_rows_kst(aichat.list_chat(user_id=None, limit=limit))
        return {"total": len(rows), "chats": rows}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/admin/chats/{user_id}", tags=["관리자"], dependencies=[Depends(verify_admin)])
def admin_get_user_chats(user_id: str, limit: int = 50):
    """[관리자] 특정 사용자 ID의 대화 내역을 조회합니다."""
    try:
        rows = _format_rows_kst(aichat.list_chat(user_id=user_id, limit=limit))
        return {"user_id": user_id, "total": len(rows), "chats": rows}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/admin/chat/{chat_id}", tags=["관리자"], dependencies=[Depends(verify_admin)])
def admin_delete_single_chat(chat_id: str):
    """[관리자] 특정 대화 1건(id 기준)만 선택 삭제합니다."""
    try:
        deleted = aichat.delete_chat_by_id(chat_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="해당 ID의 대화 내역을 찾을 수 없습니다.")
        return {"message": f"대화(ID: {chat_id}) 1건이 삭제되었습니다.", "deleted": deleted}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/admin/chats/{user_id}", tags=["관리자"], dependencies=[Depends(verify_admin)])
def admin_delete_user_chats(user_id: str):
    """[관리자] 특정 사용자 ID의 전체 대화 내역을 삭제합니다."""
    try:
        deleted_count = aichat.delete_chat_history(user_id)
        return {
            "user_id": user_id,
            "deleted_count": deleted_count,
            "message": f"{user_id} 사용자의 대화 내역 {deleted_count}건이 삭제되었습니다.",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
