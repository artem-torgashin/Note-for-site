// Показывает заметку для текущего URL поверх страницы (по умолчанию — слева сверху).
(() => {
  if (window.top !== window) return; // только в основном окне, не в iframe
  if (window.__noteForSiteLoaded) return;
  window.__noteForSiteLoaded = true;

  const DEFAULT_POS = { x: 12, y: 12 };

  let host = null;      // элемент на странице
  let root = null;      // shadow root
  let currentKey = nfsKey(location.href);
  let currentNote = null;

  function save(note) {
    currentNote = note;
    return chrome.storage.local.set({ [currentKey]: note });
  }

  function destroy() {
    if (host) host.remove();
    host = null;
    root = null;
  }

  function build() {
    host = document.createElement("div");
    host.id = "note-for-site-host";
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483647; top: 0; left: 0;";
    root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        .note {
          box-sizing: border-box;
          width: 260px;
          min-width: 160px;
          max-width: 600px;
          background: #fff8b8;
          color: #333;
          border: 1px solid #e0d46a;
          border-radius: 6px;
          box-shadow: 0 4px 14px rgba(0,0,0,.18);
          font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
          resize: horizontal;
          overflow: hidden;
        }
        .bar {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 3px 4px 3px 8px;
          background: #f5e97a;
          cursor: move;
          user-select: none;
        }
        .title { flex: 1; font-weight: 600; font-size: 12px; opacity: .75; }
        button {
          all: unset;
          cursor: pointer;
          width: 20px; height: 20px;
          text-align: center; line-height: 20px;
          border-radius: 4px;
          font-size: 13px; color: #555;
        }
        button:hover { background: rgba(0,0,0,.1); }
        textarea {
          display: block;
          box-sizing: border-box;
          width: 100%;
          min-height: 70px;
          padding: 8px;
          border: 0;
          outline: none;
          resize: vertical;
          background: transparent;
          color: inherit;
          font: inherit;
        }
        .collapsed textarea { display: none; }
      </style>
      <div class="note">
        <div class="bar">
          <span class="title">📝 Заметка</span>
          <button class="collapse" title="Свернуть/развернуть">–</button>
          <button class="hide" title="Скрыть (вернуть можно из меню расширения)">✕</button>
        </div>
        <textarea placeholder="Текст заметки…"></textarea>
      </div>
    `;
    (document.body || document.documentElement).appendChild(host);

    const box = root.querySelector(".note");
    const bar = root.querySelector(".bar");
    const ta = root.querySelector("textarea");
    const btnCollapse = root.querySelector(".collapse");
    const btnHide = root.querySelector(".hide");

    // Не даём горячим клавишам сайта перехватывать ввод в заметке.
    ["keydown", "keyup", "keypress"].forEach((t) =>
      ta.addEventListener(t, (e) => e.stopPropagation())
    );

    let saveTimer = null;
    ta.addEventListener("input", () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        save({ ...currentNote, text: ta.value, updated: Date.now() });
      }, 400);
    });

    btnCollapse.addEventListener("click", () => {
      save({ ...currentNote, collapsed: !currentNote.collapsed });
      render();
    });

    btnHide.addEventListener("click", () => {
      save({ ...currentNote, hidden: true });
      destroy();
    });

    // Сохранение ширины после ресайза.
    new ResizeObserver(() => {
      if (!currentNote) return;
      const w = Math.round(box.offsetWidth);
      if (w && w !== currentNote.width) {
        clearTimeout(box._wTimer);
        box._wTimer = setTimeout(() => save({ ...currentNote, width: w }), 300);
      }
    }).observe(box);

    // Перетаскивание за заголовок.
    bar.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      e.preventDefault();
      const startX = e.clientX, startY = e.clientY;
      const pos = currentNote.pos || DEFAULT_POS;
      bar.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const x = clamp(pos.x + ev.clientX - startX, 0, window.innerWidth - 40);
        const y = clamp(pos.y + ev.clientY - startY, 0, window.innerHeight - 24);
        host.style.transform = `translate(${x}px, ${y}px)`;
        host._pos = { x, y };
      };
      const up = () => {
        bar.removeEventListener("pointermove", move);
        bar.removeEventListener("pointerup", up);
        if (host && host._pos) save({ ...currentNote, pos: host._pos });
      };
      bar.addEventListener("pointermove", move);
      bar.addEventListener("pointerup", up);
    });

    // Двойной клик по заголовку — вернуть в левый верхний угол.
    bar.addEventListener("dblclick", (e) => {
      if (e.target.closest("button")) return;
      save({ ...currentNote, pos: DEFAULT_POS });
      render();
    });
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function render() {
    if (!currentNote || currentNote.hidden) {
      destroy();
      return;
    }
    if (!host || !host.isConnected) {
      destroy();
      build();
    }
    const box = root.querySelector(".note");
    const ta = root.querySelector("textarea");
    const pos = currentNote.pos || DEFAULT_POS;
    host.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    if (currentNote.width) box.style.width = currentNote.width + "px";
    box.classList.toggle("collapsed", !!currentNote.collapsed);
    root.querySelector(".collapse").textContent = currentNote.collapsed ? "+" : "–";
    // Не перетираем текст, пока пользователь печатает в этой заметке.
    if (root.activeElement !== ta && ta.value !== (currentNote.text || "")) {
      ta.value = currentNote.text || "";
    }
  }

  async function load() {
    currentKey = nfsKey(location.href);
    const data = await chrome.storage.local.get(currentKey);
    currentNote = data[currentKey] || null;
    render();
  }

  // Изменения из popup или других вкладок с тем же URL.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[currentKey]) return;
    currentNote = changes[currentKey].newValue || null;
    render();
  });

  // SPA: URL может меняться без перезагрузки страницы.
  let lastKey = currentKey;
  setInterval(() => {
    const k = nfsKey(location.href);
    if (k !== lastKey) {
      lastKey = k;
      load();
    }
  }, 700);

  load();
})();
