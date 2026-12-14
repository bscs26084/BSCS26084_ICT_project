(() => {
  const chatMessages = document.getElementById("chat-messages");
  const chatForm = document.getElementById("chat-form");
  const messageInput = document.getElementById("message-input");
  const sendBtn = document.getElementById("send-btn");
  const newChatBtn = document.getElementById("new-chat-btn");

  const WELCOME_MESSAGE =
    "Welcome to **Deep Learning Assistant**. Ask me anything about neural networks, backpropagation, architectures, or optimization and I'll walk you through it clearly.";

  let sessionId = createSessionId();
  let isSending = false;
  let activeController = null;
  let chatEpoch = 0;

  function createSessionId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return "session-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function formatTime(date = new Date()) {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return hours + ":" + minutes;
  }

  function scrollToBottom() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function autoResizeInput() {
    messageInput.style.height = "auto";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + "px";
  }

  function updateSendState() {
    sendBtn.disabled = isSending || messageInput.value.trim().length === 0;
  }

  function appendFormattedInline(parent, text) {
    const tokenPattern = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenPattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const token = match[0];
      if ((token.startsWith("**") && token.endsWith("**")) || (token.startsWith("__") && token.endsWith("__"))) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith("`") && token.endsWith("`")) {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      }

      lastIndex = tokenPattern.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function buildFormattedContent(rawText) {
    const container = document.createElement("div");
    container.className = "message-content";

    const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
    if (!normalized) {
      const p = document.createElement("p");
      p.textContent = "No response received.";
      container.appendChild(p);
      return container;
    }

    const lines = normalized.split("\n");
    let i = 0;

    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        i += 1;
        continue;
      }

      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = Math.min(headingMatch[1].length + 1, 4);
        const heading = document.createElement("h" + level);
        appendFormattedInline(heading, headingMatch[2]);
        container.appendChild(heading);
        i += 1;
        continue;
      }

      if (/^[-*\u2022]\s+/.test(trimmed)) {
        const ul = document.createElement("ul");
        while (i < lines.length) {
          const bulletMatch = lines[i].trim().match(/^[-*\u2022]\s+(.+)$/);
          if (!bulletMatch) break;

          const li = document.createElement("li");
          appendFormattedInline(li, bulletMatch[1]);
          ul.appendChild(li);
          i += 1;
        }
        container.appendChild(ul);
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const ol = document.createElement("ol");
        while (i < lines.length) {
          const orderedMatch = lines[i].trim().match(/^\d+\.\s+(.+)$/);
          if (!orderedMatch) break;

          const li = document.createElement("li");
          appendFormattedInline(li, orderedMatch[1]);
          ol.appendChild(li);
          i += 1;
        }
        container.appendChild(ol);
        continue;
      }

      const paragraphLines = [];
      while (i < lines.length) {
        const current = lines[i].trim();
        if (
          !current ||
          /^(#{1,4})\s+/.test(current) ||
          /^[-*\u2022]\s+/.test(current) ||
          /^\d+\.\s+/.test(current)
        ) {
          break;
        }
        paragraphLines.push(current);
        i += 1;
      }

      if (paragraphLines.length > 0) {
        const p = document.createElement("p");
        paragraphLines.forEach((pLine, index) => {
          if (index > 0) {
            p.appendChild(document.createElement("br"));
          }
          appendFormattedInline(p, pLine);
        });
        container.appendChild(p);
      }
    }

    return container;
  }

  function createBotMessage(contentNode, timestampLabel) {
    const row = document.createElement("article");
    row.className = "message-row bot";

    const badge = document.createElement("div");
    badge.className = "ai-badge";
    badge.textContent = "AI";
    badge.setAttribute("aria-hidden", "true");

    const stack = document.createElement("div");
    stack.className = "message-stack";

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.appendChild(contentNode);

    const timestamp = document.createElement("div");
    timestamp.className = "message-timestamp";
    timestamp.textContent = timestampLabel;

    stack.appendChild(bubble);
    stack.appendChild(timestamp);
    row.appendChild(badge);
    row.appendChild(stack);

    chatMessages.appendChild(row);
    scrollToBottom();
    return { row, bubble, timestamp };
  }

  function addUserMessage(text) {
    const row = document.createElement("article");
    row.className = "message-row user";

    const stack = document.createElement("div");
    stack.className = "message-stack";

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.textContent = text;

    const timestamp = document.createElement("div");
    timestamp.className = "message-timestamp";
    timestamp.textContent = "You \u00b7 " + formatTime();

    stack.appendChild(bubble);
    stack.appendChild(timestamp);
    row.appendChild(stack);

    chatMessages.appendChild(row);
    scrollToBottom();
  }

  function createTypingIndicator() {
    const indicator = document.createElement("div");
    indicator.className = "typing-indicator";
    indicator.setAttribute("aria-label", "Assistant is typing");

    for (let i = 0; i < 3; i += 1) {
      indicator.appendChild(document.createElement("span"));
    }

    return indicator;
  }

  function renderWelcomeMessage() {
    const content = buildFormattedContent(WELCOME_MESSAGE);
    createBotMessage(content, "Assistant \u00b7 " + formatTime());
  }

  async function sendMessage(rawText) {
    const message = rawText.trim();
    if (!message || isSending) return;

    const requestEpoch = chatEpoch;
    const requestSessionId = sessionId;

    isSending = true;
    addUserMessage(message);

    messageInput.value = "";
    autoResizeInput();
    updateSendState();

    const { row: botRow, bubble: botBubble, timestamp: botTimestamp } = createBotMessage(
      createTypingIndicator(),
      "Assistant \u00b7 typing..."
    );

    activeController = new AbortController();

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message, session_id: requestSessionId }),
        signal: activeController.signal
      });

      if (!response.ok) {
        throw new Error("Server error " + response.status);
      }

      const data = await response.json();
      if (requestEpoch !== chatEpoch) return;

      botBubble.innerHTML = "";
      botBubble.appendChild(buildFormattedContent(data.answer));
      botTimestamp.textContent = "Assistant \u00b7 " + formatTime();
    } catch (error) {
      if (error.name === "AbortError" || requestEpoch !== chatEpoch) {
        return;
      }
      botRow.classList.add("is-error");
      botBubble.textContent = "Error: " + error.message;
      botTimestamp.textContent = "Assistant \u00b7 " + formatTime();
    } finally {
      if (requestEpoch === chatEpoch) {
        activeController = null;
        isSending = false;
        updateSendState();
        scrollToBottom();
        messageInput.focus();
      }
    }
  }

  function resetChat() {
    chatEpoch += 1;
    if (activeController) {
      activeController.abort();
      activeController = null;
    }

    sessionId = createSessionId();
    isSending = false;
    chatMessages.innerHTML = "";
    renderWelcomeMessage();
    updateSendState();
    messageInput.focus();
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(messageInput.value);
  });

  messageInput.addEventListener("input", () => {
    autoResizeInput();
    updateSendState();
  });

  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendMessage(messageInput.value);
    }
  });

  newChatBtn.addEventListener("click", resetChat);

  renderWelcomeMessage();
  updateSendState();
  messageInput.focus();
})();
