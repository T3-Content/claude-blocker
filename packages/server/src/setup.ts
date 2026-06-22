import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { DEFAULT_PORT } from "./types.js";

export interface HookHandler {
  type?: string;
  command?: string;
  url?: string;
  timeout?: number;
  statusMessage?: string;
  [key: string]: unknown;
}

export interface HookMatcherGroup {
  matcher?: string;
  hooks?: HookHandler[];
  [key: string]: unknown;
}

export interface ClaudeSettings {
  hooks?: Record<string, HookMatcherGroup[]>;
  [key: string]: unknown;
}

const CLAUDE_BLOCKER_STATUS = "Claude Blocker: notify local server";
const HTTP_HOOK_EVENTS = [
  "UserPromptSubmit",
  "PreToolUse",
  "Stop",
  "StopFailure",
  "SessionEnd",
  "Notification",
  "Elicitation",
  "ElicitationResult",
] as const;

const LEGACY_HOOK_COMMAND = `curl -s -X POST http://localhost:${DEFAULT_PORT}/hook -H 'Content-Type: application/json' -d "$(cat)" > /dev/null 2>&1 &`;

function createHookHandler(port: number): HookHandler {
  return {
    type: "http",
    url: `http://localhost:${port}/hook`,
    timeout: 3,
    statusMessage: CLAUDE_BLOCKER_STATUS,
  };
}

function createHookGroup(port: number): HookMatcherGroup {
  return {
    hooks: [createHookHandler(port)],
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isClaudeBlockerHttpHook(handler: HookHandler): boolean {
  if (handler.type !== "http") {
    return false;
  }

  return handler.statusMessage === CLAUDE_BLOCKER_STATUS;
}

function isLegacyClaudeBlockerCommand(handler: HookHandler): boolean {
  return handler.type === "command" && handler.command === LEGACY_HOOK_COMMAND;
}

function isClaudeBlockerHook(handler: HookHandler): boolean {
  return isClaudeBlockerHttpHook(handler) || isLegacyClaudeBlockerCommand(handler);
}

function withoutClaudeBlockerHooks(groups: unknown[]): HookMatcherGroup[] {
  const nextGroups: HookMatcherGroup[] = [];

  for (const group of groups) {
    if (!isObject(group)) {
      nextGroups.push(group as HookMatcherGroup);
      continue;
    }

    const hooks = Array.isArray(group.hooks) ? (group.hooks as HookHandler[]) : [];
    const nextHooks = hooks.filter((hook) => !isClaudeBlockerHook(hook));

    if (nextHooks.length > 0 || hooks.length === 0) {
      nextGroups.push({ ...group, hooks: nextHooks });
    }
  }

  return nextGroups;
}

export function addClaudeBlockerHooks(
  settings: ClaudeSettings,
  port: number = DEFAULT_PORT
): ClaudeSettings {
  const next: ClaudeSettings = {
    ...settings,
    hooks: { ...(settings.hooks ?? {}) },
  };

  for (const eventName of HTTP_HOOK_EVENTS) {
    const existing = Array.isArray(next.hooks?.[eventName])
      ? next.hooks[eventName]
      : [];

    next.hooks![eventName] = [
      ...withoutClaudeBlockerHooks(existing),
      createHookGroup(port),
    ];
  }

  return next;
}

export function removeClaudeBlockerHooks(settings: ClaudeSettings): ClaudeSettings {
  const next: ClaudeSettings = {
    ...settings,
    hooks: settings.hooks ? { ...settings.hooks } : undefined,
  };

  if (!next.hooks) {
    return next;
  }

  for (const [eventName, groups] of Object.entries(next.hooks)) {
    if (!Array.isArray(groups)) {
      continue;
    }

    const nextGroups = withoutClaudeBlockerHooks(groups);
    if (nextGroups.length > 0) {
      next.hooks[eventName] = nextGroups;
    } else {
      delete next.hooks[eventName];
    }
  }

  if (Object.keys(next.hooks).length === 0) {
    delete next.hooks;
  }

  return next;
}

export function hasClaudeBlockerHooks(
  settings: ClaudeSettings,
  port: number = DEFAULT_PORT
): boolean {
  const expectedUrl = `http://localhost:${port}/hook`;

  return HTTP_HOOK_EVENTS.every((eventName) => {
    const groups = settings.hooks?.[eventName];
    if (!Array.isArray(groups)) {
      return false;
    }

    return groups.some((group) =>
      group.hooks?.some(
        (hook) =>
          hook.type === "http" &&
          hook.url === expectedUrl &&
          hook.statusMessage === CLAUDE_BLOCKER_STATUS
      )
    );
  });
}

export function setupHooks(port: number = DEFAULT_PORT): void {
  const claudeDir = join(homedir(), ".claude");
  const settingsPath = join(claudeDir, "settings.json");

  // Ensure .claude directory exists
  if (!existsSync(claudeDir)) {
    mkdirSync(claudeDir, { recursive: true });
    console.log(`Created ${claudeDir}`);
  }

  // Load existing settings or create empty object
  let settings: ClaudeSettings = {};
  if (existsSync(settingsPath)) {
    try {
      const content = readFileSync(settingsPath, "utf-8");
      settings = JSON.parse(content);
      console.log("Loaded existing settings.json");
    } catch (error) {
      console.error("Error reading settings.json:", error);
      console.log("Creating new settings.json");
    }
  }

  settings = addClaudeBlockerHooks(settings, port);

  // Write settings
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

  console.log(`
┌─────────────────────────────────────────────────┐
│                                                 │
│   Claude Blocker Setup Complete!                │
│                                                 │
│   Hooks configured in:                          │
│   ${settingsPath}
│                                                 │
│   Configured hooks:                             │
│   - UserPromptSubmit (work starting)            │
│   - PreToolUse (tool executing)                 │
│   - Stop (work finished)                        │
│   - StopFailure (work failed)                   │
│   - SessionEnd (session ended)                  │
│   - Notification (user attention needed)        │
│   - Elicitation / ElicitationResult             │
│                                                 │
│   Next: Run 'npx claude-blocker' to start       │
│                                                 │
└─────────────────────────────────────────────────┘
`);
}

export function areHooksConfigured(port: number = DEFAULT_PORT): boolean {
  const settingsPath = join(homedir(), ".claude", "settings.json");

  if (!existsSync(settingsPath)) {
    return false;
  }

  try {
    const content = readFileSync(settingsPath, "utf-8");
    const settings: ClaudeSettings = JSON.parse(content);

    if (!settings.hooks) {
      return false;
    }

    return hasClaudeBlockerHooks(settings, port);
  } catch {
    return false;
  }
}

export function removeHooks(): void {
  const settingsPath = join(homedir(), ".claude", "settings.json");

  if (!existsSync(settingsPath)) {
    console.log("No settings.json found, nothing to remove.");
    return;
  }

  try {
    const content = readFileSync(settingsPath, "utf-8");
    const settings: ClaudeSettings = JSON.parse(content);

    const nextSettings = removeClaudeBlockerHooks(settings);

    if (JSON.stringify(nextSettings) !== JSON.stringify(settings)) {
      writeFileSync(settingsPath, JSON.stringify(nextSettings, null, 2));
      console.log("Claude Blocker hooks removed from settings.json");
    } else {
      console.log("No Claude Blocker hooks found in settings.json");
    }
  } catch (error) {
    console.error("Error removing hooks:", error);
  }
}
