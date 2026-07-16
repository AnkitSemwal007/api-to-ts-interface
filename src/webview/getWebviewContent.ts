/**
 * HTML / CSS / client script for the premium Generator Studio webview.
 * Uses VS Code theme CSS variables — no React.
 */

import type { OutputFormat } from '../types';

export interface WebviewBootOptions {
  defaultFormat: OutputFormat;
  autoDetectRootName: boolean;
  interfaceName: string;
}

export function getGeneratorWebviewHtml(
  nonce: string,
  cspSource: string,
  boot: WebviewBootOptions,
): string {
  const bootJson = JSON.stringify(boot).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>API Studio</title>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    html, body {
      height: 100%; margin: 0; padding: 0;
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
    }
    body { display: flex; flex-direction: column; min-height: 100%; overflow: hidden; }

    .toolbar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--vscode-panel-border, var(--vscode-editorWidget-border));
      background: linear-gradient(
        180deg,
        var(--vscode-sideBar-background, var(--vscode-editor-background)) 0%,
        var(--vscode-editor-background) 100%
      );
    }
    .brand {
      display: flex; flex-direction: column; margin-right: auto; min-width: 140px;
    }
    .brand h1 {
      margin: 0; font-size: 13px; font-weight: 650; letter-spacing: 0.02em;
    }
    .brand span {
      font-size: 11px; color: var(--vscode-descriptionForeground);
    }

    button, select, input[type="text"] {
      appearance: none;
      border: 1px solid var(--vscode-button-border, var(--vscode-input-border, transparent));
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      padding: 4px 10px;
      border-radius: 2px;
      cursor: pointer;
      font: inherit;
    }
    button.secondary, select, input[type="text"] {
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border-color: var(--vscode-input-border, transparent);
    }
    button:hover { background: var(--vscode-button-hoverBackground); }
    button.secondary:hover {
      background: var(--vscode-list-hoverBackground);
    }
    button:disabled { opacity: 0.45; cursor: default; }
    select, input[type="text"] { cursor: text; min-width: 110px; }
    select { cursor: pointer; }
    label.field {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 12px; color: var(--vscode-descriptionForeground);
    }
    label.field input[type="checkbox"] { accent-color: var(--vscode-focusBorder); }

    .status {
      padding: 6px 12px; font-size: 12px;
      border-bottom: 1px solid var(--vscode-panel-border, transparent);
      display: none;
    }
    .status.visible { display: block; }
    .status.error {
      background: var(--vscode-inputValidation-errorBackground);
      color: var(--vscode-errorForeground, var(--vscode-inputValidation-errorForeground));
    }
    .status.warning {
      background: var(--vscode-inputValidation-warningBackground);
      color: var(--vscode-editorWarning-foreground, var(--vscode-foreground));
    }
    .status.info {
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }

    .workspace {
      flex: 1; display: grid;
      grid-template-columns: 220px 1fr;
      min-height: 0;
    }
    @media (max-width: 920px) {
      .workspace { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
      .sidebar { max-height: 160px; border-right: none; border-bottom: 1px solid var(--vscode-panel-border, transparent); }
    }

    .sidebar {
      border-right: 1px solid var(--vscode-panel-border, var(--vscode-editorWidget-border));
      background: var(--vscode-sideBar-background, var(--vscode-editor-background));
      display: flex; flex-direction: column; min-height: 0;
    }
    .side-section { display: flex; flex-direction: column; min-height: 0; flex: 1; }
    .side-section + .side-section {
      border-top: 1px solid var(--vscode-panel-border, transparent);
    }
    .side-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 8px 10px; font-size: 11px; text-transform: uppercase;
      letter-spacing: 0.04em; color: var(--vscode-descriptionForeground);
    }
    .side-list {
      overflow: auto; flex: 1; padding: 0 6px 8px;
    }
    .side-item {
      width: 100%; text-align: left;
      background: transparent; color: var(--vscode-foreground);
      border: none; border-radius: 3px; padding: 7px 8px; margin-bottom: 2px;
      cursor: pointer;
    }
    .side-item:hover { background: var(--vscode-list-hoverBackground); }
    .side-item .title { display: block; font-size: 12px; font-weight: 600; }
    .side-item .meta {
      display: block; font-size: 11px; color: var(--vscode-descriptionForeground);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .side-empty {
      padding: 8px; font-size: 11px; color: var(--vscode-descriptionForeground);
    }

    .panes {
      display: grid; grid-template-columns: 1fr 1fr; min-height: 0; min-width: 0;
    }
    @media (max-width: 800px) {
      .panes { grid-template-columns: 1fr; grid-template-rows: 1fr 1fr; }
    }
    .pane {
      display: flex; flex-direction: column; min-width: 0; min-height: 0;
      border-right: 1px solid var(--vscode-panel-border, var(--vscode-editorWidget-border));
    }
    .pane:last-child { border-right: none; }
    .pane-header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 12px; font-size: 11px; text-transform: uppercase;
      letter-spacing: 0.04em; color: var(--vscode-descriptionForeground);
      background: var(--vscode-editorGroupHeader-tabsBackground, transparent);
      border-bottom: 1px solid var(--vscode-panel-border, transparent);
    }
    .pane-actions { display: flex; gap: 6px; align-items: center; text-transform: none; letter-spacing: 0; }
    .pane-body { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }

    .drop-overlay {
      display: none; position: absolute; inset: 0; z-index: 5;
      align-items: center; justify-content: center;
      background: color-mix(in srgb, var(--vscode-focusBorder) 18%, transparent);
      border: 2px dashed var(--vscode-focusBorder);
      color: var(--vscode-foreground); font-weight: 600;
    }
    .pane-body.dragover .drop-overlay { display: flex; }

    .tabs {
      display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 8px 0;
      border-bottom: 1px solid var(--vscode-panel-border, transparent);
      background: var(--vscode-editorGroupHeader-tabsBackground, transparent);
    }
    .tab {
      background: transparent; color: var(--vscode-tab-inactiveForeground, var(--vscode-descriptionForeground));
      border: none; border-bottom: 2px solid transparent; border-radius: 0;
      padding: 6px 10px; font-size: 12px;
    }
    .tab.active {
      color: var(--vscode-tab-activeForeground, var(--vscode-foreground));
      border-bottom-color: var(--vscode-focusBorder);
      background: var(--vscode-tab-activeBackground, transparent);
    }

    textarea, pre {
      width: 100%; height: 100%; margin: 0; border: none; resize: none; outline: none;
      padding: 12px;
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      font-family: var(--vscode-editor-font-family, var(--vscode-font-family));
      font-size: var(--vscode-editor-font-size, 13px);
      line-height: 1.5; tab-size: 2; white-space: pre; overflow: auto;
    }
    textarea.has-error {
      outline: 1px solid var(--vscode-inputValidation-errorBorder);
      background: var(--vscode-inputValidation-errorBackground);
    }
    pre.empty {
      color: var(--vscode-descriptionForeground);
      font-style: italic; white-space: pre-wrap;
    }
    .placeholder {
      position: absolute; inset: 12px;
      color: var(--vscode-input-placeholderForeground, var(--vscode-descriptionForeground));
      pointer-events: none;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: var(--vscode-editor-font-size, 13px);
      white-space: pre-wrap; display: none;
    }
    .pane-body.show-placeholder .placeholder { display: block; }
    .pane-body.show-placeholder textarea {
      color: transparent; caret-color: var(--vscode-editor-foreground);
    }
    .output-wrap { flex: 1; min-height: 0; }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="brand">
      <h1>API Studio</h1>
      <span>Interface preview · schemas · validators</span>
    </div>
    <label class="field">Format
      <select id="formatSelect" title="Output format">
        <option value="typescript">TypeScript</option>
        <option value="zod">Zod</option>
        <option value="yup">Yup</option>
        <option value="iots">io-ts</option>
        <option value="validators">Validators</option>
      </select>
    </label>
    <label class="field">Root
      <input id="rootNameInput" type="text" spellcheck="false" placeholder="RootModel" />
    </label>
    <label class="field" title="Infer root name from JSON shape">
      <input id="autoRoot" type="checkbox" /> Auto name
    </label>
    <button type="button" class="secondary" id="btnUndo" title="Undo (Ctrl+Z)" disabled>Undo</button>
    <button type="button" class="secondary" id="btnRedo" title="Redo (Ctrl+Y)" disabled>Redo</button>
    <button type="button" class="secondary" id="btnFormat" title="Format JSON">Format</button>
    <button type="button" class="secondary" id="btnCopy" title="Copy to clipboard" disabled>Copy</button>
    <button type="button" id="btnDownload" title="Export to file" disabled>Export</button>
    <button type="button" class="secondary" id="btnFavorite" title="Save favorite template" disabled>★ Favorite</button>
  </div>
  <div class="status" id="status" role="status"></div>
  <div class="workspace">
    <aside class="sidebar">
      <section class="side-section">
        <div class="side-header">
          <span>History</span>
          <button type="button" class="secondary" id="btnClearHistory" title="Clear history">Clear</button>
        </div>
        <div class="side-list" id="historyList"><div class="side-empty">No history yet.</div></div>
      </section>
      <section class="side-section">
        <div class="side-header"><span>Favorites</span></div>
        <div class="side-list" id="favoritesList"><div class="side-empty">No favorites yet.</div></div>
      </section>
    </aside>
    <div class="panes">
      <section class="pane">
        <div class="pane-header">
          <span>JSON Editor</span>
          <span class="pane-actions"><span id="jsonMeta"></span></span>
        </div>
        <div class="pane-body show-placeholder" id="jsonPane">
          <div class="drop-overlay">Drop JSON file</div>
          <div class="placeholder" id="jsonPlaceholder">Paste JSON, or drag & drop a .json / OpenAPI file…</div>
          <textarea id="jsonInput" spellcheck="false" aria-label="JSON editor"></textarea>
        </div>
      </section>
      <section class="pane">
        <div class="pane-header">
          <span>Interface Preview</span>
          <span class="pane-actions"><span id="tsMeta"></span></span>
        </div>
        <div class="tabs" id="codeTabs" hidden></div>
        <div class="pane-body output-wrap">
          <pre class="empty" id="tsOutput" aria-label="Generated output">Generated code will appear here.</pre>
        </div>
      </section>
    </div>
  </div>
  <script nonce="${nonce}">
    (function () {
      const BOOT = ${bootJson};
      const vscode = acquireVsCodeApi();
      const jsonInput = document.getElementById('jsonInput');
      const jsonPane = document.getElementById('jsonPane');
      const tsOutput = document.getElementById('tsOutput');
      const statusEl = document.getElementById('status');
      const formatSelect = document.getElementById('formatSelect');
      const rootNameInput = document.getElementById('rootNameInput');
      const autoRoot = document.getElementById('autoRoot');
      const btnUndo = document.getElementById('btnUndo');
      const btnRedo = document.getElementById('btnRedo');
      const btnFormat = document.getElementById('btnFormat');
      const btnCopy = document.getElementById('btnCopy');
      const btnDownload = document.getElementById('btnDownload');
      const btnFavorite = document.getElementById('btnFavorite');
      const btnClearHistory = document.getElementById('btnClearHistory');
      const jsonMeta = document.getElementById('jsonMeta');
      const tsMeta = document.getElementById('tsMeta');
      const codeTabs = document.getElementById('codeTabs');
      const historyList = document.getElementById('historyList');
      const favoritesList = document.getElementById('favoritesList');

      let debounceTimer = null;
      let latestCode = '';
      let latestFileName = 'interfaces.ts';
      let latestRootName = '';
      let latestTabs = [];
      let activeTabId = 'all';
      let applyingHistory = false;
      const undoStack = [];
      const redoStack = [];
      const MAX_STACK = 80;
      const LARGE_DEBOUNCE = 700;
      const NORMAL_DEBOUNCE = 280;

      formatSelect.value = BOOT.defaultFormat || 'typescript';
      rootNameInput.value = BOOT.interfaceName || 'RootModel';
      autoRoot.checked = BOOT.autoDetectRootName !== false;
      rootNameInput.disabled = autoRoot.checked;

      function setStatus(message, level) {
        if (!message) {
          statusEl.className = 'status';
          statusEl.textContent = '';
          return;
        }
        statusEl.className = 'status visible ' + level;
        statusEl.textContent = message;
      }

      function updatePlaceholder() {
        if (jsonInput.value.length === 0) {
          jsonPane.classList.add('show-placeholder');
        } else {
          jsonPane.classList.remove('show-placeholder');
        }
      }

      function pushUndoSnapshot() {
        if (applyingHistory) return;
        const snapshot = jsonInput.value;
        if (undoStack.length && undoStack[undoStack.length - 1] === snapshot) return;
        undoStack.push(snapshot);
        if (undoStack.length > MAX_STACK) undoStack.shift();
        redoStack.length = 0;
        syncUndoButtons();
      }

      function syncUndoButtons() {
        btnUndo.disabled = undoStack.length === 0;
        btnRedo.disabled = redoStack.length === 0;
      }

      function applyJson(value, recordUndo) {
        if (recordUndo) pushUndoSnapshot();
        applyingHistory = true;
        jsonInput.value = value;
        applyingHistory = false;
        updatePlaceholder();
        requestGenerate();
      }

      function renderTabs(tabs) {
        latestTabs = tabs || [];
        codeTabs.innerHTML = '';
        if (!latestTabs.length) {
          codeTabs.hidden = true;
          return;
        }
        codeTabs.hidden = false;
        latestTabs.forEach(function (tab) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'tab' + (tab.id === activeTabId ? ' active' : '');
          button.textContent = tab.title;
          button.addEventListener('click', function () {
            activeTabId = tab.id;
            showActiveTab();
            renderTabs(latestTabs);
          });
          codeTabs.appendChild(button);
        });
      }

      function showActiveTab() {
        const tab = latestTabs.find(function (item) { return item.id === activeTabId; })
          || latestTabs[0];
        if (!tab) {
          tsOutput.classList.add('empty');
          tsOutput.textContent = 'Generated code will appear here.';
          return;
        }
        activeTabId = tab.id;
        latestCode = tab.id === 'all'
          ? (latestTabs.find(function (item) { return item.id === 'all'; }) || tab).code
          : tab.code;
        // Keep full code for copy/export from All
        const allTab = latestTabs.find(function (item) { return item.id === 'all'; });
        const fullCode = allTab ? allTab.code : latestCode;
        tsOutput.classList.remove('empty');
        tsOutput.textContent = tab.code;
        const lines = tab.code.split('\\n').length;
        tsMeta.textContent = (latestRootName ? latestRootName + ' · ' : '') + lines + ' lines';
        btnCopy.disabled = !fullCode.trim();
        btnDownload.disabled = !fullCode.trim();
        btnFavorite.disabled = !jsonInput.value.trim();
        tsOutput.dataset.fullCode = fullCode;
      }

      function setOutput(message) {
        const code = message.code || '';
        const error = message.error || null;
        const warning = message.warning || null;
        latestRootName = message.rootName || '';
        latestFileName = message.fileName || 'interfaces.ts';
        latestTabs = message.tabs || [];

        if (latestRootName && autoRoot.checked) {
          rootNameInput.value = latestRootName;
        }

        if (error) {
          jsonInput.classList.add('has-error');
          setStatus(error, 'error');
          tsOutput.classList.add('empty');
          tsOutput.textContent = 'Fix the JSON error to generate preview.';
          tsMeta.textContent = '';
          codeTabs.hidden = true;
          btnCopy.disabled = true;
          btnDownload.disabled = true;
          return;
        }

        jsonInput.classList.remove('has-error');

        if (warning && !code.trim()) {
          setStatus(warning, 'warning');
          tsOutput.classList.add('empty');
          tsOutput.textContent = warning;
          tsMeta.textContent = '';
          codeTabs.hidden = true;
          btnCopy.disabled = true;
          btnDownload.disabled = true;
          return;
        }

        if (warning) setStatus(warning, 'warning');
        else setStatus('', 'info');

        if (!code.trim()) {
          tsOutput.classList.add('empty');
          tsOutput.textContent = 'Generated code will appear here.';
          tsMeta.textContent = '';
          codeTabs.hidden = true;
          btnCopy.disabled = true;
          btnDownload.disabled = true;
          btnFavorite.disabled = !jsonInput.value.trim();
          return;
        }

        if (!latestTabs.some(function (tab) { return tab.id === activeTabId; })) {
          activeTabId = 'all';
        }
        renderTabs(latestTabs);
        showActiveTab();
      }

      function requestGenerate() {
        updatePlaceholder();
        const value = jsonInput.value;
        jsonMeta.textContent = value.trim() ? value.split('\\n').length + ' lines' : '';
        vscode.postMessage({
          type: 'generate',
          json: value,
          format: formatSelect.value,
          rootName: autoRoot.checked ? undefined : rootNameInput.value,
          autoDetectRootName: autoRoot.checked,
        });
      }

      function scheduleGenerate() {
        if (debounceTimer) clearTimeout(debounceTimer);
        const size = jsonInput.value.length;
        const delay = size > 200000 ? LARGE_DEBOUNCE : NORMAL_DEBOUNCE;
        debounceTimer = setTimeout(requestGenerate, delay);
      }

      function getFullCode() {
        return tsOutput.dataset.fullCode || latestCode || '';
      }

      function persistHistory() {
        const code = getFullCode();
        if (!code.trim() || !jsonInput.value.trim()) return;
        vscode.postMessage({
          type: 'saveHistory',
          json: jsonInput.value,
          format: formatSelect.value,
          rootName: rootNameInput.value || latestRootName || 'RootModel',
          code: code,
        });
      }

      function renderSideList(container, entries, emptyText, onClick, onRemove) {
        container.innerHTML = '';
        if (!entries || !entries.length) {
          const empty = document.createElement('div');
          empty.className = 'side-empty';
          empty.textContent = emptyText;
          container.appendChild(empty);
          return;
        }
        entries.forEach(function (entry) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'side-item';
          const title = document.createElement('span');
          title.className = 'title';
          title.textContent = entry.name || entry.rootName || 'Untitled';
          const meta = document.createElement('span');
          meta.className = 'meta';
          meta.textContent = entry.format + (entry.jsonPreview ? ' · ' + entry.jsonPreview : '');
          button.appendChild(title);
          button.appendChild(meta);
          button.addEventListener('click', function () { onClick(entry.id); });
          if (onRemove) {
            button.addEventListener('contextmenu', function (event) {
              event.preventDefault();
              onRemove(entry.id);
            });
          }
          container.appendChild(button);
        });
      }

      jsonInput.addEventListener('beforeinput', function () {
        if (applyingHistory) return;
        const snapshot = jsonInput.value;
        if (!undoStack.length || undoStack[undoStack.length - 1] !== snapshot) {
          undoStack.push(snapshot);
          if (undoStack.length > MAX_STACK) undoStack.shift();
          redoStack.length = 0;
          syncUndoButtons();
        }
      });

      jsonInput.addEventListener('input', function () {
        scheduleGenerate();
        btnFavorite.disabled = !jsonInput.value.trim();
      });

      jsonInput.addEventListener('keydown', function (event) {
        if (event.key === 'Tab') {
          event.preventDefault();
          const start = jsonInput.selectionStart;
          const end = jsonInput.selectionEnd;
          jsonInput.value =
            jsonInput.value.substring(0, start) +
            '  ' +
            jsonInput.value.substring(end);
          jsonInput.selectionStart = jsonInput.selectionEnd = start + 2;
          scheduleGenerate();
        }
        const mod = event.ctrlKey || event.metaKey;
        if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
          event.preventDefault();
          btnUndo.click();
        }
        if (mod && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))) {
          event.preventDefault();
          btnRedo.click();
        }
      });

      autoRoot.addEventListener('change', function () {
        rootNameInput.disabled = autoRoot.checked;
        requestGenerate();
      });
      rootNameInput.addEventListener('change', requestGenerate);
      formatSelect.addEventListener('change', requestGenerate);

      btnUndo.addEventListener('click', function () {
        if (!undoStack.length) return;
        redoStack.push(jsonInput.value);
        const previous = undoStack.pop();
        applyingHistory = true;
        jsonInput.value = previous;
        applyingHistory = false;
        syncUndoButtons();
        updatePlaceholder();
        requestGenerate();
      });

      btnRedo.addEventListener('click', function () {
        if (!redoStack.length) return;
        undoStack.push(jsonInput.value);
        const next = redoStack.pop();
        applyingHistory = true;
        jsonInput.value = next;
        applyingHistory = false;
        syncUndoButtons();
        updatePlaceholder();
        requestGenerate();
      });

      btnFormat.addEventListener('click', function () {
        vscode.postMessage({ type: 'format', json: jsonInput.value });
      });

      btnCopy.addEventListener('click', function () {
        const code = getFullCode();
        if (!code) return;
        vscode.postMessage({ type: 'copy', text: code });
        persistHistory();
      });

      btnDownload.addEventListener('click', function () {
        const code = getFullCode();
        if (!code) return;
        vscode.postMessage({
          type: 'download',
          text: code,
          fileName: latestFileName,
        });
        persistHistory();
      });

      btnFavorite.addEventListener('click', function () {
        if (!jsonInput.value.trim()) return;
        const name = window.prompt(
          'Favorite template name',
          rootNameInput.value || latestRootName || 'Template',
        );
        if (!name) return;
        vscode.postMessage({
          type: 'addFavorite',
          name: name,
          json: jsonInput.value,
          format: formatSelect.value,
          rootName: rootNameInput.value || latestRootName,
        });
      });

      btnClearHistory.addEventListener('click', function () {
        vscode.postMessage({ type: 'clearHistory' });
      });

      // Drag & drop
      ;['dragenter', 'dragover'].forEach(function (type) {
        jsonPane.addEventListener(type, function (event) {
          event.preventDefault();
          jsonPane.classList.add('dragover');
        });
      });
      ;['dragleave', 'drop'].forEach(function (type) {
        jsonPane.addEventListener(type, function (event) {
          event.preventDefault();
          if (type === 'dragleave') jsonPane.classList.remove('dragover');
        });
      });
      jsonPane.addEventListener('drop', function (event) {
        jsonPane.classList.remove('dragover');
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = function () {
            applyJson(String(reader.result || ''), true);
            setStatus('Loaded ' + file.name, 'info');
          };
          reader.readAsText(file);
          return;
        }
        const text = event.dataTransfer && event.dataTransfer.getData('text/plain');
        if (text) applyJson(text, true);
      });

      window.addEventListener('message', function (event) {
        const message = event.data;
        if (!message || !message.type) return;

        if (message.type === 'update') {
          setOutput(message);
          return;
        }
        if (message.type === 'progress') {
          if (message.message) setStatus(message.message, 'info');
          return;
        }
        if (message.type === 'formatted') {
          if (message.error) {
            jsonInput.classList.add('has-error');
            setStatus(message.error, 'error');
            return;
          }
          applyJson(message.json || '', true);
          setStatus('JSON formatted.', 'info');
          return;
        }
        if (message.type === 'setJson') {
          if (message.format) formatSelect.value = message.format;
          if (message.rootName) {
            autoRoot.checked = false;
            rootNameInput.disabled = false;
            rootNameInput.value = message.rootName;
          }
          applyJson(message.json || '', true);
          return;
        }
        if (message.type === 'history') {
          renderSideList(
            historyList,
            message.entries,
            'No history yet.',
            function (id) { vscode.postMessage({ type: 'loadHistory', id: id }); },
          );
          return;
        }
        if (message.type === 'favorites') {
          renderSideList(
            favoritesList,
            message.entries,
            'No favorites yet. Click ★ Favorite to save.',
            function (id) { vscode.postMessage({ type: 'loadFavorite', id: id }); },
            function (id) { vscode.postMessage({ type: 'removeFavorite', id: id }); },
          );
          return;
        }
        if (message.type === 'toast') {
          setStatus(message.message, message.level === 'error' ? 'error' : 'info');
        }
      });

      updatePlaceholder();
      syncUndoButtons();
      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
