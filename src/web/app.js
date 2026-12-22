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
  document.title = "AI 채팅 · AI 마켓";
  const form = find("chat-form");
  const messages = find("messages");
  const status = find("chat-status");
  const send = form.querySelector("button");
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
    status.textContent = "답변을 생성하는 중입니다…";
    try {
      const answer = await request("/aichat/", "POST", body);
      find("chat-empty")?.remove();
      messages.append(element("p", body.question, "message user"));
      messages.append(element("p", answer, "message assistant"));
      messages.scrollTop = messages.scrollHeight;
      userId.value = body.user_id;
      question.value = "";
      status.textContent = "";
    } catch (error) {
      status.textContent = errorText(error);
    } finally {
      send.disabled = userId.readOnly = question.readOnly = false;
      question.focus();
    }
  });
}

const catalogs = {
  "/ui/boards": {
    title: "공지", singular: "공지", api: "/board", display: "title",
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
    ],
  },
};

function setupCatalog(config) {
  const {title, singular, api, display, fields, products} = config;
  const manage = params.get("manage") === "1";
  document.title = title + " · AI 마켓";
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
        if (row.description) detail.append(element("p", row.description, "product-description"));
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
      const value = input.type === "number" ? input.valueAsNumber : input.value.trim();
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

if (page === "home") setupHome();
if (page === "chat") setupChat();
if (page === "catalog") setupCatalog(catalogs[path]);
