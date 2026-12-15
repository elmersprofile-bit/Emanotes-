(() => {
  const STORAGE_KEY = "emanotes.notes";
  const SELECTED_KEY = "emanotes.selected";

  const noteList = document.getElementById("note-list");
  const newNoteBtn = document.getElementById("new-note");
  const emptyState = document.getElementById("empty-state");
  const editorForm = document.getElementById("editor-form");
  const titleInput = document.getElementById("note-title");
  const bodyInput = document.getElementById("note-body");
  const deleteBtn = document.getElementById("delete-note");
  const statusEl = document.getElementById("note-status");

  let notes = loadNotes();
  let selectedId = localStorage.getItem(SELECTED_KEY);
  let saveTimer = null;

  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }

  function makeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function getSelected() {
    return notes.find((n) => n.id === selectedId) || null;
  }

  function sortNotes() {
    notes.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleString([], {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function renderList() {
    noteList.innerHTML = "";

    if (notes.length === 0) {
      const empty = document.createElement("li");
      empty.className = "list-empty";
      empty.textContent = "No notes yet.";
      noteList.appendChild(empty);
      return;
    }

    for (const note of notes) {
      const item = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "note-item" + (note.id === selectedId ? " selected" : "");
      btn.dataset.id = note.id;

      const title = document.createElement("span");
      title.className = "note-item-title";
      title.textContent = note.title.trim() || "Untitled note";

      const preview = document.createElement("span");
      preview.className = "note-item-preview";
      preview.textContent = note.body.trim().split("\n")[0] || "No text";

      btn.append(title, preview);
      item.appendChild(btn);
      noteList.appendChild(item);
    }
  }

  function renderEditor() {
    const note = getSelected();

    if (!note) {
      emptyState.hidden = false;
      editorForm.hidden = true;
      return;
    }

    emptyState.hidden = true;
    editorForm.hidden = false;
    titleInput.value = note.title;
    bodyInput.value = note.body;
    statusEl.textContent = "Saved " + formatTime(note.updatedAt);
  }

  function render() {
    sortNotes();
    renderList();
    renderEditor();
  }

  function select(id) {
    selectedId = id;
    if (id) {
      localStorage.setItem(SELECTED_KEY, id);
    } else {
      localStorage.removeItem(SELECTED_KEY);
    }
    render();
  }

  function createNote() {
    const now = Date.now();
    const note = {
      id: makeId(),
      title: "",
      body: "",
      createdAt: now,
      updatedAt: now,
    };
    notes.push(note);
    persist();
    select(note.id);
    titleInput.focus();
  }

  function saveCurrent() {
    const note = getSelected();
    if (!note) return;

    note.title = titleInput.value;
    note.body = bodyInput.value;
    note.updatedAt = Date.now();
    persist();
    statusEl.textContent = "Saved " + formatTime(note.updatedAt);
    sortNotes();
    renderList();
  }

  function scheduleSave() {
    statusEl.textContent = "Saving...";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveCurrent, 300);
  }

  function deleteCurrent() {
    const note = getSelected();
    if (!note) return;

    const label = note.title.trim() || "Untitled note";
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;

    notes = notes.filter((n) => n.id !== note.id);
    persist();

    sortNotes();
    select(notes[0] ? notes[0].id : null);
  }

  noteList.addEventListener("click", (event) => {
    const btn = event.target.closest(".note-item");
    if (!btn) return;
    select(btn.dataset.id);
  });

  newNoteBtn.addEventListener("click", createNote);
  deleteBtn.addEventListener("click", deleteCurrent);
  titleInput.addEventListener("input", scheduleSave);
  bodyInput.addEventListener("input", scheduleSave);

  // Flush a pending save when the page is closed.
  window.addEventListener("beforeunload", () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveCurrent();
    }
  });

  // Show a new note if the selected one no longer exists.
  if (selectedId && !getSelected()) {
    selectedId = null;
    localStorage.removeItem(SELECTED_KEY);
  }

  render();
})();
