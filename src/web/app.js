const main = document.querySelector("main");
const path = location.pathname;
const page = {"/": "home", "/ui/chat": "chat"}[path] ?? "catalog";
main.append(document.getElementById(page).content.cloneNode(true));
for (const link of document.querySelectorAll("header a")) {
  if (link.pathname === path) link.setAttribute("aria-current", "page");
}

const find = (id) => document.getElementById(id);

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

function setupChat() {
  document.title = "AI 채팅 · AI Chat";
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
    title: "게시판", singular: "게시글", api: "/board", display: "title",
    fields: [
      {name: "title", label: "제목", type: "text"},
      {name: "content", label: "내용", type: "textarea"},
    ],
  },
  "/ui/items": {
    title: "상품", singular: "상품", api: "/item", display: "name",
    fields: [
      {name: "name", label: "이름", type: "text"},
      {name: "price", label: "가격", type: "number", min: "1", step: "1"},
      {name: "rate", label: "비율", type: "number", min: "0", step: "any"},
    ],
  },
};

function setupCatalog(config) {
  const {title, singular, api, display, fields} = config;
  document.title = title + " · AI Chat";
  const list = find("records");
  const detail = find("detail");
  const status = find("catalog-status");
  const reload = find("reload");
  const editor = find("editor");
  const deleteDialog = find("delete-dialog");
  const save = find("save");
  const remove = find("confirm-delete");
  const cancelEdit = find("cancel-edit");
  const cancelDelete = find("cancel-delete");
  let editingId = null;
  let deletingId = null;
  let detailVersion = 0;

  find("catalog-title").textContent = title;
  const create = find("create");
  create.textContent = singular + " 등록";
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
    input.required = true;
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
      const rows = await request(api + "/getall");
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

  async function loadDetail(id) {
    const version = ++detailVersion;
    detail.hidden = false;
    detail.textContent = "상세 정보를 불러오는 중입니다…";
    try {
      const row = await request(api + "/get/" + encodeURIComponent(id));
      if (version !== detailVersion) return;
      const values = element("dl");
      for (const {name, label} of fields.slice(1)) {
        values.append(element("dt", label), element("dd", row[name]));
      }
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
      detail.replaceChildren(element("h2", row[display]), values, actions);
    } catch (error) {
      if (version === detailVersion) detail.textContent = errorText(error);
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
      if (typeof value === "number" ? !Number.isFinite(value) || value <= 0 : !value) {
        editStatus.textContent = field.label + " 값을 확인해 주세요.";
        input.focus();
        return;
      }
      data[field.name] = value;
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
      detail.hidden = true;
      create.focus();
      await refreshList();
    } catch (error) {
      deleteStatus.textContent = errorText(error);
    } finally {
      remove.disabled = cancelDelete.disabled = false;
    }
  });

  refreshList();
}

if (page === "chat") setupChat();
if (page === "catalog") setupCatalog(catalogs[path]);
