// src/helper.ts
import { spawn } from "node:child_process";
import { mkdirSync as mkdirSync2, readFileSync as readFileSync4, renameSync, rmSync as rmSync2, statSync as statSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname, join as join7 } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

// src/agent-model.ts
import { homedir } from "node:os";

// config/agents.json
var agents_default = {
  agents: {
    claude: {
      name: "Claude",
      modelResolver: "claude"
    },
    "claude-agent-teams": {
      name: "Claude",
      modelResolver: "claude"
    },
    codex: {
      name: "Codex",
      modelResolver: "codex"
    },
    omp: {
      name: "Oh My Pi",
      modelResolver: "omp"
    },
    antigravity: {
      name: "Antigravity",
      modelResolver: "antigravity"
    },
    agy: {
      name: "Antigravity",
      modelResolver: "antigravity"
    },
    opencode: {
      name: "OpenCode"
    },
    opencode2: {
      name: "OpenCode"
    },
    "command-code": {
      name: "Command Code"
    },
    dsh: {
      name: "DeepSeek Harness"
    },
    grok: {
      name: "Grok"
    },
    hermes: {
      name: "Hermes"
    },
    cursor: {
      name: "Cursor"
    },
    gemini: {
      name: "Gemini"
    },
    copilot: {
      name: "GitHub Copilot"
    },
    amp: {
      name: "Amp"
    },
    aider: {
      name: "Aider"
    },
    goose: {
      name: "Goose"
    },
    devin: {
      name: "Devin"
    },
    kimi: {
      name: "Kimi"
    },
    "qwen-code": {
      name: "Qwen Code"
    },
    codebuddy: {
      name: "CodeBuddy"
    },
    openclaude: {
      name: "OpenClaude"
    },
    ante: {
      name: "Ante"
    },
    trae: {
      name: "Trae"
    },
    muse: {
      name: "Muse"
    },
    reasonix: {
      name: "Reasonix"
    },
    zcode: {
      name: "ZCode"
    },
    autohand: {
      name: "Autohand Code"
    },
    "mimo-code": {
      name: "MiMo Code"
    },
    "minimax-code": {
      name: "MiniMax Code"
    },
    pi: {
      name: "Pi",
      modelResolver: "pi"
    },
    "prime-agent": {
      name: "Prime Agent"
    },
    qoder: {
      name: "Qoder CLI"
    },
    "qoder-cn": {
      name: "Qoder CLI China"
    },
    kilo: {
      name: "Kilocode"
    },
    kiro: {
      name: "Kiro"
    },
    crush: {
      name: "Charm"
    },
    aug: {
      name: "Auggie"
    },
    cline: {
      name: "Cline"
    },
    codebuff: {
      name: "Codebuff"
    },
    freebuff: {
      name: "Freebuff"
    },
    continue: {
      name: "Continue"
    },
    droid: {
      name: "Droid"
    },
    "mistral-vibe": {
      name: "Mistral Vibe"
    },
    rovo: {
      name: "Rovo Dev"
    },
    openclaw: {
      name: "OpenClaw"
    },
    jcode: {
      name: "Jcode"
    }
  }
};

// src/type-guards.ts
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// src/agent-registry.ts
var FIELDS = ["name", "imageUrl", "modelResolver"];
function prettifyAgentId(id) {
  const words = id.split(/[-_\s]+/).filter((part) => part.length > 0).map((part) => {
    const [first = ""] = part;
    return first.toUpperCase() + part.slice(first.length);
  });
  return words.length > 0 ? words.join(" ") : id;
}
function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
function readOverride(id, raw, note) {
  if (!isRecord(raw)) {
    note(`override:${id}`, `config.json agents.${JSON.stringify(id)} must be an object; ignored.`);
    return {};
  }
  const entry = {};
  for (const field2 of FIELDS) {
    const value = raw[field2];
    if (value === void 0) continue;
    const text2 = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    const valid = text2.length > 0 && (field2 === "imageUrl" ? isHttpsUrl(text2) : true) && (field2 === "modelResolver" ? !/\s/.test(text2) : true);
    if (valid) entry[field2] = text2;
    else note(
      `override:${id}:${field2}`,
      `config.json agents.${JSON.stringify(id)}.${field2} is not valid${field2 === "imageUrl" ? " (an https URL is required)" : ""}; ignored.`
    );
  }
  return entry;
}
function createAgentRegistry(options = {}) {
  const seen = /* @__PURE__ */ new Set();
  const noteOnce = (key, message) => {
    if (seen.has(key)) return;
    seen.add(key);
    try {
      options.log?.(message);
    } catch {
    }
  };
  const entries = new Map(Object.entries(agents_default.agents));
  const { overrides } = options;
  if (overrides !== void 0) {
    if (!isRecord(overrides)) {
      noteOnce("overrides", 'config.json "agents" must be an object of agent ids; ignored.');
    } else {
      for (const [id, raw] of Object.entries(overrides)) {
        entries.set(id, { ...entries.get(id), ...readOverride(id, raw, noteOnce) });
      }
    }
  }
  return {
    resolve(id, reportedName) {
      const fallback = reportedName?.trim() || prettifyAgentId(id);
      const entry = entries.get(id);
      if (entry === void 0) {
        noteOnce(
          `unknown:${id}`,
          `Unknown agent id ${JSON.stringify(id.slice(0, 64))}: using the name ${JSON.stringify(fallback.slice(0, 64))}. Add it under "agents" in config.json to set another name, an image and a model resolver.`
        );
        return { id, name: fallback, imageUrl: null, modelResolver: null, known: false };
      }
      return {
        id,
        name: entry.name ?? fallback,
        imageUrl: entry.imageUrl ?? null,
        modelResolver: entry.modelResolver ?? null,
        known: true
      };
    },
    noteOnce
  };
}
var builtinRegistry = createAgentRegistry();

// src/model-resolvers/antigravity.ts
import { closeSync as closeSync2, existsSync as existsSync2, fstatSync as fstatSync2, openSync as openSync2, readFileSync, readSync as readSync2 } from "node:fs";
import { join as join2 } from "node:path";

