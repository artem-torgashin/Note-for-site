const $ = (id) => document.getElementById(id);

let key = null;
let note = null;

function setStatus(msg, warn) {
  const s = $("status");
  s.textContent = msg;
  s.classList.toggle("warn", !!warn);
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && tab.url;

  if (!url || !/^(https?|file):/.test(url)) {
    $("url").textContent = url || "";
    $("text").disabled = true;
    ["save", "reset", "delete", "visible"].forEach((id) => ($(id).disabled = true));
    setStatus("На этой странице расширения не работают (служебная страница браузера).", true);
    return;
  }

  key = nfsKey(url);
  $("url").textContent = nfsNormalizeUrl(url);

  const data = await chrome.storage.local.get(key);
  note = data[key] || null;
  $("text").value = note ? note.text || "" : "";
  $("visible").checked = note ? !note.hidden : true;
  $("delete").disabled = !note;
  $("text").focus();
}

async function saveNote(patch) {
  note = { ...(note || {}), text: $("text").value, hidden: !$("visible").checked, updated: Date.now(), ...patch };
  await chrome.storage.local.set({ [key]: note });
  $("delete").disabled = false;
}

$("save").addEventListener("click", async () => {
  await saveNote();
  setStatus("Сохранено");
});

$("visible").addEventListener("change", async () => {
  if (!note && !$("text").value) return; // нечего показывать
  await saveNote();
  setStatus($("visible").checked ? "Заметка показана" : "Заметка скрыта");
});

$("reset").addEventListener("click", async () => {
  await saveNote({ pos: { x: 12, y: 12 }, hidden: false });
  $("visible").checked = true;
  setStatus("Заметка перемещена в левый верхний угол");
});

$("delete").addEventListener("click", async () => {
  if (!confirm("Удалить заметку для этого URL?")) return;
  await chrome.storage.local.remove(key);
  note = null;
  $("text").value = "";
  $("visible").checked = true;
  $("delete").disabled = true;
  setStatus("Заметка удалена");
});

// Ctrl+Enter — сохранить
$("text").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("save").click();
});

init();
