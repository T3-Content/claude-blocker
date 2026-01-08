// Source of hook events
export type AgentSource = "claude" | "opencode";

// Claude Code hook event names
export type ClaudeHookEventName =
  | "UserPromptSubmit"
  | "PreToolUse"
  | "Stop"
  | "SessionStart"
  | "SessionEnd";

// OpenCode event names
export type OpenCodeEventName =
  | "session.created"
  | "session.deleted"
  | "session.idle"
  | "session.status"
  | "permission.updated"
  | "permission.replied";

// Combined hook event names
export type HookEventName = ClaudeHookEventName | OpenCodeEventName;

// Hook event payload (from Claude Code or OpenCode)
export interface HookPayload {
  source?: AgentSource; // Optional for backwards compat, defaults to "claude"
  session_id: string;
  hook_event_name: HookEventName;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  cwd?: string;
  transcript_path?: string;
  // OpenCode-specific fields
  status?: string; // For session.status events (e.g., "running", "idle")
}

// Session state tracked by server
export interface Session {
  id: string;
  source: AgentSource;
  status: "idle" | "working" | "waiting_for_input";
  lastActivity: Date;
  waitingForInputSince?: Date;
  cwd?: string;
}

// Per-agent stats
export interface AgentStats {
  sessions: number;
  working: number;
  waitingForInput: number;
}

// WebSocket messages from server to extension
export type ServerMessage =
  | {
      type: "state";
      blocked: boolean;
      claude: AgentStats;
      opencode: AgentStats;
    }
  | { type: "pong" };

// WebSocket messages from extension to server
export type ClientMessage = { type: "ping" } | { type: "subscribe" };

// Extension storage schema
export interface ExtensionState {
  blockedDomains: string[];
  lastBypassDate: string | null; // ISO date string, e.g. "2025-01-15"
  bypassUntil: number | null; // timestamp when current bypass expires
}

// Default blocked domains
export const DEFAULT_BLOCKED_DOMAINS = ["x.com", "twitter.com"];

// Server configuration
export const DEFAULT_PORT = 8765;
export const SESSION_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
export const KEEPALIVE_INTERVAL_MS = 20 * 1000; // 20 seconds
