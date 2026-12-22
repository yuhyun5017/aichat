import logging

from fastapi import FastAPI, HTTPException
from openai import AuthenticationError, OpenAIError
from src.api.llm_api import ask_llm
from src.model.AiChatModel import AiChatModel
import src.db.aichat as aichat

app = FastAPI()
logger = logging.getLogger(__name__)


@app.post("/")
def chat(chat_model: AiChatModel):
    """  사용자는 사용자 ID와 질문을 입력 한다.  """

    history = aichat.list_chat(chat_model.user_id, 15)

    prompt = f""" 
        너는 한국말을 잘하는 도우미야
        다음 질문에 대해 친절하게 답변해줘:
        {chat_model.question}
        지금 까지 대화 내용은 다음과 같아: {history}
    """

    try:
        answer = ask_llm(prompt, "openai")
    except AuthenticationError:
        logger.warning("OpenAI rejected the configured API key")
        raise HTTPException(
            status_code=502,
            detail="OpenAI API 키 인증에 실패했습니다. 서버의 .env에서 OPENAI_API_KEY를 확인해 주세요.",
        ) from None
    except (OpenAIError, RuntimeError) as error:
        logger.warning("OpenAI request failed (%s)", type(error).__name__)
        raise HTTPException(
            status_code=502,
            detail="AI 모델에 응답을 요청하지 못했습니다. 연결과 모델 설정을 확인해 주세요.",
        ) from None
    aichat.create_chat(
                        chat_model.user_id, 
                        chat_model.question,
                        answer["answer"],
                        answer["model"]
                       )
    return answer["answer"]

