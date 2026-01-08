import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { DEFAULT_PORT } from "@claude-blocker/shared";

// The plugin code that will be installed to OpenCode's plugin directory
const PLUGIN_CODE = `// Claude Blocker Plugin for OpenCode
// This plugin sends session events to the Claude Blocker server
// to track OpenCode activity alongside Claude Code.

export const ClaudeBlockerPlugin = async ({ client }) => {
  const SERVER_URL = "http://localhost:${DEFAULT_PORT}/hook";

  const postHook = async (event, sessionId, extra = {}) => {
    try {
      await fetch(SERVER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "opencode",
          session_id: sessionId,
          hook_event_name: event,
          ...extra,
        }),
      });
    } catch {
      // Silently fail if server is not running
    }
  };

  return {
    event: async ({ event }) => {
      // Extract session ID from event properties
      const id = event.properties?.id || event.properties?.sessionID || event.properties?.session_id;
      if (!id) return;

      switch (event.type) {
        case "session.created":
        case "session.deleted":
        case "session.idle":
          await postHook(event.type, id);
          break;

        case "session.status":
          await postHook(event.type, id, { status: event.properties?.status });
          break;

        case "permission.updated":
        case "permission.replied":
          await postHook(event.type, id);
          break;
      }
    },
  };
};
`;

const PLUGIN_FILENAME = "claude-blocker.ts";

function getPluginDir(): string {
  return join(homedir(), ".config", "opencode", "plugin");
}

function getPluginPath(): string {
  return join(getPluginDir(), PLUGIN_FILENAME);
}

export function getPluginCode(): string {
  return PLUGIN_CODE;
}

export function isOpenCodePluginInstalled(): boolean {
  return existsSync(getPluginPath());
}

export function setupOpenCodePlugin(): void {
  const pluginDir = getPluginDir();
  const pluginPath = getPluginPath();

  // Ensure plugin directory exists
  if (!existsSync(pluginDir)) {
    mkdirSync(pluginDir, { recursive: true });
    console.log(`Created ${pluginDir}`);
  }

  // Write the plugin file
  writeFileSync(pluginPath, PLUGIN_CODE);

  console.log(`
┌─────────────────────────────────────────────────┐
│                                                 │
│   OpenCode Plugin Installed!                    │
│                                                 │
│   Plugin location:                              │
│   ${pluginPath}
│                                                 │
│   The plugin will automatically load when       │
│   OpenCode starts.                              │
│                                                 │
│   Events tracked:                               │
│   - session.created (session started)           │
│   - session.status (working/idle changes)       │
│   - session.idle (work finished)                │
│   - session.deleted (session ended)             │
│   - permission.updated (waiting for input)      │
│   - permission.replied (input received)         │
│                                                 │
└─────────────────────────────────────────────────┘
`);
}

export function removeOpenCodePlugin(): void {
  const pluginPath = getPluginPath();

  if (!existsSync(pluginPath)) {
    console.log("OpenCode plugin not found, nothing to remove.");
    return;
  }

  try {
    unlinkSync(pluginPath);
    console.log("OpenCode Claude Blocker plugin removed.");
  } catch (error) {
    console.error("Error removing OpenCode plugin:", error);
  }
}