// src/model-resolvers/session-files.ts
import { closeSync, existsSync, fstatSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { basename, join } from "node:path";
var TAIL_BYTES = 64 * 1024;
var MODEL_OVERLAP_BYTES = 1024;
var HEAD_BYTES = 16 * 1024;
var SESSIONS_SCANNED = 50;
var MODEL_FIELD = /"model":"([^"]+)"/g;
var CWD_FIELD = /"cwd":("(?:[^"\\]|\\.)*")/;
var SUBAGENT_SESSION = /"source":\{"subagent"/;
var IS_WINDOWS = process.platform === "win32";
function lastModelIn(text2) {
  let last = null;
  for (const match of text2.matchAll(MODEL_FIELD)) {
    const value = match[1] ?? "";
    if (!value.startsWith("<")) {
      last = value;
    }
  }
  return last;
}
function nonEmpty(value) {
  return value !== void 0 && value.trim().length > 0 ? value : void 0;
}
function samePath(a, b) {
  return IS_WINDOWS ? a.toLowerCase() === b.toLowerCase() : a === b;
}
function normalizePath(path) {
  return path.replace(/\\/g, "/").replace(/\/+$/, "");
}
function newestOf(files) {
  let best = null;
  let bestAt = -Infinity;
  for (const file of files) {
    const at = statSync(file).mtimeMs;
    if (at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}
var folders = /* @__PURE__ */ new Map();
function sessionFolder(file) {
  const known = folders.get(file);
  if (known !== void 0) return known;
  const head = readSlice(file, "head", HEAD_BYTES);
  const cwd = CWD_FIELD.exec(head)?.[1];
  const subagent = SUBAGENT_SESSION.test(head);
  if (cwd === void 0 && !subagent) return null;
  const folder = subagent ? null : normalizePath(JSON.parse(cwd));
  folders.set(file, folder);
  return folder;
}
function newestWorkspaceSession(sessions, worktreePath, layout) {
  if (!existsSync(sessions)) {
    return null;
  }
  const wanted = normalizePath(worktreePath);
  const names = layout === "codex" ? readdirSync(sessions, { recursive: true, encoding: "utf8" }).filter((name) => basename(name).startsWith("rollout-") && name.endsWith(".jsonl")) : readdirSync(sessions, { withFileTypes: true }).flatMap((bucket) => bucket.isDirectory() ? readdirSync(join(sessions, bucket.name), { withFileTypes: true }).filter((file) => file.isFile() && file.name.endsWith(".jsonl")).map((file) => join(bucket.name, file.name)) : []);
  const recent = names.map((name) => {
    const file = join(sessions, name);
    return { file, at: statSync(file).mtimeMs };
  }).sort((a, b) => b.at - a.at).slice(0, SESSIONS_SCANNED);
  for (const { file } of recent) {
    const folder = sessionFolder(file);
    if (folder !== null && samePath(folder, wanted)) return file;
  }
  return null;
}
function readLastModel(path, parse, from = 0) {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const buffer = Buffer.alloc(Math.min(size - from, TAIL_BYTES));
    let position = Math.max(from, size - TAIL_BYTES);
    while (true) {
      const read = readSync(fd, buffer, 0, Math.min(buffer.length, size - position), position);
      const model = parse(buffer.toString("utf8", 0, read));
      if (model !== null || position === from) return model;
      position = Math.max(from, position - TAIL_BYTES + MODEL_OVERLAP_BYTES);
    }
  } finally {
    closeSync(fd);
  }
}
function readSlice(path, end, bytes) {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const length = Math.min(bytes, size);
    const buffer = Buffer.alloc(length);
    const read = readSync(fd, buffer, 0, length, end === "tail" ? size - length : 0);
    return buffer.toString("utf8", 0, read);
  } finally {
    closeSync(fd);
  }
}
var lastFound = /* @__PURE__ */ new Map();
function readLastRare(log, name, parse) {
  const key = `${name}:${log}`;
  const { size } = statSync(log);
  const seen = lastFound.get(key);
  const known = seen && seen.size <= size ? seen : null;
  const value = readLastModel(log, parse, known ? Math.max(0, known.size - MODEL_OVERLAP_BYTES) : 0) ?? known?.value ?? null;
  lastFound.set(key, { size, value });
  return value;
}
function lastMatch(pattern) {
  return (text2) => [...text2.matchAll(pattern)].at(-1)?.[1] ?? null;
}
var SUM_CHUNK_BYTES = 1024 * 1024;
function addTokens(usage, ...fields) {
  return fields.reduce((sum, name) => {
    const value = usage[name];
    return sum + (typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0);
  }, 0);
}
var counts = /* @__PURE__ */ new Map();
function readTotals(log, entryOf) {
  const fd = openSync(log, "r");
  try {
    const size = fstatSync(fd).size;
    let sum = counts.get(log);
    if (!sum || sum.offset > size) counts.set(log, sum = { offset: 0, prompts: 0, tokens: 0, id: null, counted: 0 });
    let length = SUM_CHUNK_BYTES;
    while (sum.offset < size) {
      const buffer = Buffer.alloc(Math.min(length, size - sum.offset));
      const read = readSync(fd, buffer, 0, buffer.length, sum.offset);
      const end = buffer.lastIndexOf(10, read - 1);
      if (read === 0 || end < 0) {
        if (read === 0 || sum.offset + read >= size) break;
        length *= 2;
        continue;
      }
      for (const line of buffer.toString("utf8", 0, end).split("\n")) {
        let entry;
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }
        const found = isRecord(entry) ? entryOf(entry) : null;
        if (found === null) continue;
        if (found === "prompt") {
          sum.prompts += 1;
          continue;
        }
        if (found.id === void 0 || found.id !== sum.id) {
          sum.id = found.id;
          sum.counted = 0;
        }
        if (found.tokens > sum.counted) {
          sum.tokens += found.tokens - sum.counted;
          sum.counted = found.tokens;
        }
      }
      sum.offset += end + 1;
    }
    return { prompts: sum.prompts || null, tokens: sum.tokens || null };
  } finally {
    closeSync(fd);
  }
}
var NOT_TYPED = /^\s*(<|\[Request interrupted|# AGENTS\.md instructions)/;
function isPrompt(content) {
  if (typeof content === "string") return !NOT_TYPED.test(content);
  if (!Array.isArray(content) || content.some((block) => isRecord(block) && block.type === "tool_result")) return false;
  const first = content.find((block) => isRecord(block) && typeof block.text === "string");
  return content.length > 0 && !(isRecord(first) && NOT_TYPED.test(first.text));
}

// src/model-resolvers/antigravity.ts
var SETTINGS_CHANGE = /<USER_SETTINGS_CHANGE>([\s\S]*?)<\/USER_SETTINGS_CHANGE>/g;
var MODEL_CHANGE = /`Model Selection` (?:from [^\n`]+? )?to ([^\n`]+?)(?:\.\s|\.?$)/g;
function lastAntigravityModelIn(text2) {
  let last = null;
  for (const line of text2.split("\n")) {
    let content;
    try {
      const entry = JSON.parse(line);
      if (entry === null || typeof entry !== "object" || !("source" in entry) || entry.source !== "USER_EXPLICIT" || !("content" in entry)) continue;
      content = entry.content;
    } catch {
      continue;
    }
    if (typeof content !== "string") continue;
    for (const change of content.matchAll(SETTINGS_CHANGE)) {
      for (const match of (change[1] ?? "").matchAll(MODEL_CHANGE)) {
        const model = match[1]?.trim();
        if (model && !model.startsWith("<")) last = model;
      }
    }
  }
  return last;
}
function defaultAntigravityModel(agyHome) {
  for (const dir of [agyHome, join2(agyHome, "..")]) {
    const settings = join2(dir, "settings.json");
    if (!existsSync2(settings)) continue;
    try {
      const raw = JSON.parse(readFileSync(settings, "utf8").replace(/^\uFEFF/, ""));
      if (raw && typeof raw === "object" && "model" in raw && typeof raw.model === "string" && raw.model.trim()) {
        return raw.model.trim();
      }
    } catch {
    }
  }
  return null;
}
function newestAntigravityConversation(agyHome, worktreePath) {
  const history = join2(agyHome, "history.jsonl");
  if (!existsSync2(history)) return null;
  const wanted = normalizePath(worktreePath);
  const fd = openSync2(history, "r");
  try {
    const size = fstatSync2(fd).size;
    const buffer = Buffer.alloc(Math.min(size, TAIL_BYTES));
    let position = Math.max(0, size - buffer.length);
    while (position >= 0) {
      const read = readSync2(fd, buffer, 0, Math.min(buffer.length, size - position), position);
      const lines = buffer.toString("utf8", 0, read).split("\n");
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i]?.trim();
        if (!line) continue;
        try {
          const entry = JSON.parse(line);
          if (entry && typeof entry === "object" && "workspace" in entry && typeof entry.workspace === "string") {
            if (samePath(normalizePath(entry.workspace), wanted) && "conversationId" in entry && typeof entry.conversationId === "string") {
              return entry.conversationId;
            }
          }
        } catch {
        }
      }
      if (position === 0) break;
      position = Math.max(0, position - TAIL_BYTES + MODEL_OVERLAP_BYTES);
    }
  } finally {
    closeSync2(fd);
  }
  return null;
}
function antigravityTranscript(agyHome, worktreePath) {
  const conversationId = newestAntigravityConversation(agyHome, worktreePath);
  if (!conversationId) return null;
  const transcript = join2(agyHome, "brain", conversationId, ".system_generated", "logs", "transcript.jsonl");
  return existsSync2(transcript) ? transcript : null;
}
function newestAntigravityModel(agyHome, worktreePath) {
  if (!existsSync2(agyHome)) return null;
  const transcript = antigravityTranscript(agyHome, worktreePath);
  const fromTranscript = transcript && readLastModel(transcript, lastAntigravityModelIn);
  if (fromTranscript) return fromTranscript;
  return defaultAntigravityModel(agyHome);
}
var homeOf = (sources) => nonEmpty(sources.env("ANTIGRAVITY_HOME")) ?? join2(sources.home, ".gemini", "antigravity-cli");
var resolveAntigravityModel = (worktreePath, sources) => newestAntigravityModel(homeOf(sources), worktreePath);
var antigravityDetails = (worktreePath, sources) => {
  const log = antigravityTranscript(homeOf(sources), worktreePath);
  if (log === null) return {};
  return readTotals(log, (entry) => {
    if (entry.type === "USER_INPUT") return typeof entry.content === "string" && entry.content.includes("<USER_REQUEST>") ? "prompt" : null;
    return entry.source === "MODEL" ? { id: entry.step_index, tokens: addTokens(entry, "input_tokens", "output_tokens") } : null;
  });
};

