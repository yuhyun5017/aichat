from src.api.db_api import get_client, get_date_key

def get_board(board_id):
    rows = get_client().table("board").select("*").eq("id", board_id).execute().data
    return rows[0] if rows else None

def create_board(title, content):
    ""
    record = {
        "id": get_date_key(),
        "title": title,
        "content": content
    }
    return get_client().table("board").insert(record).execute().data[0]


def list_boards():
    return get_client().table("board").select("*").execute().data

def update_board(board_id, title, content):
    record = {
        "title": title,
        "content": content
    }
    rows = get_client().table("board").update(record).eq("id", board_id).execute().data
    return rows[0] if rows else None


def delete_board(board_id):
    rows = get_client().table("board").delete().eq("id", board_id).execute().data
    return rows[0] if rows else None

