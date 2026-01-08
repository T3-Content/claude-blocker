#!/usr/bin/env node

import { createInterface } from "readline";
import { startServer } from "./server.js";
import {
  setupHooks,
  removeHooks,
  areHooksConfigured,
  setupOpenCodePlugin,
  removeOpenCodePlugin,
  isOpenCodePluginInstalled,
} from "./setup.js";
import { DEFAULT_PORT } from "@claude-blocker/shared";

const args = process.argv.slice(2);

function prompt(question: string): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function printHelp(): void {
  console.log(`
Claude Blocker - Block distracting sites when Claude Code or OpenCode isn't working

Usage:
  npx claude-blocker [options]

Options:
  --setup             Configure Claude Code hooks
  --remove            Remove Claude Code hooks
  --opencode-setup    Install OpenCode plugin
  --opencode-remove   Remove OpenCode plugin
  --setup-all         Setup both Claude Code and OpenCode
  --port              Server port (default: ${DEFAULT_PORT})
  --help              Show this help message

Examples:
  npx claude-blocker                  # Start the server (prompts for setup on first run)
  npx claude-blocker --setup-all      # Setup both Claude Code and OpenCode
  npx claude-blocker --port 9000      # Start on custom port
`);
}

async function main(): Promise<void> {
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  // Claude Code setup
  if (args.includes("--setup")) {
    setupHooks();
    process.exit(0);
  }

  if (args.includes("--remove")) {
    removeHooks();
    process.exit(0);
  }

  // OpenCode setup
  if (args.includes("--opencode-setup")) {
    setupOpenCodePlugin();
    process.exit(0);
  }

  if (args.includes("--opencode-remove")) {
    removeOpenCodePlugin();
    process.exit(0);
  }

  // Setup both
  if (args.includes("--setup-all")) {
    console.log("Setting up Claude Code hooks...\n");
    setupHooks();
    console.log("\nSetting up OpenCode plugin...\n");
    setupOpenCodePlugin();
    process.exit(0);
  }

  // Parse port
  let port = DEFAULT_PORT;
  const portIndex = args.indexOf("--port");
  if (portIndex !== -1 && args[portIndex + 1]) {
    const parsed = parseInt(args[portIndex + 1], 10);
    if (!isNaN(parsed) && parsed > 0 && parsed < 65536) {
      port = parsed;
    } else {
      console.error("Invalid port number");
      process.exit(1);
    }
  }

  // Check if any hooks/plugins are configured, prompt for setup if not
  const claudeConfigured = areHooksConfigured();
  const opencodeConfigured = isOpenCodePluginInstalled();

  if (!claudeConfigured && !opencodeConfigured) {
    console.log("Claude Blocker is not configured yet.\n");
    console.log("Which coding agents do you use?");
    console.log("  1) Claude Code only");
    console.log("  2) OpenCode only");
    console.log("  3) Both Claude Code and OpenCode");
    console.log("  4) Skip setup\n");

    const answer = await prompt("Enter choice (1-4): ");
    const choice = answer.trim();

    switch (choice) {
      case "1":
        setupHooks();
        break;
      case "2":
        setupOpenCodePlugin();
        break;
      case "3":
        console.log("\nSetting up Claude Code hooks...\n");
        setupHooks();
        console.log("\nSetting up OpenCode plugin...\n");
        setupOpenCodePlugin();
        break;
      case "4":
        console.log("\nSkipping setup. You can run setup later with:");
        console.log("  npx claude-blocker --setup        # For Claude Code");
        console.log("  npx claude-blocker --opencode-setup  # For OpenCode");
        console.log("  npx claude-blocker --setup-all    # For both\n");
        break;
      default:
        console.log("\nInvalid choice. Skipping setup.\n");
    }

    console.log(""); // Add spacing before server start
  } else {
    // Show what's configured
    const configured: string[] = [];
    if (claudeConfigured) configured.push("Claude Code");
    if (opencodeConfigured) configured.push("OpenCode");
    console.log(`Configured for: ${configured.join(", ")}\n`);
  }

  startServer(port);
}

main();