// src/model-resolvers/claude.ts
import { existsSync as existsSync3, readdirSync as readdirSync2 } from "node:fs";
import { join as join3 } from "node:path";
function claudeProjectSlug(path) {
  return path.replace(/[^A-Za-z0-9]/g, "-");
}
function newestClaudeSession(claudeHome, worktreePath) {
  const projects = join3(claudeHome, "projects");
  if (!existsSync3(projects)) {
    return null;
  }
  const slug = claudeProjectSlug(worktreePath.replace(/[/\\]+$/, ""));
  const files = readdirSync2(projects, { withFileTypes: true }).filter((entry) => entry.isDirectory() && samePath(entry.name, slug)).flatMap(
    (entry) => readdirSync2(join3(projects, entry.name)).filter((name) => name.endsWith(".jsonl")).map((name) => join3(projects, entry.name, name))
  );
  return newestOf(files);
}
var sessionFor = (worktreePath, sources) => newestClaudeSession(nonEmpty(sources.env("CLAUDE_CONFIG_DIR")) ?? join3(sources.home, ".claude"), worktreePath);
var resolveClaudeModel = (worktreePath, sources) => {
  const log = sessionFor(worktreePath, sources);
  return log === null ? null : readLastModel(log, lastModelIn);
};
var lastUltraMarkerIn = lastMatch(/"attachment":\{"type":"ultra_effort_(enter|exit)"/g);
function lastEffortIn(text2) {
  for (const line of text2.split("\n").reverse()) {
    if (!line.includes('"effort"')) continue;
    try {
      const entry = JSON.parse(line);
      if (isRecord(entry) && entry.type === "assistant" && typeof entry.effort === "string") return entry.effort;
    } catch {
    }
  }
  return null;
}
var claudeDetails = (worktreePath, sources) => {
  const log = sessionFor(worktreePath, sources);
  if (log === null) return {};
  return {
    mode: readLastRare(log, "ultra", lastUltraMarkerIn) === "enter" ? "ultracode" : null,
    effort: readLastRare(log, "effort", lastEffortIn),
    ...readTotals(log, (entry) => {
      const { type, message, uuid } = entry;
      if (!isRecord(message)) return null;
      if (type === "user") {
        return !entry.isMeta && !entry.isSidechain && !entry.isCompactSummary && isPrompt(message.content) ? "prompt" : null;
      }
      return type === "assistant" && isRecord(message.usage) ? { id: message.id ?? uuid, tokens: addTokens(message.usage, "input_tokens", "output_tokens", "cache_creation_input_tokens") } : null;
    })
  };
};

// src/model-resolvers/codex.ts
import { join as join4 } from "node:path";
var sessionFor2 = (worktreePath, sources) => newestWorkspaceSession(join4(nonEmpty(sources.env("CODEX_HOME")) ?? join4(sources.home, ".codex"), "sessions"), worktreePath, "codex");
var lastEffortIn2 = lastMatch(/"effort":"([^"]+)"/g);
var resolveCodexModel = (worktreePath, sources) => {
  const log = sessionFor2(worktreePath, sources);
  return log === null ? null : readLastModel(log, lastModelIn);
};
var lastUsageIn = lastMatch(/"total_token_usage":(\{[^{}]*\})/g);
function tokensIn(log) {
  const json = readLastRare(log, "tokens", lastUsageIn);
  if (json === null) return null;
  const usage = JSON.parse(json);
  return Math.max(0, addTokens(usage, "input_tokens", "output_tokens") - addTokens(usage, "cached_input_tokens")) || null;
}
var codexDetails = (worktreePath, sources) => {
  const log = sessionFor2(worktreePath, sources);
  if (log === null) return {};
  const effort = readLastModel(log, lastEffortIn2);
  const { prompts } = readTotals(log, ({ type, payload }) => type === "response_item" && isRecord(payload) && payload.role === "user" && isPrompt(payload.content) ? "prompt" : null);
  return { mode: effort === "ultra" || effort === "persistent" ? effort : null, effort, prompts, tokens: tokensIn(log) };
};

// src/model-resolvers/omp.ts
import { join as join5 } from "node:path";
function lastOmpModelIn(text2) {
  let last = null;
  for (const line of text2.split("\n")) {
    try {
      const entry = JSON.parse(line);
      if (entry === null || typeof entry !== "object" || !("type" in entry)) continue;
      let model = null;
      if (entry.type === "model_change") model = "model" in entry ? entry.model : "modelId" in entry ? entry.modelId : null;
      else if (entry.type === "message" && "message" in entry) {
        const message = entry.message;
        if (message !== null && typeof message === "object" && "role" in message && message.role === "assistant" && "model" in message) model = message.model;
      }
      if (typeof model === "string" && model.trim() && !model.startsWith("<")) last = model;
    } catch {
    }
  }
  return last;
}
var sessionFor3 = (home, worktreePath, sources) => {
  const agentDir = nonEmpty(sources.env("PI_CODING_AGENT_DIR")) ?? join5(sources.home, home, "agent");
  return newestWorkspaceSession(join5(agentDir, "sessions"), worktreePath, "omp");
};
var modelFrom = (home) => (worktreePath, sources) => {
  const log = sessionFor3(home, worktreePath, sources);
  return log === null ? null : readLastModel(log, lastOmpModelIn);
};
var lastThinkingLevelIn = lastMatch(/"type":"thinking_level_change"[^\n]*?"thinkingLevel":"([^"]+)"/g);
var detailsFrom = (home) => (worktreePath, sources) => {
  const log = sessionFor3(home, worktreePath, sources);
  if (log === null) return {};
  return {
    effort: readLastRare(log, "effort", lastThinkingLevelIn),
    ...readTotals(log, ({ type, message, id }) => {
      if (type !== "message" || !isRecord(message)) return null;
      if (message.role === "user") return isPrompt(message.content) ? "prompt" : null;
      return message.role === "assistant" && isRecord(message.usage) ? { id, tokens: addTokens(message.usage, "input", "output", "cacheWrite") } : null;
    })
  };
};
var resolveOmpModel = modelFrom(".omp");
var ompDetails = detailsFrom(".omp");
var resolvePiModel = modelFrom(".pi");
var piDetails = detailsFrom(".pi");

