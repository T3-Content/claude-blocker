// Hook event payload (from Claude Code)
export interface HookPayload {
  session_id: string;
  hook_event_name:
    | "UserPromptSubmit"
    | "PreToolUse"
    | "Stop"
    | "StopFailure"
    | "SessionStart"
    | "SessionEnd"
    | "Notification"
    | "Elicitation"
    | "ElicitationResult";
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  notification_type?: string;
  cwd?: string;
  transcript_path?: string;
}

// Session state tracked by server
export interface Session {
  id: string;
  status: "idle" | "working" | "waiting_for_input";
  lastActivity: Date;
  waitingForInputSince?: Date;
  cwd?: string;
}

// WebSocket messages from server to extension
export type ServerMessage =
  | {
      type: "state";
      blocked: boolean;
      sessions: number;
      working: number;
      waitingForInput: number;
    }
  | { type: "pong" };

// Tools that indicate Claude is waiting for user input
export const USER_INPUT_TOOLS = [
  "AskUserQuestion",
  "ask_user",
  "ask_human",
];

export const USER_INPUT_NOTIFICATIONS = [
  "permission_prompt",
  "idle_prompt",
  "elicitation_dialog",
];

// WebSocket messages from extension to server
export type ClientMessage = { type: "ping" } | { type: "subscribe" };

// Server configuration
export const DEFAULT_PORT = 8765;
export const SESSION_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
