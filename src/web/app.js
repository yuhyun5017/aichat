const main = document.querySelector("main");
const path = location.pathname;
const page = {"/": "home", "/ui/chat": "chat"}[path] ?? "catalog";
main.append(document.getElementById(page).content.cloneNode(true));
for (const link of document.querySelectorAll("header a")) {
  if (link.pathname === path) link.setAttribute("aria-current", "page");
}

const find = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const priceFormat = new Intl.NumberFormat("ko-KR", {style: "currency", currency: "KRW"});
find("manual-close").addEventListener("click", () => find("manual-dialog").close());
let cart = {};
let purchaseItems = {};
try {
  const saved = JSON.parse(localStorage.getItem("market-cart") || "{}");
  for (const [id, quantity] of Object.entries(saved ?? {})) {
    if (Number.isInteger(quantity) && quantity > 0 && quantity <= 99) cart[id] = quantity;
  }
} catch {
  cart = {};
}

function saveCart() {
  localStorage.setItem("market-cart", JSON.stringify(cart));
}

async function showCart() {
  const dialog = find("cart-dialog");
  const status = find("cart-status");
  const items = find("cart-items");
  if (!dialog.open) dialog.showModal();
  items.replaceChildren();
  status.textContent = "상품을 확인하고 있습니다…";
  find("cart-purchase").disabled = true;
  try {
    const products = await request("/item/getall");
    let total = 0;
    for (const [id, quantity] of Object.entries(cart)) {
      const product = products.find((row) => String(row.id) === id);
      const line = element("div", undefined, "cart-line");
      line.append(element("p", product ? product.name : "판매 정보를 확인할 수 없는 상품"));
      if (product) {
        total += product.price * quantity;
        line.append(element("p", quantity + "개 · " + priceFormat.format(product.price * quantity)));
      }
      const remove = element("button", "삭제", "button secondary");
      remove.addEventListener("click", () => {
        const previous = cart[id];
        delete cart[id];
        try { saveCart(); showCart(); }
        catch { cart[id] = previous; status.textContent = "장바구니를 저장하지 못했습니다."; }
      });
      line.append(remove);
      items.append(line);
    }
    status.textContent = Object.keys(cart).length ? "상품 합계 " + priceFormat.format(total) : "장바구니가 비어 있습니다.";
    if (Object.keys(cart).length) {
      const quote = await request("/cart/quote", "POST", {items: cart});
      status.textContent = (quote.member ? "회원 적용 합계 " : "상품 합계 ") + priceFormat.format(quote.total)
        + (quote.saving ? " · 회원 혜택 " + priceFormat.format(quote.saving) : "");
      find("cart-purchase").disabled = false;
    }
  } catch (error) { status.textContent = errorText(error); }
}

find("cart-open").addEventListener("click", showCart);
find("cart-close").addEventListener("click", () => find("cart-dialog").close());
find("purchase-close").addEventListener("click", () => find("purchase-dialog").close());
find("purchase-pay").addEventListener("click", () => {
  find("delivery-status").textContent = "";
  find("delivery-dialog").showModal();
});
find("delivery-close").addEventListener("click", () => find("delivery-dialog").close());
find("delivery-form").addEventListener("submit", (event) => {
  event.preventDefault();
  find("delivery-status").textContent = "입력 내용을 확인했습니다. 결제 서비스 준비 중으로 주문이 접수되지 않았습니다.";
});
find("delivery-dialog").addEventListener("close", () => {
  find("delivery-form").reset();
  find("delivery-status").textContent = "";
});
find("purchase-add").addEventListener("click", () => {
  const previous = {...cart};
  for (const [id, quantity] of Object.entries(purchaseItems)) {
    cart[id] = Math.max(cart[id] || 0, quantity);
  }
  try {
    saveCart();
    find("purchase-status").textContent = "선택한 상품이 장바구니에 담겨 있습니다.";
  } catch {
    cart = previous;
    find("purchase-status").textContent = "장바구니를 저장하지 못했습니다.";
  }
});
find("cart-purchase").addEventListener("click", async () => {
  const button = find("cart-purchase");
  button.disabled = true;
  try {
    const quote = await request("/cart/quote", "POST", {items: cart});
    purchaseItems = Object.fromEntries(quote.items.map((line) => [line.id, line.quantity]));
    find("purchase-status").textContent = "";
    find("purchase-summary").replaceChildren(
      ...quote.items.map((line) => element("p", line.name + " · " + line.quantity + "개 · " + priceFormat.format(line.subtotal))),
      element("p", "상품 합계 " + priceFormat.format(quote.total), "product-price"),
      element("p", "회원 할인 " + priceFormat.format(quote.saving)),
    );
    find("purchase-dialog").showModal();
  } catch (error) { find("cart-status").textContent = errorText(error); }
  finally { button.disabled = false; }
});