// src/model-resolvers/index.ts
var MODEL_RESOLVERS = {
  claude: resolveClaudeModel,
  codex: resolveCodexModel,
  omp: resolveOmpModel,
  pi: resolvePiModel,
  antigravity: resolveAntigravityModel
};
var DETAIL_RESOLVERS = {
  claude: claudeDetails,
  codex: codexDetails,
  omp: ompDetails,
  pi: piDetails,
  antigravity: antigravityDetails
};
function modelResolverFor(id) {
  return Object.hasOwn(MODEL_RESOLVERS, id) ? MODEL_RESOLVERS[id] ?? null : null;
}
function detailResolverFor(id) {
  return Object.hasOwn(DETAIL_RESOLVERS, id) ? DETAIL_RESOLVERS[id] ?? null : null;
}

// src/agent-model.ts
var defaultSources = { env: (name) => process.env[name], home: homedir() };
function findAgentModel(agentType, worktreePath, sources = defaultSources, registry = builtinRegistry) {
  if (!agentType || !worktreePath) {
    return null;
  }
  const agent = registry.resolve(agentType);
  if (agent.modelResolver === null) {
    return null;
  }
  const resolver = modelResolverFor(agent.modelResolver);
  if (resolver === null) {
    registry.noteOnce(
      `resolver:${agent.modelResolver}`,
      `Agent ${JSON.stringify(agentType.slice(0, 64))} names the unknown model resolver ${JSON.stringify(agent.modelResolver.slice(0, 64))}; showing the agent name instead.`
    );
    return null;
  }
  try {
    const raw = resolver(worktreePath, sources);
    return raw === null ? null : prettyModelName(raw);
  } catch (error2) {
    const code = error2 instanceof Error && "code" in error2 && typeof error2.code === "string" ? error2.code : "error";
    registry.noteOnce(
      `model:${agentType}:${code}`,
      `Model lookup for agent ${JSON.stringify(agentType.slice(0, 64))} failed (${code}); showing the agent name instead.`
    );
    return null;
  }
}
var EFFORT_LEVEL = /^[a-z][a-z0-9-]{0,31}$/;
var NO_EFFORT = /* @__PURE__ */ new Set(["none", "off", "default"]);
function findAgentDetails(agentType, worktreePath, sources = defaultSources, registry = builtinRegistry, showTokens = true) {
  const id = agentType && worktreePath ? registry.resolve(agentType).modelResolver : null;
  let found = {};
  try {
    if (id !== null) found = detailResolverFor(id)?.(worktreePath, sources) ?? {};
  } catch {
  }
  const { mode = null, effort = null, tokens = null, prompts = null } = found;
  return {
    mode,
    effort: effort !== null && EFFORT_LEVEL.test(effort) && !NO_EFFORT.has(effort) ? effort : null,
    tokens: showTokens ? tokens : null,
    prompts
  };
}
function prettyModelName(raw) {
  let id = raw.trim();
  const bracket = id.indexOf("[");
  if (bracket > 0) {
    id = id.slice(0, bracket);
  }
  id = id.slice(id.lastIndexOf("/") + 1);
  const parts2 = id.split(/[-_]/).filter((part) => part.length > 0);
  if (parts2.length > 1 && /^[0-9]{8}$/.test(parts2[parts2.length - 1] ?? "")) {
    parts2.pop();
  }
  const words = [];
  for (const part of parts2) {
    const previous = words[words.length - 1];
    if (previous !== void 0 && isVersion(part) && isVersion(previous)) {
      words[words.length - 1] = `${previous}.${part}`;
    } else if (previous === "GPT" && /^[0-9]/.test(part)) {
      words[words.length - 1] = `GPT-${part}`;
    } else if (part.toLowerCase() === "gpt") {
      words.push("GPT");
    } else {
      words.push(part[0].toUpperCase() + part.slice(1));
    }
  }
  return words.join(" ");
}
function isVersion(part) {
  return /^[0-9.]+$/.test(part);
}

// src/config.ts
import { readFileSync as readFileSync2 } from "node:fs";
var DEFAULT_CLIENT_ID = "1587734792005226640";
function loadConfig(path, log = () => {
}) {
  let file = {};
  try {
    const value = JSON.parse(readFileSync2(path, "utf8").replace(/^\uFEFF/, ""));
    if (isRecord(value)) file = value;
    else log("config.json must contain a JSON object; using defaults.");
  } catch (error2) {
    if (error2 instanceof SyntaxError) log("config.json is not valid JSON; using defaults.");
    else if (!(error2 instanceof Error && "code" in error2 && error2.code === "ENOENT")) log("config.json could not be read; using defaults.");
  }
  return {
    clientId: typeof file.clientId === "string" && /^\d{17,20}$/.test(file.clientId) ? file.clientId : DEFAULT_CLIENT_ID,
    showTokens: file.showTokens !== false,
    agents: file.agents
  };
}

// src/discord-ipc.ts
import { EventEmitter } from "node:events";
import { createConnection } from "node:net";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";

// src/discord-paths.ts
import { posix } from "node:path";
function discordPaths(platform, temporaryDirectory, runtimeDirectory) {
  if (platform === "win32") {
    return [{ platform: ["win32"], format: (id) => String.raw`\\?\pipe\discord-ipc-${id}` }];
  }
  if (platform !== "darwin" && platform !== "linux") throw new Error(`Unsupported IPC platform: ${platform}`);
  const roots = [...new Set([runtimeDirectory, temporaryDirectory, "/tmp"].filter(
    (root) => typeof root === "string" && root.length > 0
  ))];
  const suffixes = platform === "linux" ? [
    "",
    "snap.discord",
    "app/com.discordapp.Discord",
    "app/com.discordapp.DiscordCanary",
    "app/com.discordapp.DiscordPTB",
    "app/dev.vencord.Vesktop"
  ] : [""];
  return roots.flatMap((root) => suffixes.map((suffix) => ({
    platform: [platform],
    format: (id) => posix.join(root, suffix, `discord-ipc-${id}`)
  })));
}

