import test from "node:test";
import assert from "node:assert/strict";
import {
  addClaudeBlockerHooks,
  hasClaudeBlockerHooks,
  removeClaudeBlockerHooks,
  type ClaudeSettings,
} from "./setup.js";

test("adds Claude Blocker hooks without replacing existing hooks", () => {
  const settings: ClaudeSettings = {
    hooks: {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [{ type: "command", command: "echo existing" }],
        },
      ],
    },
  };

  const next = addClaudeBlockerHooks(settings, 9000);

  assert.equal(hasClaudeBlockerHooks(next, 9000), true);
  assert.equal(next.hooks?.PreToolUse.length, 2);
  assert.deepEqual(next.hooks?.PreToolUse[0], settings.hooks?.PreToolUse[0]);
});

test("does not duplicate Claude Blocker hooks when setup is repeated", () => {
  const once = addClaudeBlockerHooks({}, 9000);
  const twice = addClaudeBlockerHooks(once, 9000);

  const userPromptHooks = twice.hooks?.UserPromptSubmit.flatMap(
    (group) => group.hooks ?? []
  );

  assert.equal(userPromptHooks?.length, 1);
  assert.equal(userPromptHooks?.[0]?.url, "http://localhost:9000/hook");
});

test("removes only Claude Blocker hooks", () => {
  const withBlocker = addClaudeBlockerHooks(
    {
      hooks: {
        Stop: [
          {
            hooks: [{ type: "command", command: "echo existing" }],
          },
        ],
      },
    },
    9000
  );

  const next = removeClaudeBlockerHooks(withBlocker);

  assert.equal(hasClaudeBlockerHooks(next, 9000), false);
  assert.deepEqual(next.hooks?.Stop, [
    {
      hooks: [{ type: "command", command: "echo existing" }],
    },
  ]);
});
