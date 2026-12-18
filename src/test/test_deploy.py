import urllib.request
import urllib.error
import json

# 1. 발급받은 Render URL 입력 (끝에 / 제외)
BASE_URL = input("Render URL 입력 (예: https://onrender.com): ").strip().rstrip("/")
ADMIN_PW = input("설정한 ADMIN_PASSWORD 입력 (기본값 1234): ").strip() or "1234"
TEST_USER = "deploy_test_user"

def req(method: str, path: str, body: dict | None = None):
    url = f"{BASE_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body else None
    headers = {"Content-Type": "application/json"} if body else {}
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=60) as res:
            raw = res.read().decode("utf-8")
            return res.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        return e.code, raw

print("\n[1/6] 헬스 체크 (/health)...")
status, data = req("GET", "/health")
print(f" -> 상태: {status}, 응답: {data}")

print("\n[2/6] 웹 화면 접속 (/)...")
try:
    with urllib.request.urlopen(f"{BASE_URL}/", timeout=30) as res:
        print(f" -> 상태: {res.status} (HTML 정상 로드)")
except Exception as e:
    print(f" -> 실패: {e}")

print("\n[3/6] 첫 번째 채팅 전송 (POST /chat)...")
status, data = req("POST", "/chat", {"user_id": TEST_USER, "question": "안녕, 내 이름은 테스트봇이야.", "provider": "openai"})
print(f" -> 상태: {status}, 답변: {data}")

print("\n[4/6] 두 번째 채팅 전송 - 기억력 테스트 (POST /chat)...")
status, data = req("POST", "/chat", {"user_id": TEST_USER, "question": "방금 내 이름이 뭐라고 했지?", "provider": "openai"})
print(f" -> 상태: {status}, 답변: {data}")

print("\n[5/6] 관리자 비밀번호 오입력 차단 테스트 (401 확인)...")
status, data = req("GET", "/admin/chats?admin_password=wrong_pw")
print(f" -> 상태: {status} (401이면 정상 차단)")

print("\n[6/6] 관리자 정상 조회 및 테스트 데이터 정리...")
status, data = req("GET", f"/admin/chats/{TEST_USER}?admin_password={ADMIN_PW}")
print(f" -> 조회 상태: {status}, 저장된 건수: {data.get('total') if isinstance(data, dict) else data}")

del_status, del_data = req("DELETE", f"/admin/chats/{TEST_USER}?admin_password={ADMIN_PW}")
print(f" -> 정리 상태: {del_status}, 결과: {del_data}")