// src/discord-ipc.ts
var MAX_FRAME_BYTES = 1024 * 1024;
var error = (code) => Object.assign(new Error("Discord IPC request failed"), { code });
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function peerError(value) {
  return error(record(value) && typeof value.code === "number" && Number.isSafeInteger(value.code) ? value.code : 0);
}
function activityPayload(input) {
  const assets = {};
  for (const [key, value] of [
    ["large_image", input.largeImageUrl],
    ["large_text", input.largeImageText],
    ["small_image", input.smallImageUrl],
    ["small_text", input.smallImageText]
  ]) if (key && value) assets[key] = value;
  const start2 = input.startTimestamp?.getTime();
  return {
    type: 0,
    created_at: Date.now(),
    instance: false,
    ...input.details ? { details: input.details } : {},
    ...input.state ? { state: input.state } : {},
    ...start2 !== void 0 && Number.isFinite(start2) ? { timestamps: { start: start2 } } : {},
    ...Object.keys(assets).length ? { assets } : {},
    ...input.buttons?.length ? { buttons: input.buttons } : {}
  };
}
function defaultPaths() {
  const uid = process.getuid?.();
  const runtime = process.env.XDG_RUNTIME_DIR || (process.platform === "linux" && uid !== void 0 ? `/run/user/${uid}` : void 0);
  return discordPaths(process.platform, tmpdir(), runtime);
}
function createDiscordIpcClient(clientId, paths = defaultPaths()) {
  const events = new EventEmitter();
  const pending = /* @__PURE__ */ new Map();
  const candidates = [...new Set(paths.filter((path) => path.platform.includes(process.platform)).flatMap((path) => Array.from({ length: 10 }, (_, id) => path.format(id))))];
  let socket = null;
  let buffer = Buffer.alloc(0);
  let connected = false;
  let ended = false;
  let closing = Promise.resolve();
  let loginJob = null;
  let resolveLogin = null;
  let rejectLogin = null;
  let loginTimer;
  let heartbeat;
  let stale;
  let ping = null;
  const stop = (reason) => {
    if (ended) return;
    ended = true;
    connected = false;
    clearTimeout(loginTimer);
    clearTimeout(stale);
    clearInterval(heartbeat);
    rejectLogin?.(reason);
    resolveLogin = rejectLogin = null;
    for (const job of pending.values()) {
      clearTimeout(job.timer);
      job.reject(reason);
    }
    pending.clear();
    buffer = Buffer.alloc(0);
    const current = socket;
    socket = null;
    if (current && !current.closed) {
      closing = new Promise((resolve) => current.once("close", resolve));
      current.destroy();
    }
    events.emit("disconnected");
  };
  const send = (opcode, payload) => {
    if (ended || !socket) return;
    try {
      const body = Buffer.from(JSON.stringify(payload), "utf8");
      if (body.length > MAX_FRAME_BYTES) {
        stop(error("FRAME_TOO_LARGE"));
        return;
      }
      const header = Buffer.alloc(8);
      header.writeUInt32LE(opcode, 0);
      header.writeUInt32LE(body.length, 4);
      socket.write(Buffer.concat([header, body]), (reason) => {
        if (reason) stop(reason);
      });
    } catch {
      stop(error("INVALID_PAYLOAD"));
    }
  };
  const keepAlive = () => {
    clearTimeout(stale);
    stale = setTimeout(() => stop(error("HEARTBEAT_TIMEOUT")), 3e4);
    stale.unref();
  };
  const receive = (chunk) => {
    if (ended) return;
    buffer = Buffer.concat([buffer, chunk]);
    while (!ended && buffer.length >= 8) {
      const opcode = buffer.readUInt32LE(0), length = buffer.readUInt32LE(4);
      if (length > MAX_FRAME_BYTES) {
        stop(error("FRAME_TOO_LARGE"));
        return;
      }
      if (buffer.length < 8 + length) return;
      const bytes = buffer.subarray(8, 8 + length);
      buffer = buffer.subarray(8 + length);
      let payload;
      try {
        payload = length ? JSON.parse(bytes.toString("utf8")) : null;
      } catch {
        stop(error("INVALID_FRAME"));
        return;
      }
      if (opcode === 2) {
        stop(peerError(payload));
        return;
      }
      if (opcode === 3) {
        send(4, payload);
        continue;
      }
      if (opcode === 4) {
        if (payload === ping) keepAlive();
        continue;
      }
      if (opcode !== 1 || !record(payload)) {
        stop(error("INVALID_FRAME"));
        return;
      }
      if (!connected && payload.cmd === "DISPATCH" && payload.evt === "READY") {
        if (!record(payload.data) || !record(payload.data.user)) {
          stop(error("INVALID_FRAME"));
          return;
        }
        connected = true;
        clearTimeout(loginTimer);
        resolveLogin?.();
        resolveLogin = rejectLogin = null;
        keepAlive();
        heartbeat = setInterval(() => {
          ping = randomUUID();
          send(3, ping);
        }, 5e3);
        heartbeat.unref();
        continue;
      }
      if (payload.cmd !== "SET_ACTIVITY" || typeof payload.nonce !== "string") continue;
      const job = pending.get(payload.nonce);
      if (!job) continue;
      pending.delete(payload.nonce);
      clearTimeout(job.timer);
      if (payload.evt === "ERROR") job.reject(peerError(payload.data));
      else job.resolve(payload.data);
    }
  };
  const connectPath = (path) => new Promise((resolve, reject) => {
    const candidate = createConnection(path);
    socket = candidate;
    const cleanup = () => {
      candidate.removeListener("connect", accept);
      candidate.removeListener("error", refuse);
      candidate.removeListener("close", closed);
    };
    const refuse = (reason) => {
      cleanup();
      if (socket === candidate) socket = null;
      candidate.destroy();
      reject(reason);
    };
    const closed = () => refuse(error(0));
    const accept = () => {
      cleanup();
      resolve(candidate);
    };
    candidate.once("connect", accept);
    candidate.once("error", refuse);
    candidate.once("close", closed);
  });
  const open = async () => {
    for (const path of candidates) {
      if (ended) return;
      let candidate;
      try {
        candidate = await connectPath(path);
      } catch {
        if (ended) return;
        continue;
      }
      if (ended || socket !== candidate) {
        candidate.destroy();
        return;
      }
      candidate.on("data", receive);
      candidate.on("error", stop);
      candidate.on("close", () => stop(error(0)));
      send(0, { v: 1, client_id: clientId });
      return;
    }
    stop(error(2));
  };
  const request = (activity) => {
    if (!connected || ended) return Promise.reject(error(4));
    return new Promise((resolve, reject) => {
      const nonce = randomUUID();
      const timer = setTimeout(() => {
        pending.delete(nonce);
        reject(error(5));
      }, 6e4);
      pending.set(nonce, { resolve, reject, timer });
      send(1, { cmd: "SET_ACTIVITY", nonce, args: { pid: process.pid, activity } });
    });
  };
  const user = {
    setActivity: (activity) => request(activityPayload(activity)),
    clearActivity: async () => {
      await request(null);
    }
  };
  return {
    on: (event, listener) => events.on(event, listener),
    login: () => {
      if (ended) return Promise.reject(error(0));
      if (loginJob) return loginJob;
      loginJob = new Promise((resolve, reject) => {
        resolveLogin = resolve;
        rejectLogin = reject;
        loginTimer = setTimeout(() => stop(error(1)), 1e4);
        void open().catch(() => stop(error(2)));
      });
      return loginJob;
    },
    destroy: async () => {
      stop(error(0));
      await closing;
    },
    get user() {
      return connected && !ended ? user : void 0;
    }
  };
}

// src/discord.ts
function createDiscordPresence(clientId, createClient = (id) => createDiscordIpcClient(id)) {
  let client = null;
  let connected = false;
  let visible = false;
  let generation = 0;
  let lifecycle = 0;
  let lastFailure = null;
  const failure = (operation, error2) => {
    const value = error2 !== null && typeof error2 === "object" && "code" in error2 ? error2.code : null;
    const code = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : typeof value === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(value) ? value : "unknown";
    lastFailure = `Discord RPC ${operation} failed (code: ${code})`;
  };
  const retire = async (current) => {
    if (client !== current) return;
    client = null;
    connected = false;
    visible = false;
    try {
      await current.destroy();
    } catch (error2) {
      if (client === null) {
        client = current;
        failure("destroy", error2);
      }
      throw error2;
    }
  };
  const ensureClient = async () => {
    if (client && connected) return client;
    const epoch = lifecycle;
    if (client) {
      try {
        await retire(client);
      } catch {
        generation += 1;
        return null;
      }
    }
    if (epoch !== lifecycle) return null;
    const next = createClient(clientId);
    client = next;
    visible = false;
    next.on("disconnected", () => {
      if (client !== next) return;
      connected = false;
      visible = false;
      lifecycle += 1;
      generation += 1;
    });
    try {
      await next.login();
    } catch (error2) {
      if (client === next) {
        connected = false;
        generation += 1;
        failure("login", error2);
        await retire(next).catch(() => {
        });
      }
      return null;
    }
    if (client !== next || epoch !== lifecycle) {
      if (client === next) await retire(next).catch(() => {
      });
      return null;
    }
    connected = true;
    return next;
  };
  return {
    async apply(activity, canPublish) {
      let active = null;
      try {
        active = await ensureClient();
        const user = active?.user;
        if (!active || client !== active || !connected || !user || canPublish?.() === false) {
          return false;
        }
        await user.setActivity(activity);
        if (client !== active || !connected) return false;
        lastFailure = null;
        visible = true;
        return true;
      } catch (error2) {
        if (active === null || client === active) {
          connected = false;
          generation += 1;
          failure(active === null ? "login" : "apply", error2);
        }
        return false;
      }
    },
    async clear() {
      const current = client;
      try {
        if (current && !current.user) {
          failure("clear", { code: 4 });
          return false;
        }
        await current?.user?.clearActivity();
        if (client === current) {
          visible = false;
          lastFailure = null;
        }
        return true;
      } catch (error2) {
        if (client === current) {
          connected = false;
          generation += 1;
          failure("clear", error2);
        }
        return false;
      }
    },
    async destroy() {
      lifecycle += 1;
      const epoch = lifecycle;
      connected = false;
      const current = client;
      if (current) await retire(current);
      if (epoch === lifecycle && client === null) lastFailure = null;
    },
    connectionGeneration: () => generation,
    isConnected: () => connected && visible,
    lastError: () => lastFailure
  };
}

