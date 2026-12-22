from src.api.db_api import get_client, get_date_key

def get_item(item_id):
    rows = get_client().table("item").select("*").eq("id", item_id).execute().data
    return rows[0] if rows else None

def create_item(name, price, rate, *, details=None):
    record = {
        "id": get_date_key(),
        "name": name,
        "price": price,
        "rate": rate
    }
    record.update(details or {})
    return get_client().table("item").insert(record).execute().data[0]


def list_items(category=None):
    query = get_client().table("item").select("*")
    if category is not None:
        query = query.eq("category", category)
    return query.execute().data

def update_item(item_id, name, price, rate, *, details=None):
    record = {
        "name": name,
        "price": price,
        "rate": rate
    }
    record.update(details or {})
    rows = get_client().table("item").update(record).eq("id", item_id).execute().data
    return rows[0] if rows else None


def delete_item(item_id):
    rows = get_client().table("item").delete().eq("id", item_id).execute().data
    return rows[0] if rows else None

