import {
  createServer,
  type IncomingMessage,
  type Server as HttpServer,
  type ServerResponse,
} from "http";
import type { AddressInfo } from "net";
import { WebSocketServer, WebSocket } from "ws";
import type { HookPayload, ClientMessage } from "./types.js";
import { DEFAULT_PORT } from "./types.js";
import { state } from "./state.js";

const MAX_HOOK_BODY_BYTES = 1_000_000;

export interface StartServerOptions {
  handleSignals?: boolean;
  host?: string;
  log?: boolean;
}

export interface BlockerServer {
  httpServer: HttpServer;
  webSocketServer: WebSocketServer;
  close: () => Promise<void>;
}

function parseBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_HOOK_BODY_BYTES) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, data: unknown, status = 200): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

export function startServer(
  port: number = DEFAULT_PORT,
  options: StartServerOptions = {}
): BlockerServer {
  const server = createServer(async (req, res) => {
    // CORS headers for local development
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || "/", `http://localhost:${port}`);

    // Health check / status endpoint
    if (req.method === "GET" && url.pathname === "/status") {
      sendJson(res, state.getStatus());
      return;
    }

    // Hook endpoint - receives notifications from Claude Code
    if (req.method === "POST" && url.pathname === "/hook") {
      try {
        const body = await parseBody(req);
        const payload = JSON.parse(body) as HookPayload;

        if (!payload.session_id || !payload.hook_event_name) {
          sendJson(res, { error: "Invalid payload" }, 400);
          return;
        }

        state.handleHook(payload);
        sendJson(res, { ok: true });
      } catch (error) {
        const message =
          error instanceof Error && error.message === "Request body too large"
            ? "Request body too large"
            : "Invalid JSON";
        sendJson(res, { error: message }, message === "Invalid JSON" ? 400 : 413);
      }
      return;
    }

    // 404 for unknown routes
    sendJson(res, { error: "Not found" }, 404);
  });

  // WebSocket server for Chrome extension
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    console.log("Extension connected");

    // Subscribe to state changes
    const unsubscribe = state.subscribe((message) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(message));
      }
    });

    ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString()) as ClientMessage;

        if (message.type === "ping") {
          ws.send(JSON.stringify({ type: "pong" }));
        }
      } catch {
        // Ignore invalid messages
      }
    });

    ws.on("close", () => {
      console.log("Extension disconnected");
      unsubscribe();
    });

    ws.on("error", () => {
      unsubscribe();
    });
  });

  server.listen(port, options.host, () => {
    if (options.log === false) {
      return;
    }

    const address = server.address() as AddressInfo | null;
    const actualPort = address?.port ?? port;
    console.log(`
┌─────────────────────────────────────┐
│                                     │
│   Claude Blocker Server             │
│                                     │
│   HTTP:      http://localhost:${actualPort}  │
│   WebSocket: ws://localhost:${actualPort}/ws │
│                                     │
│   Waiting for Claude Code hooks...  │
│                                     │
└─────────────────────────────────────┘
`);
  });

  const close = () =>
    new Promise<void>((resolve, reject) => {
      state.destroy();
      wss.close((wsError) => {
        if (wsError) {
          reject(wsError);
          return;
        }

        server.close((serverError) => {
          if (serverError) {
            reject(serverError);
            return;
          }

          resolve();
        });
      });
    });

  if (options.handleSignals) {
    // Graceful shutdown - use once to prevent stacking handlers.
    process.once("SIGINT", () => {
      console.log("\nShutting down...");
      void close().finally(() => process.exit(0));
    });
  }

  return {
    httpServer: server,
    webSocketServer: wss,
    close,
  };
}
