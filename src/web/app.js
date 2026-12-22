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
  const link = element("a", undefined, "product-link");
  link.href = collectionUrl(null, product.id);
  const copy = element("div", undefined, "product-copy");
  if (product.category) copy.append(element("span", product.category, "product-category"));
  copy.append(element("h3", product.name), element("p", priceFormat.format(product.price), "product-price"));
  link.append(productImage(product), copy);
  const card = element("li", undefined, "product-card");
  card.append(link);
  return card;
}

function categoriesFor(rows) {
  return [...new Set(rows.map((row) => row.category).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second, "ko"));
}

async function setupHome() {
  const status = find("home-status");
  status.textContent = "상품을 불러오는 중입니다…";
  try {
    const rows = await request("/item/getall");
    for (const category of categoriesFor(rows)) {
      const link = element("a", category, "filter");
      link.href = collectionUrl(category);
      find("home-categories").append(link);
    }
    const featured = new Map();
    for (const product of rows) {
      const group = product.category ?? product.id;
      if (!featured.has(group)) featured.set(group, product);
    }
    find("featured").replaceChildren(...[...featured.values()].slice(0, 3).map(productCard));
    status.textContent = rows.length ? "" : "등록된 상품이 없습니다.";
  } catch (error) {
    status.textContent = errorText(error);
  }
}

function setupChat() {
  document.title = "AI 채팅 · AI MARKET";
  const form = find("chat-form");
  const messages = find("messages");
  const status = find("chat-status");
  const send = form.querySelector("button");
  find("question").addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      if (!send.disabled) form.requestSubmit();
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    const userId = find("user-id");
    const question = find("question");
    const body = {user_id: userId.value.trim(), question: question.value.trim()};
    if (!body.user_id || !body.question) {
      status.textContent = "사용자 ID와 질문을 입력해 주세요.";
      (body.user_id ? question : userId).focus();
      return;
    }
    send.disabled = userId.readOnly = question.readOnly = true;
    messages.setAttribute("aria-busy", "true");
    status.textContent = "답변을 생성하는 중입니다…";
    try {
      const answer = await request("/aichat/", "POST", body);
      find("chat-empty")?.remove();
      const userMessage = element("div", undefined, "message user");
      userMessage.append(element("strong", "나", "message-author"), element("p", body.question));
      const aiMessage = element("div", undefined, "message assistant");
      aiMessage.append(element("strong", "AI MARKET", "message-author"), element("p", answer));
      messages.append(userMessage, aiMessage);
      messages.scrollTop = messages.scrollHeight;
      userId.value = body.user_id;
      question.value = "";
      status.textContent = "";
    } catch (error) {
      status.textContent = errorText(error);
    } finally {
      send.disabled = userId.readOnly = question.readOnly = false;
      messages.setAttribute("aria-busy", "false");
      question.focus();
    }
  });
}

const catalogs = {
  "/ui/boards": {
    title: "무엇을 도와 드릴까요?", singular: "공지", api: "/board", display: "title",
    fields: [
      {name: "title", label: "제목", type: "text"},
      {name: "content", label: "내용", type: "textarea"},
    ],
  },
  "/ui/items": {
    title: "전체 상품", singular: "상품", api: "/item", display: "name", products: true,
    fields: [
      {name: "name", label: "이름", type: "text"},
      {name: "price", label: "가격", type: "number", min: "1", step: "1"},
      {name: "rate", label: "비율", type: "number", min: "0", step: "any"},
      {name: "category", label: "카테고리", type: "text", optional: true, max: 100},
      {name: "description", label: "상품 설명", type: "textarea", optional: true, max: 4000},
      {name: "image_url", label: "이미지 URL", type: "url", optional: true},
      {name: "member_price", label: "회원가", type: "number", min: "1", step: "1", optional: true},
    ],
  },
};