// src/git-remote.ts
import { execFile } from "node:child_process";
function sanitizeRepoWebUrl(raw) {
  const source = raw?.trim();
  if (!source || /[\s\\\x00-\x1f\x7f]/.test(source) || !/^https?:\/\//i.test(source)) return null;
  try {
    const url = new URL(source);
    const path = url.pathname;
    if (!url.hostname || path === "/" || path.includes("//") || /[\\\x00-\x1f\x7f]/.test(decodeURIComponent(path))) return null;
    return new URL(`${url.protocol}//${url.hostname}${path}`).href;
  } catch {
    return null;
  }
}
function normalizeRepoUrl(raw) {
  const remote = raw?.trim();
  if (!remote || /[\s\\\x00-\x1f\x7f]/.test(remote) || /^[a-z]:/i.test(remote)) return null;
  let source = remote;
  if (!/^(https?|ssh):\/\//i.test(source)) {
    const scp = /^git@([^/:]+):(.+)$/.exec(source);
    if (!scp) return null;
    source = `https://${scp[1]}/${scp[2]}`;
  }
  try {
    const url = new URL(source);
    if (!["https:", "http:", "ssh:"].includes(url.protocol) || !url.hostname) return null;
    const path = url.pathname.replace(/\/+$/, "").replace(/\.git$/i, "");
    const protocol = url.protocol === "ssh:" ? "https:" : url.protocol;
    return sanitizeRepoWebUrl(`${protocol}//${url.hostname}${path}`);
  } catch {
    return null;
  }
}
function readRepoUrl(directory2, signal) {
  return new Promise((resolve, reject) => {
    execFile(
      "git",
      ["-C", directory2, "config", "--local", "--get", "remote.origin.url"],
      { windowsHide: true, timeout: 1500, signal },
      (error2, stdout) => {
        if (error2) reject(error2);
        else resolve(normalizeRepoUrl(stdout));
      }
    );
  }).catch((error2) => {
    if (error2?.name === "AbortError") throw error2;
    return null;
  });
}

// src/herdr-state.ts
var text = (value) => typeof value === "string" && value.trim() ? value : null;
var number = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
function parseAgent(value) {
  if (!isRecord(value)) return null;
  const id = text(value.id);
  return id === null ? null : {
    id,
    name: text(value.name),
    status: text(value.status) ?? "idle",
    since: number(value.since),
    tool: value.tool !== false
  };
}
function parseHerdrState(source) {
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.version !== 1) return null;
  return {
    enabled: value.enabled === true,
    incognito: value.incognito !== false,
    closed: value.closed === true,
    agent: parseAgent(value.agent),
    cwd: text(value.cwd),
    project: text(value.project),
    agentCount: number(value.agentCount) ?? 0,
    spaceCount: number(value.spaceCount) ?? 0
  };
}

// src/agent-status.ts
var YOUR_TURN_MS = 2 * 6e4;
function agentStatus(agent, mode, now) {
  if (agent.status === "blocked") return "waiting";
  if (agent.status === "working") return mode ?? (agent.tool ? "working" : "thinking");
  return agent.since !== null && now - agent.since < YOUR_TURN_MS ? "waiting" : "idle";
}

// config/presence-format.json
var presence_format_default = {
  brand: "Herdr",
  noAgentTitle: "",
  noAgentState: "",
  folderPrefix: "\u{1F4C1} ",
  separator: " \xB7 ",
  agentOne: "agent",
  agentMany: "agents",
  statuses: {
    working: { label: "Working", art: "working" },
    thinking: { label: "Thinking", art: "thinking" },
    waiting: { label: "Your turn", art: "waiting" },
    idle: { label: "Idle", art: "idle" },
    ultracode: { label: "Ultracode", art: "ultracode" },
    ultra: { label: "Ultra", art: "ultracode" },
    persistent: { label: "Persistent", art: "persistent" }
  },
  artBaseUrl: "https://raw.githubusercontent.com/meryzennn/herdr-discord-rpc/v0.1.0/assets",
  workspaceOne: "space",
  workspaceMany: "spaces",
  sessionPrefix: "This session: ",
  promptOne: "prompt",
  promptMany: "prompts",
  tokens: "tokens",
  privateProject: "Working on Herdr",
  repositoryButton: "View Repository"
};

// src/presence-format.ts
var FORMAT = presence_format_default;
function statusArt(status) {
  const { art } = FORMAT.statuses[status];
  return { scene: `${FORMAT.artBaseUrl}/status/${art}.gif`, badge: `${FORMAT.artBaseUrl}/icons/${art}.gif` };
}
var FIELD_LIMIT = 128;
var FOLDER_LIMIT = 100;
var FIELD_MIN = 2;
var graphemes = new Intl.Segmenter(void 0, { granularity: "grapheme" });
function normalizeText(value) {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}
function clip(value, limit) {
  if (value.length <= limit) return value;
  let kept = "";
  for (const { segment } of graphemes.segment(value)) {
    if (kept.length + segment.length > limit) break;
    kept += segment;
  }
  return kept;
}
function field(value) {
  return value.length >= FIELD_MIN ? value : "";
}
function countOf(value) {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}
function formatTokens(tokens) {
  const count = countOf(tokens ?? 0);
  if (count === 0) return "";
  if (count < 1e3) return String(count);
  return count < 999500 ? `${Math.round(count / 1e3)}k` : `${Number((count / 1e6).toFixed(1))}M`;
}
function sessionText({ prompts, tokens }) {
  const promptCount = countOf(prompts ?? 0);
  const tokenCount = formatTokens(tokens);
  const totals = [
    ...promptCount ? [`${promptCount} ${promptCount === 1 ? FORMAT.promptOne : FORMAT.promptMany}`] : [],
    ...tokenCount ? [`${tokenCount} ${FORMAT.tokens}`] : []
  ];
  return totals.length ? `${FORMAT.sessionPrefix}${totals.join(FORMAT.separator)}` : "";
}
function composeText(input) {
  if (input.agentName === null) {
    return { details: FORMAT.noAgentTitle, state: FORMAT.noAgentState, iconText: "", sessionText: "" };
  }
  const count = countOf(input.runningAgentCount);
  const workspaces = countOf(input.activeWorkspaceCount);
  const status = FORMAT.statuses[input.status ?? "working"].label;
  const agentCount = `${count} ${count === 1 ? FORMAT.agentOne : FORMAT.agentMany}`;
  const agentSuffix = `${FORMAT.separator}${agentCount}${FORMAT.separator}${status}`;
  const agent = field(clip(normalizeText(input.agentName), FIELD_LIMIT));
  const workspaceCount = `${workspaces} ${workspaces === 1 ? FORMAT.workspaceOne : FORMAT.workspaceMany}`;
  const folder = field(normalizeText(input.projectName));
  const workspaceSuffix = `${FORMAT.separator}${workspaceCount}`;
  const folderLine = folder ? clip(`${FORMAT.folderPrefix}${folder}`, Math.min(FOLDER_LIMIT, FIELD_LIMIT - workspaceSuffix.length)) : "";
  const model = field(normalizeText(input.model));
  const effort = input.effort ? `${FORMAT.separator}${input.effort}` : "";
  const agentLine = agent ? `${clip(agent, FIELD_LIMIT - agentSuffix.length)}${agentSuffix}` : "";
  return {
    details: input.incognito ? FORMAT.privateProject : agentLine,
    state: input.incognito ? agentLine : folderLine ? `${folderLine}${workspaceSuffix}` : workspaceCount,
    iconText: model ? `${clip(model, FIELD_LIMIT - effort.length)}${effort}` : agent,
    sessionText: sessionText(input)
  };
}

