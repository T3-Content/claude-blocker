export {};

interface AgentStats {
  sessions: number;
  working: number;
  waitingForInput: number;
}

interface PopupState {
  blocked: boolean;
  serverConnected: boolean;
  claude: AgentStats;
  opencode: AgentStats;
  bypassActive: boolean;
}

const statusDot = document.getElementById("status-dot") as HTMLElement;
const statusText = document.getElementById("status-text") as HTMLElement;
const blockBadge = document.getElementById("block-badge") as HTMLElement;
const blockStatus = document.getElementById("block-status") as HTMLElement;
const settingsBtn = document.getElementById("settings-btn") as HTMLButtonElement;

// Agent elements
const claudeDot = document.getElementById("claude-dot") as HTMLElement;
const claudeStatus = document.getElementById("claude-status") as HTMLElement;
const opencodeDot = document.getElementById("opencode-dot") as HTMLElement;
const opencodeStatus = document.getElementById("opencode-status") as HTMLElement;

function updateAgentStatus(
  dot: HTMLElement,
  status: HTMLElement,
  data: AgentStats
): void {
  if (data.working > 0) {
    dot.className = "agent-dot working";
    status.textContent = `Working (${data.sessions})`;
  } else if (data.waitingForInput > 0) {
    dot.className = "agent-dot waiting";
    status.textContent = `Waiting (${data.sessions})`;
  } else if (data.sessions > 0) {
    dot.className = "agent-dot idle";
    status.textContent = `Idle (${data.sessions})`;
  } else {
    dot.className = "agent-dot offline";
    status.textContent = "No sessions";
  }
}

function updateUI(state: PopupState): void {
  // Overall status indicator
  if (!state.serverConnected) {
    statusDot.className = "status-dot disconnected";
    statusText.textContent = "Offline";
  } else {
    const anyWorking = state.claude.working > 0 || state.opencode.working > 0;
    const anyWaiting = state.claude.waitingForInput > 0 || state.opencode.waitingForInput > 0;
    
    if (anyWorking) {
      statusDot.className = "status-dot working";
      statusText.textContent = "Working";
    } else if (anyWaiting) {
      statusDot.className = "status-dot waiting";
      statusText.textContent = "Waiting";
    } else {
      statusDot.className = "status-dot connected";
      statusText.textContent = "Connected";
    }
  }

  // Per-agent status
  updateAgentStatus(claudeDot, claudeStatus, state.claude);
  updateAgentStatus(opencodeDot, opencodeStatus, state.opencode);

  // Block badge
  if (state.bypassActive) {
    blockBadge.className = "block-badge bypass";
    blockStatus.textContent = "Bypass";
  } else if (state.blocked) {
    blockBadge.className = "block-badge blocked";
    blockStatus.textContent = "Blocked";
  } else {
    blockBadge.className = "block-badge open";
    blockStatus.textContent = "Open";
  }
}

function refreshState(): void {
  chrome.runtime.sendMessage({ type: "GET_STATE" }, (state: PopupState) => {
    if (state) {
      updateUI(state);
    }
  });
}

settingsBtn.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "STATE") {
    updateUI(message);
  }
});

refreshState();
setInterval(refreshState, 5000);