function setupChatbot() {
  const toggle = find("chatbot-toggle");
  const launcher = find("robot-launcher");
  const panel = find("chatbot-panel");
  const form = find("chatbot-form");
  const question = find("chatbot-question");
  const messages = find("chatbot-messages");
  const status = find("chatbot-status");
  const send = form.querySelector("button");
  const faqAnswers = {
    delivery: "배송 서비스는 준비 중입니다. 현재 주문 접수와 결제가 지원되지 않아 배송 기간은 아직 안내드리기 어렵습니다.",
    member: "고객지원에서 기존 회원으로 로그인하면 회원가에서 추가 10% 할인이 적용됩니다. 회원가가 없는 상품은 일반가를 기준으로 계산합니다.",
    return: "반품 접수 기능은 준비 중입니다. 고객지원의 반품 안내에서 현재 상태를 확인해 주세요.",
    service: "AS 접수 기능은 준비 중입니다. 상품 상세의 📖 사용설명서 버튼에서 등록된 상품 설명을 확인할 수 있습니다.",
  };
  for (const button of document.querySelectorAll("[data-faq]")) {
    button.addEventListener("click", () => {
      messages.append(
        element("p", button.textContent, "message user"),
        element("p", faqAnswers[button.dataset.faq], "message assistant"),
      );
      messages.scrollTop = messages.scrollHeight;
    });
  }
  let userId = "visitor-" + crypto.randomUUID();
  try {
    userId = sessionStorage.getItem("market-chat-user") || userId;
    sessionStorage.setItem("market-chat-user", userId);
  } catch {
    // Storage can be unavailable in restricted browsing modes.
  }
  function setOpen(open) {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    launcher.setAttribute("aria-label", open ? "로봇 챗봇 닫기" : "로봇 챗봇 열기");
    launcher.classList.toggle("smiling", open);
    if (open) question.focus();
    else launcher.focus();
  }
  launcher.addEventListener("click", () => setOpen(panel.hidden));
  find("ai-search").addEventListener("click", () => setOpen(true));
  toggle.addEventListener("click", () => setOpen(false));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled || !question.value.trim()) return;
    const text = question.value.trim();
    send.disabled = question.readOnly = true;
    status.textContent = "답변을 생성하고 있습니다…";
    messages.setAttribute("aria-busy", "true");
    try {
      const answer = await request("/aichat/", "POST", {user_id: userId, question: text});
      messages.append(element("p", text, "message user"), element("p", answer, "message assistant"));
      messages.scrollTop = messages.scrollHeight;
      question.value = "";
      status.textContent = "";
    } catch (error) {
      status.textContent = errorText(error);
    } finally {
      send.disabled = question.readOnly = false;
      messages.setAttribute("aria-busy", "false");
    }
  });
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

async function request(url, method = "GET", data) {
  const options = {method};
  if (data !== undefined) {
    options.headers = {"Content-Type": "application/json"};
    options.body = JSON.stringify(data);
  }
  const response = await fetch(url, options);
  if (!response.ok) {
    if (response.status === 502 || response.status === 503) {
      const body = await response.json().catch(() => null);
      if (typeof body?.detail === "string") throw new Error(body.detail);
    }
    const messages = {
      400: "요청을 처리하지 못했습니다. 입력값을 확인하거나 잠시 후 다시 시도해 주세요.",
      401: "로그인이 필요합니다.",
      403: "이 작업을 수행할 권한이 없습니다.",
      404: "항목을 찾을 수 없습니다.",
      422: "입력한 값을 확인해 주세요.",
      429: "요청이 많습니다. 잠시 후 다시 시도해 주세요.",
    };
    throw new Error(messages[response.status] ?? "요청을 처리하지 못했습니다. 다시 시도해 주세요.");
  }
  return response.json();
}

function errorText(error) {
  return error instanceof TypeError ? "서버에 연결하지 못했습니다. 다시 시도해 주세요." : error.message;
}

function collectionUrl(category, id) {
  const search = new URLSearchParams();
  if (category) search.set("category", category);
  if (id) search.set("item", id);
  return "/ui/items" + (search.size ? "?" + search : "");
}

function productImage(product) {
  const frame = element("div", undefined, "product-image");
  const category = product.category ?? "";
  const label = category + " " + product.name;
  const deviceTypes = [
    [/폴더블|Fold|Duo/i, "foldable"],
    [/스마트폰|iPhone|Galaxy S\d|Pixel/i, "phone"],
    [/태블릿|Galaxy Tab|iPad/i, "tablet"],
    [/노트북|Zenbook|MacBook/i, "laptop"],
    [/안경|글래스|Ray-Ban/i, "glasses"],
    [/녹음기|Plaud/i, "recorder"],
    [/헤드폰|headphone/i, "headphones"],
  ];
  frame.dataset.device = deviceTypes.find(([pattern]) => pattern.test(label))?.[1] ?? "generic";
  frame.setAttribute("aria-hidden", "true");
  const fallback = element("span", undefined, "product-symbol");
  fallback.append(element("span", undefined, "device-detail"));
  frame.append(fallback);
  if (typeof product.image_url === "string" && /^https?:\/\//i.test(product.image_url)) {
    const image = element("img");
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => image.remove(), {once: true});
    image.src = product.image_url;
    frame.append(image);
  }
  return frame;
}

function productCard(product) {
}