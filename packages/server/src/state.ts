import type { Session, HookPayload, ServerMessage, AgentStats, AgentSource } from "./types.js";
import { SESSION_TIMEOUT_MS, USER_INPUT_TOOLS, OPENCODE_WAITING_EVENTS } from "./types.js";

type StateChangeCallback = (message: ServerMessage) => void;

class SessionState {
  private sessions: Map<string, Session> = new Map();
  private listeners: Set<StateChangeCallback> = new Set();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Start cleanup interval for stale sessions
    this.cleanupInterval = setInterval(() => {
      this.cleanupStaleSessions();
    }, 30_000); // Check every 30 seconds
  }

  subscribe(callback: StateChangeCallback): () => void {
    this.listeners.add(callback);
    // Immediately send current state to new subscriber
    callback(this.getStateMessage());
    return () => this.listeners.delete(callback);
  }

  private broadcast(): void {
    const message = this.getStateMessage();
    for (const listener of this.listeners) {
      listener(message);
    }
  }

  private getAgentStats(source: AgentSource): AgentStats {
    const sessions = Array.from(this.sessions.values()).filter(s => s.source === source);
    return {
      sessions: sessions.length,
      working: sessions.filter(s => s.status === "working").length,
      waitingForInput: sessions.filter(s => s.status === "waiting_for_input").length,
    };
  }

  private getStateMessage(): ServerMessage {
    const claude = this.getAgentStats("claude");
    const opencode = this.getAgentStats("opencode");

    // Block only if NEITHER agent is active (working or waiting for input)
    const claudeActive = claude.working > 0 || claude.waitingForInput > 0;
    const opencodeActive = opencode.working > 0 || opencode.waitingForInput > 0;

    return {
      type: "state",
      blocked: !claudeActive && !opencodeActive,
      claude,
      opencode,
    };
  }

  handleHook(payload: HookPayload): void {
    // Determine source - default to "claude" for backwards compatibility
    const source: AgentSource = payload.source || "claude";

    if (source === "opencode") {
      this.handleOpenCodeEvent(payload);
    } else {
      this.handleClaudeEvent(payload);
    }

    this.broadcast();
  }

  private handleClaudeEvent(payload: HookPayload): void {
    const { session_id, hook_event_name } = payload;

    switch (hook_event_name) {
      case "SessionStart":
        this.sessions.set(session_id, {
          id: session_id,
          source: "claude",
          status: "idle",
          lastActivity: new Date(),
          cwd: payload.cwd,
        });
        console.log("Claude Code session connected");
        break;

      case "SessionEnd":
        this.sessions.delete(session_id);
        console.log("Claude Code session disconnected");
        break;

      case "UserPromptSubmit":
        this.ensureSession(session_id, "claude", payload.cwd);
        const promptSession = this.sessions.get(session_id)!;
        promptSession.status = "working";
        promptSession.waitingForInputSince = undefined;
        promptSession.lastActivity = new Date();
        break;

      case "PreToolUse":
        this.ensureSession(session_id, "claude", payload.cwd);
        const toolSession = this.sessions.get(session_id)!;
        // Check if this is a user input tool
        if (payload.tool_name && USER_INPUT_TOOLS.includes(payload.tool_name)) {
          toolSession.status = "waiting_for_input";
          toolSession.waitingForInputSince = new Date();
        } else if (toolSession.status === "waiting_for_input") {
          // If waiting for input, only reset after 500ms (to ignore immediate tool calls like Edit)
          const elapsed = Date.now() - (toolSession.waitingForInputSince?.getTime() ?? 0);
          if (elapsed > 500) {
            toolSession.status = "working";
            toolSession.waitingForInputSince = undefined;
          }
        } else {
          toolSession.status = "working";
        }
        toolSession.lastActivity = new Date();
        break;

      case "Stop":
        this.ensureSession(session_id, "claude", payload.cwd);
        const idleSession = this.sessions.get(session_id)!;
        if (idleSession.status === "waiting_for_input") {
          // If waiting for input, only reset after 500ms (to ignore immediate Stop after AskUserQuestion)
          const elapsed = Date.now() - (idleSession.waitingForInputSince?.getTime() ?? 0);
          if (elapsed > 500) {
            idleSession.status = "idle";
            idleSession.waitingForInputSince = undefined;
          }
        } else {
          idleSession.status = "idle";
        }
        idleSession.lastActivity = new Date();
        break;
    }
  }

  private handleOpenCodeEvent(payload: HookPayload): void {
    const { session_id, hook_event_name, status } = payload;

    switch (hook_event_name) {
      case "session.created":
        this.sessions.set(session_id, {
          id: session_id,
          source: "opencode",
          status: "idle",
          lastActivity: new Date(),
          cwd: payload.cwd,
        });
        console.log("OpenCode session connected");
        break;

      case "session.deleted":
        this.sessions.delete(session_id);
        console.log("OpenCode session disconnected");
        break;

      case "session.status":
        this.ensureSession(session_id, "opencode", payload.cwd);
        const statusSession = this.sessions.get(session_id)!;
        // Map OpenCode status to our internal status
        if (status === "running" || status === "busy" || status === "working") {
          statusSession.status = "working";
          statusSession.waitingForInputSince = undefined;
        } else if (status === "idle" || status === "stopped") {
          statusSession.status = "idle";
          statusSession.waitingForInputSince = undefined;
        }
        statusSession.lastActivity = new Date();
        break;

      case "session.idle":
        this.ensureSession(session_id, "opencode", payload.cwd);
        const idleSession = this.sessions.get(session_id)!;
        idleSession.status = "idle";
        idleSession.waitingForInputSince = undefined;
        idleSession.lastActivity = new Date();
        break;

      case "permission.updated":
        this.ensureSession(session_id, "opencode", payload.cwd);
        const permSession = this.sessions.get(session_id)!;
        permSession.status = "waiting_for_input";
        permSession.waitingForInputSince = new Date();
        permSession.lastActivity = new Date();
        break;

      case "permission.replied":
        this.ensureSession(session_id, "opencode", payload.cwd);
        const repliedSession = this.sessions.get(session_id)!;
        repliedSession.status = "working";
        repliedSession.waitingForInputSince = undefined;
        repliedSession.lastActivity = new Date();
        break;
    }
  }

  private ensureSession(sessionId: string, source: AgentSource, cwd?: string): void {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        id: sessionId,
        source,
        status: "idle",
        lastActivity: new Date(),
        cwd,
      });
      const agentName = source === "claude" ? "Claude Code" : "OpenCode";
      console.log(`${agentName} session connected`);
    }
  }

  private cleanupStaleSessions(): void {
    const now = Date.now();
    let removed = 0;

    for (const [id, session] of this.sessions) {
      if (now - session.lastActivity.getTime() > SESSION_TIMEOUT_MS) {
        this.sessions.delete(id);
        removed++;
      }
    }

    if (removed > 0) {
      this.broadcast();
    }
  }

  getStatus(): { blocked: boolean; claude: AgentStats; opencode: AgentStats; sessions: Session[] } {
    const claude = this.getAgentStats("claude");
    const opencode = this.getAgentStats("opencode");
    const claudeActive = claude.working > 0 || claude.waitingForInput > 0;
    const opencodeActive = opencode.working > 0 || opencode.waitingForInput > 0;

    return {
      blocked: !claudeActive && !opencodeActive,
      claude,
      opencode,
      sessions: Array.from(this.sessions.values()),
    };
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.sessions.clear();
    this.listeners.clear();
  }
}

export const state = new SessionState();
