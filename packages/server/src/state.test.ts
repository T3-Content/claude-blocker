import test from "node:test";
import assert from "node:assert/strict";
import type { ServerMessage } from "./types.js";
import { SessionState } from "./state.js";

function latestState(messages: ServerMessage[]) {
  const message = messages.at(-1);
  assert.equal(message?.type, "state");
  return message;
}

function createTestState() {
  let now = 1_000;
  const state = new SessionState({
    now: () => now,
    sessionTimeoutMs: 1_000,
    startCleanupInterval: false,
  });

  return {
    state,
    advance(ms: number) {
      now += ms;
    },
  };
}

test("tracks working and idle session state from Claude hooks", () => {
  const { state } = createTestState();
  const messages: ServerMessage[] = [];
  state.subscribe((message) => messages.push(message));

  state.handleHook({
    session_id: "session-1",
    hook_event_name: "UserPromptSubmit",
  });

  assert.deepEqual(messages.at(-1), {
    type: "state",
    blocked: false,
    sessions: 1,
    working: 1,
    waitingForInput: 0,
  });

  state.handleHook({
    session_id: "session-1",
    hook_event_name: "Stop",
  });

  assert.deepEqual(messages.at(-1), {
    type: "state",
    blocked: true,
    sessions: 1,
    working: 0,
    waitingForInput: 0,
  });

  state.destroy();
});

test("keeps sites unblocked while Claude is waiting for user input", () => {
  const { state, advance } = createTestState();
  const messages: ServerMessage[] = [];
  state.subscribe((message) => messages.push(message));

  state.handleHook({
    session_id: "session-1",
    hook_event_name: "Elicitation",
  });

  assert.deepEqual(messages.at(-1), {
    type: "state",
    blocked: false,
    sessions: 1,
    working: 0,
    waitingForInput: 1,
  });

  state.handleHook({
    session_id: "session-1",
    hook_event_name: "Stop",
  });

  assert.equal(latestState(messages).blocked, false);
  assert.equal(latestState(messages).waitingForInput, 1);

  advance(501);
  state.handleHook({
    session_id: "session-1",
    hook_event_name: "Stop",
  });

  assert.equal(latestState(messages).blocked, true);
  assert.equal(latestState(messages).waitingForInput, 0);

  state.destroy();
});

test("cleans up stale sessions", () => {
  const { state, advance } = createTestState();

  state.handleHook({
    session_id: "session-1",
    hook_event_name: "UserPromptSubmit",
  });

  advance(1_001);
  state.cleanupNow();

  assert.deepEqual(state.getStatus(), {
    blocked: true,
    sessions: [],
    working: 0,
    waitingForInput: 0,
  });

  state.destroy();
});
