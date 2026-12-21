# ChatModel.py

from pydantic import BaseModel, Field

class BosrdModel(BaseModel):
   title: str = Field(min_length = 1)
    content: str = Field(min_length= 1)
    
    