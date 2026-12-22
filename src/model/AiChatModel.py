# AiChatModel.py

from typing import Annotated

from pydantic import BaseModel, StringConstraints

class AiChatModel(BaseModel):
    user_id: Annotated[str, StringConstraints(min_length=1, max_length=128, pattern=r"\S")]
    question: Annotated[str, StringConstraints(min_length=1, max_length=4000, pattern=r"\S")]
