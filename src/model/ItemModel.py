# ItemModel.py

from pydantic import BaseModel, Field, HttpUrl

class ItemModel(BaseModel):
    name: str = Field(min_length=1)
    price: int = Field(gt=0)
    rate: float = Field(gt=0)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=4000)
    image_url: HttpUrl | None = None
    member_price: int | None = Field(default=None, gt=0)