function setupCatalog(config) {
  const {title, singular, api, display, fields, products} = config;
  const manage = params.get("manage") === "1";
  document.title = title + " · AI MARKET";
  const list = find("records");
  const productDialog = find("product-detail");
  const detail = products ? find("product-content") : find("detail");
  const status = find("catalog-status");
  const reload = find("reload");
  const editor = find("editor");
  const deleteDialog = find("delete-dialog");
  const save = find("save");
  const remove = find("confirm-delete");
  const cancelEdit = find("cancel-edit");
  const cancelDelete = find("cancel-delete");
  const filters = find("category-filters");
  let rows = [];
  let category = params.get("category");
  let editingId = null;
  let deletingId = null;
  let detailVersion = 0;

  find("catalog-title").textContent = title;
  find("catalog-title").hidden = Boolean(products);
  if (!products) setupSupport();
  const create = find("create");
  create.textContent = singular + " 등록";
  create.hidden = !manage;
  if (products) {
    list.className = "product-grid";
    productDialog.querySelector("button").addEventListener("click", () => productDialog.close());
    productDialog.addEventListener("close", () => {
      detailVersion++;
      updateProductUrl();
    });
  }
  create.addEventListener("click", () => openEditor());
  reload.addEventListener("click", refreshList);
  cancelEdit.addEventListener("click", () => editor.close());
  cancelDelete.addEventListener("click", () => deleteDialog.close());
  editor.addEventListener("cancel", (event) => {
    if (save.disabled) event.preventDefault();
  });
  deleteDialog.addEventListener("cancel", (event) => {
    if (remove.disabled) event.preventDefault();
  });

  const inputs = fields.map((field) => {
    const label = element("label", field.label);
    const input = element(field.type === "textarea" ? "textarea" : "input");
    input.id = "field-" + field.name;
    label.htmlFor = input.id;
    input.required = !field.optional;
    if (field.max !== undefined) input.maxLength = field.max;
    if (field.type !== "textarea") input.type = field.type;
    if (field.min !== undefined) input.min = field.min;
    if (field.step !== undefined) input.step = field.step;
    find("fields").append(label, input);
    return input;
  });

  async function refreshList() {
    reload.hidden = true;
    status.textContent = "목록을 불러오는 중입니다…";
    try {
      rows = await request(api + "/getall");
      if (products) {
        renderProducts();
        return;
      }
      const items = rows.map((row) => {
        const item = element("li");
        const button = element("button", row[display], "record-link");
        button.type = "button";
        button.addEventListener("click", () => loadDetail(row.id));
        item.append(button);
        return item;
      });
      list.replaceChildren(...items);
      status.textContent = rows.length ? "" : "등록된 항목이 없습니다.";
    } catch (error) {
      status.textContent = errorText(error);
      reload.hidden = false;
    }
  }

  function updateProductUrl(id) {
    const url = new URL(collectionUrl(category, id), location.origin);
    if (manage) url.searchParams.set("manage", "1");
    history.replaceState(null, "", url);
  }

  function renderProducts() {
    const choices = categoriesFor(rows);
    if (category && !choices.includes(category)) category = null;
    filters.hidden = choices.length === 0;
    filters.replaceChildren(...[null, ...choices].map((choice) => {
      const button = element("button", choice ?? "전체", "filter");
      button.type = "button";
      button.setAttribute("aria-pressed", String(choice === category));
      button.addEventListener("click", () => {
        category = choice;
        updateProductUrl();
        renderProducts();
        filters.querySelector('[aria-pressed="true"]').focus();
      });
      return button;
    }));
    const shown = category ? rows.filter((row) => row.category === category) : rows;
    list.replaceChildren(...shown.map((row) => {
      const card = productCard(row);
      const link = card.querySelector("a");
      const url = new URL(collectionUrl(category, row.id), location.origin);
      if (manage) url.searchParams.set("manage", "1");
      link.href = url;
      link.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        loadDetail(row.id);
      });
      return card;
    }));
    status.textContent = shown.length ? `상품 ${shown.length}개` : "등록된 상품이 없습니다.";
  }

  async function loadDetail(id) {
    const version = ++detailVersion;
    detail.hidden = false;
    const heading = element("h2", "상세 정보를 불러오는 중입니다…");
    heading.id = "product-title";
    detail.replaceChildren(heading);
    if (products) {
      updateProductUrl(id);
      if (!productDialog.open) productDialog.showModal();
    }
    try {
      const row = await request(api + "/get/" + encodeURIComponent(id));
      if (version !== detailVersion) return;
      heading.textContent = row[display];
      if (products) {
        detail.replaceChildren(productImage(row));
        if (row.category) detail.append(element("p", row.category, "product-category"));
        detail.append(heading, element("p", priceFormat.format(row.price), "product-price"));
        if (row.member_price && row.member_price < row.price) {
          detail.append(element("p", "로그인 회원가 " + priceFormat.format(row.member_price), "product-price"));
        }
        if (row.description) detail.append(element("p", row.description, "product-description"));
        const manual = element("button", "📖 사용설명서", "button secondary");
        manual.type = "button";
        manual.addEventListener("click", () => {
          find("manual-title").textContent = row.name + " · 사용설명서";
          find("manual-content").textContent = row.description || "등록된 상품 설명이 없습니다.";
          find("manual-dialog").showModal();
        });
        detail.append(manual);
        const quantityLabel = element("label", "수량");
        const quantity = element("input");
        quantity.id = "purchase-quantity";
        quantityLabel.htmlFor = quantity.id;
        quantity.type = "number";
        quantity.min = "1";
        quantity.max = "99";
        quantity.step = "1";
        quantity.value = "1";
        const add = element("button", undefined, "button primary cart-icon");
        add.type = "button";
        add.setAttribute("aria-label", "장바구니 담기");
        add.title = "장바구니 담기";
        const cartSymbol = element("span", "🛍️");
        cartSymbol.setAttribute("aria-hidden", "true");
        add.append(cartSymbol);
        const notice = element("p", "", "status");
        notice.setAttribute("role", "status");
        add.addEventListener("click", () => {
          if (!quantity.reportValidity()) return;
          const id = String(row.id);
          const previous = cart[id];
          const count = (previous || 0) + quantity.valueAsNumber;
          if (count > 99) { notice.textContent = "상품별 최대 수량은 99개입니다."; return; }
          cart[id] = count;
          try {
            saveCart();
            notice.textContent = "장바구니에 담았습니다.";
          } catch {
            if (previous === undefined) delete cart[id];
            else cart[id] = previous;
            notice.textContent = "브라우저 저장소를 사용할 수 없습니다.";
          }
        });
        const buy = element("button", "바로구매", "button secondary");
        buy.type = "button";
        buy.addEventListener("click", () => {
          if (!quantity.reportValidity()) return;
          const count = quantity.valueAsNumber;
          purchaseItems = {[String(row.id)]: count};
          find("purchase-status").textContent = "";
          find("purchase-summary").replaceChildren(
            element("h3", row.name),
            element("p", "수량 " + count + "개"),
            element("p", "상품 합계 " + priceFormat.format(row.price * count), "product-price"),
          );
          find("purchase-dialog").showModal();
        });
        const purchaseActions = element("div", undefined, "actions");
        purchaseActions.append(add, buy);
        detail.append(quantityLabel, quantity, purchaseActions, notice);
      } else {
        detail.replaceChildren(heading, element("p", row.content, "product-description"));
      }
      if (!manage) return;
      const edit = element("button", "수정", "button secondary");
      const deleteButton = element("button", "삭제", "button danger");
      edit.addEventListener("click", () => openEditor(row));
      deleteButton.addEventListener("click", () => {
        deletingId = row.id;
        find("delete-description").textContent = row[display];
        find("delete-status").textContent = "";
        deleteDialog.showModal();
      });
      const actions = element("div", undefined, "actions");
      actions.append(edit, deleteButton);
      detail.append(actions);
    } catch (error) {
      if (version === detailVersion) heading.textContent = errorText(error);
    }
  }

  function openEditor(row) {
    editingId = row?.id ?? null;
    find("editor-title").textContent = singular + (row ? " 수정" : " 등록");
    find("edit-status").textContent = "";
    inputs.forEach((input, index) => {
      input.value = row?.[fields[index].name] ?? "";
    });
    editor.showModal();
  }

  find("edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    const editStatus = find("edit-status");
    const data = {};
    for (const [index, input] of inputs.entries()) {
      const field = fields[index];
      const value = input.value === "" && field.optional ? null : input.type === "number" ? input.valueAsNumber : input.value.trim();
      if (typeof value === "number" ? !Number.isFinite(value) || value <= 0 : !value && !field.optional) {
        editStatus.textContent = field.label + " 값을 확인해 주세요.";
        input.focus();
        return;
      }
      data[field.name] = field.optional && value === "" ? null : value;
    }
    save.disabled = cancelEdit.disabled = true;
    editStatus.textContent = "저장 중입니다…";
    try {
      const row = editingId === null
        ? await request(api + "/create", "POST", data)
        : await request(api + "/modify/" + encodeURIComponent(editingId), "PUT", data);
      editor.close();
      await Promise.all([refreshList(), loadDetail(row.id)]);
    } catch (error) {
      editStatus.textContent = errorText(error);
    } finally {
      save.disabled = cancelEdit.disabled = false;
    }
  });

  remove.addEventListener("click", async () => {
    if (remove.disabled) return;
    const deleteStatus = find("delete-status");
    remove.disabled = cancelDelete.disabled = true;
    deleteStatus.textContent = "삭제 중입니다…";
    try {
      await request(api + "/delete/" + encodeURIComponent(deletingId), "DELETE");
      deleteDialog.close();
      detailVersion++;
      if (products) productDialog.close();
      else detail.hidden = true;
      create.focus();
      await refreshList();
    } catch (error) {
      deleteStatus.textContent = errorText(error);
    } finally {
      remove.disabled = cancelDelete.disabled = false;
    }
  });

  refreshList();
  if (products && params.has("item")) loadDetail(params.get("item"));
}

