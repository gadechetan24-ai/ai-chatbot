(() => {
  const STORAGE_KEYS = {
    apiKey: "gemini_chat_api_key",
    model: "gemini_chat_model",
    systemPrompt: "gemini_chat_system_prompt",
    temperature: "gemini_chat_temperature",
    theme: "gemini_chat_theme",
    rememberKey: "gemini_chat_remember_key",
  };

  const DEFAULT_MODEL = "gemini-flash-latest";
  const DEFAULT_MODELS = [
    "gemini-flash-latest",
    "gemini-pro-latest",
    "gemini-flash-lite-latest",
  ];
  const EXCLUDED_MODEL_PARTS = [
    "embedding",
    "imagen",
    "veo",
    "tts",
    "audio",
    "whisper",
    "robotics",
    "computer-use",
    "deep-research",
    "aqa",
    "bisheng",
    "learnlm",
    "image",
  ];
  const API_BASE = "https://generativelanguage.googleapis.com/v1beta";

  const state = {
    history: [], // [{ role: "user" | "model", text: string }]
    apiKey: "",
    rememberKey: true,
    model: DEFAULT_MODEL,
    systemPrompt: "",
    temperature: 1.0,
    isGenerating: false,
    abortController: null,
  };

  // DOM refs
  const el = {
    modelBadge: document.getElementById("modelBadge"),
    themeBtn: document.getElementById("themeBtn"),
    newChatBtn: document.getElementById("newChatBtn"),
    settingsBtn: document.getElementById("settingsBtn"),
    keyStatusDot: document.getElementById("keyStatusDot"),
    chatContainer: document.getElementById("chatContainer"),
    chatMessages: document.getElementById("chatMessages"),
    welcomeState: document.getElementById("welcomeState"),
    welcomeHint: document.getElementById("welcomeHint"),
    welcomeActions: document.getElementById("welcomeActions"),
    setupKeyBtn: document.getElementById("setupKeyBtn"),
    chatForm: document.getElementById("chatForm"),
    promptInput: document.getElementById("promptInput"),
    sendBtn: document.getElementById("sendBtn"),
    stopBtn: document.getElementById("stopBtn"),
    settingsModal: document.getElementById("settingsModal"),
    settingsForm: document.getElementById("settingsForm"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    cancelSettingsBtn: document.getElementById("cancelSettingsBtn"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    toggleKeyVisibility: document.getElementById("toggleKeyVisibility"),
    rememberKeyInput: document.getElementById("rememberKeyInput"),
    modelSelect: document.getElementById("modelSelect"),
    refreshModelsBtn: document.getElementById("refreshModelsBtn"),
    modelStatus: document.getElementById("modelStatus"),
    systemPromptInput: document.getElementById("systemPromptInput"),
    temperatureInput: document.getElementById("temperatureInput"),
    temperatureValue: document.getElementById("temperatureValue"),
    clearKeyBtn: document.getElementById("clearKeyBtn"),
  };

  // --- Storage & settings ---
  function loadSettings() {
    const remembered = localStorage.getItem(STORAGE_KEYS.rememberKey);
    state.rememberKey = remembered === null ? true : remembered === "true";

    state.apiKey =
      localStorage.getItem(STORAGE_KEYS.apiKey) ||
      sessionStorage.getItem(STORAGE_KEYS.apiKey) ||
      "";
    state.model = localStorage.getItem(STORAGE_KEYS.model) || DEFAULT_MODEL;
    state.systemPrompt = localStorage.getItem(STORAGE_KEYS.systemPrompt) || "";
    const savedTemp = parseFloat(localStorage.getItem(STORAGE_KEYS.temperature));
    state.temperature = Number.isFinite(savedTemp) ? savedTemp : 1.0;

    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(savedTheme || (prefersDark ? "dark" : "light"));

    ensureModelOption(state.model);
    updateStatusUI();

    if (state.apiKey) {
      syncModelsSilently(state.apiKey);
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.rememberKey, String(state.rememberKey));
    localStorage.removeItem(STORAGE_KEYS.apiKey);
    sessionStorage.removeItem(STORAGE_KEYS.apiKey);

    if (state.apiKey) {
      if (state.rememberKey) {
        localStorage.setItem(STORAGE_KEYS.apiKey, state.apiKey);
      } else {
        sessionStorage.setItem(STORAGE_KEYS.apiKey, state.apiKey);
      }
    }

    localStorage.setItem(STORAGE_KEYS.model, state.model);
    localStorage.setItem(STORAGE_KEYS.systemPrompt, state.systemPrompt);
    localStorage.setItem(STORAGE_KEYS.temperature, String(state.temperature));
    updateStatusUI();
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }

  function updateStatusUI() {
    const hasKey = Boolean(state.apiKey.trim());
    el.keyStatusDot.classList.toggle("ready", hasKey);
    el.keyStatusDot.title = hasKey ? "API key configured" : "API key not set";
    el.modelBadge.textContent = state.model;
    el.welcomeActions.hidden = hasKey;
    el.welcomeHint.innerHTML = hasKey
      ? "Powered by <strong>" +
        escapeHtml(state.model) +
        "</strong>. Pick a prompt below or type your own message."
      : "Add your free Gemini API key in <strong>Settings</strong> to start chatting. Your key stays only in your browser.";
  }

  function ensureModelOption(modelId) {
    const exists = Array.from(el.modelSelect.options).some(
      (opt) => opt.value === modelId
    );
    if (!exists && modelId) {
      const option = document.createElement("option");
      option.value = modelId;
      option.textContent = modelId;
      el.modelSelect.prepend(option);
    }
    el.modelSelect.value = modelId;
  }

  // --- Settings modal ---
  function openSettings() {
    el.apiKeyInput.value = state.apiKey;
    el.apiKeyInput.type = "password";
    el.toggleKeyVisibility.textContent = "Show";
    el.rememberKeyInput.checked = state.rememberKey;
    ensureModelOption(state.model);
    el.systemPromptInput.value = state.systemPrompt;
    el.temperatureInput.value = String(state.temperature);
    el.temperatureValue.textContent = state.temperature.toFixed(1);
    el.modelStatus.textContent = "";
    el.settingsModal.hidden = false;
    el.apiKeyInput.focus();
  }

  function closeSettings() {
    el.settingsModal.hidden = true;
    el.promptInput.focus();
  }

  function populateModelSelect(models, preferredModel) {
    el.modelSelect.innerHTML = "";
    for (const id of models) {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id === DEFAULT_MODEL ? `${id} (Recommended)` : id;
      el.modelSelect.appendChild(opt);
    }
    const chosen = models.includes(preferredModel) ? preferredModel : models[0];
    el.modelSelect.value = chosen;
    return chosen;
  }

  function pickFallbackModel(models, excludeModel) {
    const candidates = models.filter((id) => id !== excludeModel);
    if (!candidates.length) return null;
    return (
      candidates.find((id) => id === DEFAULT_MODEL) ||
      candidates.find((id) => id.includes("flash") && !id.includes("preview") && !id.includes("lite")) ||
      candidates.find((id) => id.includes("flash") && !id.includes("preview")) ||
      candidates.find((id) => !id.includes("preview")) ||
      candidates[0]
    );
  }

  async function fetchAvailableModels(key) {
    const res = await fetch(`${API_BASE}/models?key=${encodeURIComponent(key)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `HTTP ${res.status}`);
    }

    const models = (data.models || [])
      .filter((m) => {
        if (
          !Array.isArray(m.supportedGenerationMethods) ||
          !m.supportedGenerationMethods.includes("generateContent") ||
          typeof m.name !== "string"
        ) {
          return false;
        }
        const id = m.name.replace(/^models\//, "").toLowerCase();
        if (!id.includes("gemini")) return false;
        return !EXCLUDED_MODEL_PARTS.some((part) => id.includes(part));
      })
      .map((m) => m.name.replace(/^models\//, ""));

    if (!models.length) {
      throw new Error("No Gemini text models returned for this key.");
    }

    models.sort((a, b) => {
      if (a === DEFAULT_MODEL) return -1;
      if (b === DEFAULT_MODEL) return 1;
      const aLatest = a.endsWith("-latest") ? 0 : 1;
      const bLatest = b.endsWith("-latest") ? 0 : 1;
      if (aLatest !== bLatest) return aLatest - bLatest;
      const aPreview = a.includes("preview") ? 1 : 0;
      const bPreview = b.includes("preview") ? 1 : 0;
      if (aPreview !== bPreview) return aPreview - bPreview;
      const aFlash = a.includes("flash") ? 0 : 1;
      const bFlash = b.includes("flash") ? 0 : 1;
      if (aFlash !== bFlash) return aFlash - bFlash;
      return b.localeCompare(a);
    });

    return models;
  }

  async function syncModelsSilently(key) {
    try {
      const models = await fetchAvailableModels(key);
      const nextModel = models.includes(state.model)
        ? state.model
        : pickFallbackModel(models, "");
      populateModelSelect(models, nextModel);
      if (nextModel && nextModel !== state.model) {
        state.model = nextModel;
        localStorage.setItem(STORAGE_KEYS.model, state.model);
        updateStatusUI();
      }
    } catch {
      // Silent background sync; errors will surface on explicit refresh or chat send
    }
  }

  async function refreshAvailableModels() {
    const key = el.apiKeyInput.value.trim() || state.apiKey.trim();
    if (!key) {
      el.modelStatus.textContent = "Paste your API key above first.";
      return;
    }

    el.refreshModelsBtn.disabled = true;
    el.modelStatus.textContent = "Fetching models from Google Gemini...";

    try {
      const models = await fetchAvailableModels(key);
      const chosen = populateModelSelect(models, el.modelSelect.value);
      el.modelStatus.textContent = `Loaded ${models.length} available models. Selected: ${chosen}`;
    } catch (err) {
      el.modelStatus.textContent = `Could not load models: ${err.message}`;
    } finally {
      el.refreshModelsBtn.disabled = false;
    }
  }

  // --- Safe Markdown renderer (XSS-safe: escapes HTML first) ---
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderInline(text) {
    // Store inline code spans before formatting so markdown inside code isn't touched
    const codeTokens = [];
    let out = text.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    out = escapeHtml(out);

    // Links: only allow http(s) URLs
    out = out.replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      (_, label, url) =>
        `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );

    // Bold and italic
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^\*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

    // Restore inline code
    out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)]);
    return out;
  }

  function renderMarkdown(raw) {
    const text = String(raw || "").replace(/\r\n/g, "\n");
    const blocks = [];
    const fenceRegex = /```([\w-]*)\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = fenceRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        blocks.push({ type: "text", content: text.slice(lastIndex, match.index) });
      }
      blocks.push({ type: "code", lang: match[1] || "code", content: match[2] });
      lastIndex = fenceRegex.lastIndex;
    }
    if (lastIndex < text.length) {
      blocks.push({ type: "text", content: text.slice(lastIndex) });
    }

    return blocks
      .map((block) => {
        if (block.type === "code") {
          const code = block.content.replace(/\n$/, "");
          return `<div class="code-block">
            <div class="code-block-header">
              <span>${escapeHtml(block.lang)}</span>
              <button class="copy-code-btn" type="button">Copy</button>
            </div>
            <pre><code>${escapeHtml(code)}</code></pre>
          </div>`;
        }
        return renderTextBlock(block.content);
      })
      .join("");
  }

  function renderTextBlock(chunk) {
    const lines = chunk.split("\n");
    const html = [];
    let listType = null;
    let paragraph = [];

    const flushParagraph = () => {
      if (paragraph.length) {
        html.push(`<p>${paragraph.map(renderInline).join("<br>")}</p>`);
        paragraph = [];
      }
    };

    const closeList = () => {
      if (listType) {
        html.push(`</${listType}>`);
        listType = null;
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushParagraph();
        closeList();
        continue;
      }

      const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (heading) {
        flushParagraph();
        closeList();
        const level = heading[1].length;
        html.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
        continue;
      }

      const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
      if (ulMatch) {
        flushParagraph();
        if (listType !== "ul") {
          closeList();
          html.push("<ul>");
          listType = "ul";
        }
        html.push(`<li>${renderInline(ulMatch[1])}</li>`);
        continue;
      }

      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        flushParagraph();
        if (listType !== "ol") {
          closeList();
          html.push("<ol>");
          listType = "ol";
        }
        html.push(`<li>${renderInline(olMatch[1])}</li>`);
        continue;
      }

      closeList();
      paragraph.push(line);
    }

    flushParagraph();
    closeList();
    return html.join("");
  }

  // --- UI rendering ---
  function scrollToBottom() {
    el.chatContainer.scrollTop = el.chatContainer.scrollHeight;
  }

  function createAssistantAvatar() {
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" fill="currentColor" />
    </svg>`;
    return avatar;
  }

  function appendUserMessage(text) {
    el.welcomeState.hidden = true;
    const row = document.createElement("div");
    row.className = "message user";
    const wrap = document.createElement("div");
    wrap.className = "bubble-wrap";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    wrap.appendChild(bubble);
    row.appendChild(wrap);
    el.chatMessages.appendChild(row);
    scrollToBottom();
  }

  function createAssistantMessage() {
    el.welcomeState.hidden = true;
    const row = document.createElement("div");
    row.className = "message assistant";
    const wrap = document.createElement("div");
    wrap.className = "bubble-wrap";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = `<div class="typing" aria-label="Thinking"><span></span><span></span><span></span></div>`;

    const actions = document.createElement("div");
    actions.className = "message-actions";
    actions.hidden = true;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "msg-action-btn";
    copyBtn.textContent = "Copy";
    actions.appendChild(copyBtn);

    wrap.appendChild(bubble);
    wrap.appendChild(actions);
    row.appendChild(createAssistantAvatar());
    row.appendChild(wrap);
    el.chatMessages.appendChild(row);
    scrollToBottom();

    return { row, bubble, actions, copyBtn };
  }

  function appendErrorMessage(message, { showSettingsButton = false } = {}) {
    el.welcomeState.hidden = true;
    const row = document.createElement("div");
    row.className = "message assistant error";
    const wrap = document.createElement("div");
    wrap.className = "bubble-wrap";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = message;

    wrap.appendChild(bubble);

    if (showSettingsButton) {
      const actions = document.createElement("div");
      actions.className = "message-actions";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary btn-sm";
      btn.textContent = "Open Settings";
      btn.addEventListener("click", openSettings);
      actions.appendChild(btn);
      wrap.appendChild(actions);
    }

    row.appendChild(createAssistantAvatar());
    row.appendChild(wrap);
    el.chatMessages.appendChild(row);
    scrollToBottom();
  }

  function setGenerating(isGenerating) {
    state.isGenerating = isGenerating;
    el.sendBtn.hidden = isGenerating;
    el.stopBtn.hidden = !isGenerating;
    el.promptInput.disabled = isGenerating;
    if (!isGenerating) {
      el.promptInput.focus();
    }
  }

  function autoResizeInput() {
    el.promptInput.style.height = "auto";
    el.promptInput.style.height = `${Math.min(el.promptInput.scrollHeight, 180)}px`;
  }

  function clearChat() {
    if (state.abortController) {
      state.abortController.abort();
      state.abortController = null;
    }
    setGenerating(false);
    state.history = [];
    Array.from(el.chatMessages.children).forEach((child) => {
      if (child !== el.welcomeState) child.remove();
    });
    el.welcomeState.hidden = false;
    el.promptInput.value = "";
    autoResizeInput();
    el.promptInput.focus();
  }

  // --- Gemini API call (streaming SSE with clean error handling) ---
  function buildPayload() {
    const payload = {
      contents: state.history.map((msg) => ({
        role: msg.role,
        parts: [{ text: msg.text }],
      })),
      generationConfig: {
        temperature: state.temperature,
      },
    };
    if (state.systemPrompt.trim()) {
      payload.systemInstruction = {
        parts: [{ text: state.systemPrompt.trim() }],
      };
    }
    return payload;
  }

  function extractTextFromCandidate(data) {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return "";
    return parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("");
  }

  function formatApiError(status, message) {
    if (status === 400 && /api key/i.test(message)) {
      return {
        text: "Your Gemini API key appears invalid. Please check it in Settings.",
        openSettings: true,
      };
    }
    if (status === 403) {
      return {
        text: `Access denied: ${message || "Check your API key permissions or domain restrictions."}`,
        openSettings: true,
      };
    }
    if (status === 404) {
      return {
        text: `Model "${state.model}" was not found. Open Settings and click "Refresh available models" to pick a supported model.`,
        openSettings: true,
      };
    }
    if (status === 429) {
      return {
        text: "Rate limit or quota reached. Please wait a moment and try again.",
        openSettings: false,
      };
    }
    return {
      text: `Gemini API error (${status}): ${message || "Something went wrong."}`,
      openSettings: false,
    };
  }

  async function sendMessage(rawText) {
    const prompt = rawText.trim();
    if (!prompt || state.isGenerating) return;

    if (!state.apiKey.trim()) {
      openSettings();
      return;
    }

    el.promptInput.value = "";
    autoResizeInput();
    appendUserMessage(prompt);
    state.history.push({ role: "user", text: prompt });

    const assistantUI = createAssistantMessage();
    const controller = new AbortController();
    state.abortController = controller;
    setGenerating(true);

    let fullText = "";

    try {
      const sendStreamRequest = (modelId) => {
        const url = `${API_BASE}/models/${encodeURIComponent(
          modelId
        )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(state.apiKey)}`;
        return fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload()),
          signal: controller.signal,
        });
      };

      let response = await sendStreamRequest(state.model);

      // If the configured model was retired/unavailable (404), auto-select a supported model and retry once
      if (response.status === 404) {
        try {
          const models = await fetchAvailableModels(state.apiKey);
          const fallback = pickFallbackModel(models, state.model);
          if (fallback) {
            state.model = fallback;
            populateModelSelect(models, fallback);
            localStorage.setItem(STORAGE_KEYS.model, state.model);
            updateStatusUI();
            response = await sendStreamRequest(state.model);
          }
        } catch {
          // Fall through to standard error reporting below
        }
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const formatted = formatApiError(
          response.status,
          errData?.error?.message || response.statusText
        );
        // Remove the failed user turn so retrying starts cleanly
        state.history.pop();
        assistantUI.row.remove();
        appendErrorMessage(formatted.text, {
          showSettingsButton: formatted.openSettings,
        });
        return;
      }

      if (!response.body) {
        throw new Error("Streaming response is not supported by this browser.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      const processSseEvent = (event) => {
        for (const line of event.split(/\r?\n/)) {
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const chunk = extractTextFromCandidate(parsed);
            if (chunk) {
              fullText += chunk;
              assistantUI.bubble.innerHTML = renderMarkdown(fullText);
              scrollToBottom();
            } else if (parsed?.promptFeedback?.blockReason) {
              throw new Error(
                `Response blocked (${parsed.promptFeedback.blockReason}).`
              );
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message.startsWith("Response blocked")) {
              throw parseErr;
            }
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";

        for (const event of events) {
          processSseEvent(event);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processSseEvent(buffer);
      }

      if (!fullText) {
        throw new Error("No text was returned. Try rephrasing your prompt.");
      }

      state.history.push({ role: "model", text: fullText });
      assistantUI.bubble.innerHTML = renderMarkdown(fullText);
      assistantUI.actions.hidden = false;
      assistantUI.copyBtn.addEventListener("click", () =>
        copyText(fullText, assistantUI.copyBtn)
      );
    } catch (err) {
      if (err.name === "AbortError") {
        if (fullText) {
          state.history.push({ role: "model", text: fullText });
          assistantUI.actions.hidden = false;
          assistantUI.copyBtn.addEventListener("click", () =>
            copyText(fullText, assistantUI.copyBtn)
          );
        } else {
          state.history.pop();
          assistantUI.row.remove();
        }
      } else {
        state.history.pop();
        assistantUI.row.remove();
        appendErrorMessage(
          err?.message || "Network error. Check your internet connection."
        );
      }
    } finally {
      state.abortController = null;
      setGenerating(false);
    }
  }

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      const prev = button.textContent;
      button.textContent = "Copied!";
      setTimeout(() => {
        button.textContent = prev;
      }, 1500);
    } catch {
      button.textContent = "Failed";
    }
  }

  // --- Event listeners ---
  el.themeBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  el.newChatBtn.addEventListener("click", clearChat);
  el.settingsBtn.addEventListener("click", openSettings);
  el.setupKeyBtn.addEventListener("click", openSettings);
  el.closeSettingsBtn.addEventListener("click", closeSettings);
  el.cancelSettingsBtn.addEventListener("click", closeSettings);

  el.settingsModal.addEventListener("click", (e) => {
    if (e.target === el.settingsModal) closeSettings();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.settingsModal.hidden) {
      closeSettings();
    }
  });

  el.toggleKeyVisibility.addEventListener("click", () => {
    const isHidden = el.apiKeyInput.type === "password";
    el.apiKeyInput.type = isHidden ? "text" : "password";
    el.toggleKeyVisibility.textContent = isHidden ? "Hide" : "Show";
  });

  el.temperatureInput.addEventListener("input", () => {
    el.temperatureValue.textContent = parseFloat(
      el.temperatureInput.value
    ).toFixed(1);
  });

  el.refreshModelsBtn.addEventListener("click", refreshAvailableModels);

  el.clearKeyBtn.addEventListener("click", () => {
    state.apiKey = "";
    el.apiKeyInput.value = "";
    saveSettings();
    el.modelStatus.textContent = "API key cleared.";
  });

  el.settingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.apiKey = el.apiKeyInput.value.trim();
    state.rememberKey = el.rememberKeyInput.checked;
    state.model = el.modelSelect.value || DEFAULT_MODEL;
    state.systemPrompt = el.systemPromptInput.value;
    state.temperature = parseFloat(el.temperatureInput.value);
    saveSettings();
    closeSettings();
    if (state.apiKey) {
      syncModelsSilently(state.apiKey);
    }
  });

  el.chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(el.promptInput.value);
  });

  el.promptInput.addEventListener("input", autoResizeInput);
  el.promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(el.promptInput.value);
    }
  });

  el.stopBtn.addEventListener("click", () => {
    if (state.abortController) {
      state.abortController.abort();
    }
  });

  // Delegate clicks for suggestion chips and code block copy buttons
  el.chatMessages.addEventListener("click", (e) => {
    const chip = e.target.closest(".suggestion-chip");
    if (chip && chip.dataset.prompt) {
      sendMessage(chip.dataset.prompt);
      return;
    }

    const codeCopyBtn = e.target.closest(".copy-code-btn");
    if (codeCopyBtn) {
      const codeEl = codeCopyBtn.closest(".code-block")?.querySelector("code");
      if (codeEl) copyText(codeEl.textContent, codeCopyBtn);
    }
  });

  // Seed default model options in case user has none saved
  for (const id of DEFAULT_MODELS) {
    ensureModelOption(id);
  }

  loadSettings();
})();
