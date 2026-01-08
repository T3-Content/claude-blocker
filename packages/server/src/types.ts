// Re-export shared types
export type {
  AgentSource,
  ClaudeHookEventName,
  OpenCodeEventName,
  HookEventName,
  HookPayload,
  Session,
  AgentStats,
  ServerMessage,
  ClientMessage,
} from "@claude-blocker/shared";

export {
  DEFAULT_PORT,
  SESSION_TIMEOUT_MS,
} from "@claude-blocker/shared";

// Tools that indicate Claude is waiting for user input
export const USER_INPUT_TOOLS = [
  "AskUserQuestion",
  "ask_user",
  "ask_human",
];

// OpenCode events that indicate waiting for user input
export const OPENCODE_WAITING_EVENTS = [
  "permission.updated",
];