// src/presence.ts
function buildActivity(input) {
  const agent = input.agentType === null ? null : (input.registry ?? builtinRegistry).resolve(input.agentType, input.reportedName);
  const text2 = composeText({ ...input, agentName: agent?.name ?? null });
  if (agent === null) return { details: text2.details, state: text2.state, startTimestamp: input.startedAt };
  const art = statusArt(input.status ?? "working");
  const activity = {
    details: text2.details,
    state: text2.state,
    startTimestamp: input.startedAt,
    largeImageUrl: art.scene,
    largeImageText: text2.sessionText || FORMAT.brand,
    // An image the user set for the agent wins over the status badge.
    smallImageUrl: agent.imageUrl ?? art.badge,
    smallImageText: text2.iconText
  };
  const repoUrl = input.incognito ? null : sanitizeRepoWebUrl(input.repoUrl);
  if (repoUrl) activity.buttons = [{ label: FORMAT.repositoryButton, url: repoUrl }];
  return activity;
}

// src/presence-controller.ts
var TOTALS_REFRESH_MS = 1e4;
function createPresenceController(deps) {
  const now = deps.now ?? (() => /* @__PURE__ */ new Date());
  let lastKey = null;
  let lastTotals = "";
  let lastPushAt = 0;
  let sessionStartedAt = null;
  let lastEpoch = deps.connectionEpoch?.() ?? 0;
  return {
    async poll() {
      const epoch = deps.connectionEpoch?.() ?? lastEpoch;
      if (epoch !== lastEpoch) {
        lastEpoch = epoch;
        lastKey = null;
      }
      let state;
      try {
        state = await deps.readState();
      } catch {
        return;
      }
      if (!state) {
        if (lastKey === "__none__") {
          return;
        }
        if (await deps.clear().catch(() => false)) {
          lastKey = "__none__";
          sessionStartedAt = null;
        }
        return;
      }
      const { prompts: _prompts, tokens: _tokens, ...shown } = state;
      const key = JSON.stringify(shown);
      const totals = sessionText(state);
      if (key === lastKey && (totals === lastTotals || now().getTime() - lastPushAt < TOTALS_REFRESH_MS)) {
        return;
      }
      const startedAt = sessionStartedAt ?? now();
      const activity = (deps.buildActivity ?? buildActivity)({ ...state, startedAt });
      if (await deps.apply(activity).catch(() => false)) {
        lastKey = key;
        lastTotals = totals;
        lastPushAt = now().getTime();
        sessionStartedAt = startedAt;
      }
    }
  };
}

// src/session.ts
var PUSH_GAP_MS = 4e3;
var RETRY_MS = 1e4;
var LOOKUP_MS = 1e4;
var LOOKUP_AT_REST_MS = 6e4;
var NO_AGENT = { projectName: null, agentType: null, runningAgentCount: 0, activeWorkspaceCount: 0 };
function createSession(options) {
  const { transport, registry } = options;
  const now = options.now ?? Date.now;
  let nextPushAt = 0;
  let incognito = null;
  let enabled = false;
  let found = null;
  const lookup = async ({ agent, cwd }) => {
    if (agent === null || cwd === null) return null;
    const key = JSON.stringify([agent.id, cwd, agent.status, agent.tool]);
    if (found?.key !== key || now() - found.at >= (agent.status === "working" ? LOOKUP_MS : LOOKUP_AT_REST_MS)) {
      found = { key, at: now(), value: await options.lookup(agent.id, cwd) };
    }
    return found.value;
  };
  const presenceState = async () => {
    const state = options.readState();
    enabled = state?.enabled === true;
    if (state === null || !enabled) return null;
    if (state.incognito !== incognito) {
      incognito = state.incognito;
      nextPushAt = 0;
    }
    const { agent } = state;
    if (agent === null) return NO_AGENT;
    const files = await lookup(state);
    return {
      incognito: state.incognito,
      projectName: state.incognito ? null : state.project,
      repoUrl: state.incognito ? null : files?.repoUrl ?? null,
      agentType: agent.id,
      reportedName: agent.name,
      runningAgentCount: state.agentCount,
      activeWorkspaceCount: state.incognito ? 0 : state.spaceCount,
      status: agentStatus(agent, files?.mode ?? null, now()),
      model: files?.model ?? null,
      effort: files?.effort ?? null,
      tokens: files?.tokens ?? null,
      prompts: files?.prompts ?? null
    };
  };
  const controller = createPresenceController({
    readState: presenceState,
    buildActivity: (input) => buildActivity({ ...input, registry }),
    // Refusing an early update is enough: the controller offers the newest state again on the next tick.
    apply: async (activity) => {
      if (now() < nextPushAt) return false;
      const built = incognito;
      const sent = await transport.apply(activity, () => {
        const latest = options.readState();
        return latest !== null && latest.enabled && latest.incognito === built;
      });
      nextPushAt = now() + (sent ? PUSH_GAP_MS : RETRY_MS);
      return sent;
    },
    clear: async () => {
      if (!await transport.clear()) await transport.destroy();
      nextPushAt = 0;
      return true;
    },
    connectionEpoch: transport.connectionGeneration,
    now: () => new Date(now())
  });
  return {
    async tick() {
      await controller.poll();
      return {
        state: !enabled ? "paused" : transport.isConnected() ? "connected" : "waiting",
        error: enabled ? transport.lastError?.() ?? null : null
      };
    }
  };
}

// src/update.ts
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync as readFileSync3, rmSync, writeFileSync } from "node:fs";
import { join as join6 } from "node:path";

// package.json
var package_default = {
  name: "herdr-discord-rpc",
  version: "0.1.5",
  private: true,
  type: "module",
  description: "Discord Rich Presence for Herdr spaces and coding agents.",
  license: "MIT",
  author: {
    name: "meryzennn"
  },
  engines: {
    node: ">=24"
  },
  scripts: {
    test: 'node --test "src/*.test.ts" "config/scripts/*.test.mjs"',
    typecheck: "tsc --noEmit",
    build: "node config/scripts/build.mjs"
  },
  devDependencies: {
    "@types/node": "^24.0.0",
    esbuild: "0.28.2",
    typescript: "^5.9.2"
  }
};

