from fastapi import FastAPI, HTTPException, Query
from src.model.ItemModel import ItemModel
import src.db.item as item

app = FastAPI()
DETAIL_FIELDS = {"category", "description", "image_url", "member_price"}


# CRUD API Server 개발 한다
@app.get("/get/{item_id}")
def item_get(item_id: str):
    result = item.get_item(item_id)
    if result is None:
        raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
    return result

@app.get("/getall")
def item_getall(category: str | None = Query(default=None, min_length=1, max_length=100)):
    result = item.list_items(category)
    return result

@app.post("/create")
def item_create(item_model: ItemModel):
    details = item_model.model_dump(mode="json", include=DETAIL_FIELDS, exclude_unset=True)
    result = item.create_item(item_model.name, item_model.price, item_model.rate, details=details)
    return result

@app.delete("/delete/{item_id}")
def item_delete(item_id: str):
    result = item.delete_item(item_id)
    if result is None:
        raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
    return result

@app.put("/modify/{item_id}")
def item_modify(item_id: str, item_model: ItemModel):
    details = item_model.model_dump(mode="json", include=DETAIL_FIELDS, exclude_unset=True)
    result = item.update_item(
        item_id, item_model.name, item_model.price, item_model.rate, details=details
    )
    if result is None:
        raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
    return result







