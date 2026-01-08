# Claude Blocker

Block distracting websites unless [Claude Code](https://claude.ai/claude-code) or [OpenCode](https://opencode.ai) is actively running inference.

**The premise is simple:** if your AI coding agent is working, you should be too. When it stops, your distractions come back.

## How It Works

```
┌─────────────────┐                  ┌─────────────────┐    websocket    ┌─────────────────┐
│   Claude Code   │ ────hooks────►   │                 │ ◄─────────────► │ Chrome Extension│
│   (terminal)    │                  │  Blocker Server │                 │   (browser)     │
└─────────────────┘                  │  (localhost)    │                 └─────────────────┘
                                     │                 │                         │
┌─────────────────┐                  │ tracks sessions │                   blocks sites
│    OpenCode     │ ────plugin────►  │ broadcasts state│                   shows modal
│   (terminal)    │                  │                 │                   bypass button
└─────────────────┘                  └─────────────────┘
```

1. **Claude Code hooks** notify the server when you submit a prompt or when Claude finishes
2. **OpenCode plugin** notifies the server of session and permission events
3. **Blocker server** tracks all coding sessions and their working/idle states
4. **Chrome extension** blocks configured sites when no session is actively working

## Quick Start

### 1. Install the server

```bash
npx claude-blocker --setup-all
```

This installs both:
- Claude Code hooks in `~/.claude/settings.json`
- OpenCode plugin in `~/.config/opencode/plugin/claude-blocker.ts`

Or set up individually:
```bash
npx claude-blocker --setup           # Claude Code only
npx claude-blocker --opencode-setup  # OpenCode only
```

### 2. Install the Chrome extension

- Download from [Chrome Web Store](#) *(coming soon)*
- Or load unpacked from `packages/extension/dist`

### 3. Configure blocked sites

Click the extension icon → Settings to add sites you want blocked when your agents are idle.

Default blocked sites: `x.com`, `youtube.com`

## Server CLI

```bash
# Start with auto-setup (prompts for which agents to configure on first run)
npx claude-blocker

# Setup options
npx claude-blocker --setup             # Configure Claude Code hooks only
npx claude-blocker --opencode-setup    # Install OpenCode plugin only
npx claude-blocker --setup-all         # Setup both Claude Code and OpenCode

# Remove hooks/plugins
npx claude-blocker --remove            # Remove Claude Code hooks
npx claude-blocker --opencode-remove   # Remove OpenCode plugin

# Start on custom port
npx claude-blocker --port 9000

# Show help
npx claude-blocker --help
```

## Features

- **Multi-agent support** — Works with Claude Code, OpenCode, or both
- **Soft blocking** — Sites show a modal overlay, not a hard block
- **Real-time updates** — No page refresh needed when state changes
- **Multi-session support** — Tracks multiple Claude Code and OpenCode instances
- **Per-agent status** — Extension shows individual status for each agent
- **Emergency bypass** — 5-minute bypass, once per day
- **Configurable sites** — Add/remove sites from extension settings
- **Works offline** — Blocks everything when server isn't running (safety default)

## Requirements

- Node.js 18+
- Chrome (or Chromium-based browser)
- [Claude Code](https://claude.ai/claude-code) and/or [OpenCode](https://opencode.ai)

## Development

```bash
# Clone and install
git clone https://github.com/t3-content/claude-blocker.git
cd claude-blocker
pnpm install

# Build everything
pnpm build

# Development mode
pnpm dev
```

### Project Structure

```
packages/
├── server/      # Node.js server + CLI (published to npm)
├── extension/   # Chrome extension (Manifest V3)
└── shared/      # Shared TypeScript types
```

## Privacy

- **No data collection** — All data stays on your machine
- **Local only** — Server runs on localhost, no external connections
- **Chrome sync** — Blocked sites list syncs via your Chrome account (if enabled)

See [PRIVACY.md](PRIVACY.md) for full privacy policy.

## License

MIT © [Theo Browne](https://github.com/t3dotgg)