// src/update.ts
var REPOSITORY = "meryzennn/herdr-discord-rpc";
var MOD_PATH = "mods/herdr-discord-rpc";
var DAY_MS = 24 * 60 * 6e4;
var REQUEST_MS = 1e4;
var VERSION = `v${package_default.version}`;
var write = (directory2, check) => writeFileSync(join6(directory2, "update.json"), JSON.stringify(check));
var parts = (tag) => /^v\d+\.\d+\.\d+$/.test(tag) ? tag.slice(1).split(".").map(Number) : null;
function isNewer(tag, current) {
  const [a, b] = [parts(tag), parts(current)];
  if (!a || !b) return false;
  const index = a.findIndex((part, i) => part !== b[i]);
  return index >= 0 && a[index] > b[index];
}
function isCheckDue(directory2, now = Date.now()) {
  try {
    const check = JSON.parse(readFileSync3(join6(directory2, "update.json"), "utf8"));
    if (isRecord(check) && check.current === VERSION && typeof check.checkedAt === "number") {
      return Math.abs(now - check.checkedAt) >= DAY_MS;
    }
  } catch {
  }
  write(directory2, { current: VERSION, checkedAt: 0, version: null });
  return true;
}
async function get(request, url) {
  const response = await request(url, { signal: AbortSignal.timeout(REQUEST_MS) }).catch(() => {
    throw new Error("GitHub cannot be reached");
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response;
}
async function checkForUpdate(directory2, request = fetch) {
  const release = await (await get(request, `https://api.github.com/repos/${REPOSITORY}/releases/latest`)).json();
  if (!isRecord(release) || typeof release.tag_name !== "string") throw new Error("GitHub sent an unknown answer");
  write(directory2, { current: VERSION, checkedAt: Date.now(), version: isNewer(release.tag_name, VERSION) ? release.tag_name : null });
}
async function installUpdate(folder, directory2, tag, request = fetch) {
  if (!parts(tag)) throw new Error("This is not a release");
  const list = await (await get(request, `https://api.github.com/repos/${REPOSITORY}/contents/${MOD_PATH}?ref=${tag}`)).json();
  if (!Array.isArray(list)) throw new Error("GitHub sent an unknown answer");
  const files = await Promise.all(list.map(async (entry) => {
    if (!isRecord(entry) || entry.type !== "file" || typeof entry.name !== "string" || !/^\w[\w.-]*$/.test(entry.name)) {
      throw new Error("This release needs an update by hand");
    }
    const response = await get(request, `https://raw.githubusercontent.com/${REPOSITORY}/${tag}/${MOD_PATH}/${entry.name}`);
    const content = Buffer.from(await response.arrayBuffer());
    if (createHash("sha1").update(`blob ${content.length}\0`).update(content).digest("hex") !== entry.sha) {
      throw new Error("The download is damaged. Try again");
    }
    return { path: join6(folder, entry.name), name: entry.name, content, old: readOld(join6(folder, entry.name)) };
  }));
  if (!["helper.mjs", "main.js", "mod.json"].every((name) => files.some((file) => file.name === name))) throw new Error("The release is incomplete");
  const previous = join6(directory2, "previous");
  rmSync(previous, { recursive: true, force: true });
  mkdirSync(previous, { recursive: true });
  for (const file of files) if (file.old) writeFileSync(join6(previous, file.name), file.old);
  const done = [];
  try {
    for (const file of files) {
      done.push(file);
      writeFileSync(file.path, file.content);
    }
  } catch (error2) {
    for (const { path, old } of done) {
      try {
        if (old) writeFileSync(path, old);
        else rmSync(path, { force: true });
      } catch {
      }
    }
    throw error2;
  }
}
function readOld(path) {
  try {
    return readFileSync3(path);
  } catch (error2) {
    if (error2 instanceof Error && "code" in error2 && error2.code === "ENOENT") return null;
    throw error2;
  }
}

// src/helper.ts
var HELPER = fileURLToPath(import.meta.url);
var TICK_MS = 1e3;
var CLOSED_GRACE_MS = 5e3;
var CLEAR_TIMEOUT_MS = 1e3;
var REPO_MS = 5 * 6e4;
var ownerPath = (directory2) => join7(directory2, "helper.json");
function readOwner(directory2) {
  try {
    const value = JSON.parse(readFileSync4(ownerPath(directory2), "utf8"));
    return isRecord(value) && typeof value.pid === "number" && typeof value.herdr === "number" && typeof value.build === "number" ? { pid: value.pid, herdr: value.herdr, build: value.build } : null;
  } catch {
    return null;
  }
}
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error2) {
    return error2 instanceof Error && "code" in error2 && error2.code === "EPERM";
  }
}
var buildId = () => statSync2(HELPER).mtimeMs;
var detach = (directory2, args) => spawn(process.execPath, args, { cwd: directory2, detached: true, stdio: "ignore", windowsHide: true }).unref();
function start(directory2) {
  if (isCheckDue(directory2)) detach(directory2, [HELPER, "--check", directory2]);
  const herdr = process.ppid;
  const owner = readOwner(directory2);
  if (owner && owner.herdr === herdr && owner.build === buildId() && isAlive(owner.pid)) return;
  detach(directory2, ["--max-semi-space-size=1", HELPER, "--run", directory2, String(herdr)]);
}
async function run(directory2, herdr) {
  const log = (message) => console.error(message);
  writeFileSync2(ownerPath(directory2), JSON.stringify({ pid: process.pid, herdr, build: buildId() }));
  const config = loadConfig(join7(directory2, "config.json"), log);
  const registry = createAgentRegistry({ overrides: config.agents, log });
  const transport = createDiscordPresence(config.clientId);
  let state = null;
  let present = false;
  const readState = () => {
    let source;
    try {
      source = readFileSync4(join7(directory2, "state.json"), "utf8");
    } catch (error2) {
      if (error2 instanceof Error && "code" in error2 && error2.code === "ENOENT") present = false;
      return state;
    }
    present = true;
    return state = parseHerdrState(source) ?? state;
  };
  let repo = null;
  const session = createSession({
    readState,
    transport,
    registry,
    lookup: async (agentId, cwd) => {
      if (repo?.cwd !== cwd || Date.now() - repo.at >= REPO_MS) repo = { cwd, at: Date.now(), url: await readRepoUrl(cwd) };
      return {
        ...findAgentDetails(agentId, cwd, void 0, registry, config.showTokens),
        model: findAgentModel(agentId, cwd, void 0, registry),
        repoUrl: repo.url
      };
    }
  });
  let written = "";
  const writeStatus = (status) => {
    const next = JSON.stringify(status);
    if (next === written) return;
    const temporary = join7(directory2, `status-${process.pid}.tmp`);
    try {
      writeFileSync2(temporary, next);
      renameSync(temporary, join7(directory2, "status.json"));
      written = next;
      log(next);
    } catch {
      rmSync2(temporary, { force: true });
    }
  };
  let asked = false;
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
    asked = true;
  });
  const owns = () => readOwner(directory2)?.pid === process.pid;
  let closedAt = null;
  while (!asked && owns() && isAlive(herdr)) {
    const status = await session.tick();
    if (!owns()) break;
    writeStatus(status);
    if (present && !readState()?.closed) closedAt = null;
    else if (Date.now() - (closedAt ??= Date.now()) >= CLOSED_GRACE_MS) break;
    await delay(TICK_MS);
  }
  await Promise.race([transport.clear(), delay(CLEAR_TIMEOUT_MS)]);
  await transport.destroy().catch(() => {
  });
  if (owns()) {
    writeStatus({ state: "stopped", error: null });
    rmSync2(ownerPath(directory2), { force: true });
  }
  process.exit(0);
}
var [, , command, directory, argument = ""] = process.argv;
if (directory) {
  mkdirSync2(directory, { recursive: true });
  if (command === "--start") start(directory);
  else if (command === "--run") await run(directory, Number(argument));
  else if (command === "--check" || command === "--update") {
    try {
      await (command === "--check" ? checkForUpdate(directory) : installUpdate(dirname(HELPER), directory, argument));
    } catch (error2) {
      console.error(error2 instanceof Error ? error2.message : String(error2));
      process.exitCode = 1;
    }
  }
}