function setupSupport() {
  main.classList.add("support-page");
  find("support-services").hidden = false;
  find("customer-center").hidden = false;
  const productStatus = find("support-products-status");
  productStatus.textContent = "상품을 불러오는 중입니다…";
  request("/item/getall").then((products) => {
    find("support-products").replaceChildren(...products.map((product) => {
      const link = element("a", undefined, "support-product");
      link.href = collectionUrl(null, product.id);
      link.append(productImage(product), element("span", product.name));
      return link;
    }));
    productStatus.textContent = products.length ? "" : "등록된 상품이 없습니다.";
  }).catch((error) => { productStatus.textContent = errorText(error); });
  find("member-benefit").textContent = "기존 회원 로그인 시 회원가에서 추가 10% 할인됩니다. 회원가 미설정 상품은 일반가 기준으로 적용됩니다.";
  const form = find("support-login");
  const status = find("support-login-status");
  const logout = find("support-logout");
  let accountMode = "signup";
  const account = find("account-dialog");
  function openAccount(mode) {
    accountMode = mode;
    find("account-form").reset();
    find("account-status").textContent = "";
    const signup = mode === "signup";
    find("account-title").textContent = signup ? "회원가입" : "비밀번호 재설정";
    find("account-submit").textContent = signup ? "가입하기" : "재설정 메일 보내기";
    find("account-password-fields").hidden = !signup;
    find("account-password").required = signup;
    find("account-confirm").required = signup;
    account.showModal();
  }
  find("signup-open").addEventListener("click", () => openAccount("signup"));
  find("forgot-password").addEventListener("click", () => openAccount("reset"));
  find("account-close").addEventListener("click", () => account.close());
  account.addEventListener("close", () => find("account-form").reset());
  find("account-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = find("account-submit");
    if (submit.disabled) return;
    if (accountMode === "signup" && find("account-password").value !== find("account-confirm").value) {
      find("account-status").textContent = "비밀번호가 일치하지 않습니다.";
      return;
    }
    submit.disabled = true;
    try {
      const payload = {email: find("account-email").value.trim()};
      if (accountMode === "signup") payload.password = find("account-password").value;
      const result = await request(accountMode === "signup" ? "/auth/signup" : "/auth/reset-password", "POST", payload);
      find("account-status").textContent = result.detail;
      find("account-password").value = "";
      find("account-confirm").value = "";
    } catch (error) { find("account-status").textContent = errorText(error); }
    finally { submit.disabled = false; }
  });
  async function refresh() {
    const user = await request("/auth/me");
    status.textContent = user.email ? user.email + " 로그인됨" : "";
    logout.hidden = !user.email;
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      await request("/auth/login", "POST", {
        email: find("support-email").value.trim(), password: find("support-password").value,
      });
      find("support-password").value = "";
      await refresh();
    } catch (error) { status.textContent = errorText(error); }
    finally { submit.disabled = false; }
  });
  logout.addEventListener("click", async () => {
    try { await request("/auth/logout", "POST"); await refresh(); }
    catch (error) { status.textContent = errorText(error); }
  });
  refresh().catch(() => { status.textContent = "회원 상태를 확인하지 못했습니다."; });
}

if (page === "home") setupHome();
setupChatbot();
if (page === "chat") setupChat();
if (page === "catalog") setupCatalog(catalogs[path]);
