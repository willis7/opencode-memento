import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync } from "node:fs";
import type {
  AgentDBConfig,
  RetrieveOptions,
  StoreOptions,
  MemoryResult,
  StoreResult,
  HealthResult,
} from "./types.js";

interface CLIResult {
  success: boolean;
  output: string;
  error?: string;
}

const DEFAULT_CONFIG: Required<AgentDBConfig> = {
  dbPath: "./agentdb.db",
  dimension: 384,
  embeddingModel: "all-MiniLM-L6-v2",
  embeddingProvider: "transformers",
};

function findAgentDBCLI(): string | null {
  const searchPaths = [
    resolve(process.cwd(), "node_modules/.bin/agentdb"),
    resolve(process.cwd(), "node_modules/agentdb/dist/cli/agentdb-cli.js"),
  ];

  try {
    const moduleDir = dirname(fileURLToPath(import.meta.url));
    searchPaths.push(
      resolve(moduleDir, "../node_modules/.bin/agentdb"),
      resolve(moduleDir, "../node_modules/agentdb/dist/cli/agentdb-cli.js"),
      resolve(moduleDir, "../../node_modules/.bin/agentdb"),
      resolve(moduleDir, "../../node_modules/agentdb/dist/cli/agentdb-cli.js"),
    );
  } catch {
    // ignore if import.meta.url resolution fails
  }

  for (const p of searchPaths) {
    if (existsSync(p)) {
      return p;
    }
  }

  return null;
}

export class AgentDBClient {
  private config: Required<AgentDBConfig>;
  private cliPath: string | null;
  private absoluteDbPath: string;
  private initialized = false;

  constructor(config: AgentDBConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.cliPath = findAgentDBCLI();
    this.absoluteDbPath = resolve(process.cwd(), this.config.dbPath);
  }

  private ensureDbDirectory(): void {
    const dbDir = dirname(this.absoluteDbPath);
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
    }
  }

  private async runCLI(args: string[]): Promise<CLIResult> {
    if (!this.cliPath) {
      return {
        success: false,
        output: "",
        error: "AgentDB CLI not found in node_modules",
      };
    }

    this.ensureDbDirectory();

    return new Promise((resolvePromise) => {
      const env = {
        ...process.env,
        AGENTDB_PATH: this.absoluteDbPath,
      };

      const isJsFile = this.cliPath!.endsWith(".js");
      const command = isJsFile ? "node" : this.cliPath!;
      const cmdArgs = isJsFile ? [this.cliPath!, ...args] : args;

      const proc = spawn(command, cmdArgs, {
        env,
        cwd: process.cwd(),
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      proc.stdout?.on("data", (data) => {
        stdout += data.toString();
      });

      proc.stderr?.on("data", (data) => {
        stderr += data.toString();
      });

      proc.on("error", (error) => {
        resolvePromise({
          success: false,
          output: "",
          error: `Failed to spawn agentdb CLI: ${error.message}`,
        });
      });

      proc.on("close", (code) => {
        if (code === 0) {
          resolvePromise({
            success: true,
            output: stdout.trim(),
          });
        } else {
          resolvePromise({
            success: false,
            output: stdout.trim(),
            error: stderr.trim() || stdout.trim() || `CLI exited with code ${code}`,
          });
        }
      });
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    if (!this.cliPath) {
      console.error("[Memento] AgentDB CLI not found - memory features disabled");
      return;
    }

    this.ensureDbDirectory();

    const result = await this.runCLI([
      "init",
      this.absoluteDbPath,
      "--dimension",
      String(this.config.dimension),
      "--preset",
      "medium",
    ]);

    if (!result.success && !result.error?.includes("already exists")) {
      console.error(`[Memento] Init failed: ${result.error}`);
    }

    this.initialized = true;
  }

  async checkHealth(): Promise<HealthResult> {
    if (!this.cliPath) {
      return {
        healthy: false,
        initialized: false,
        error: "AgentDB CLI not found",
      };
    }

    return {
      healthy: true,
      initialized: this.initialized,
    };
  }

  async retrieve(options: RetrieveOptions): Promise<MemoryResult> {
    if (!this.cliPath) {
      return { success: false, episodes: [], error: "AgentDB CLI not found" };
    }

    const args = ["reflexion", "retrieve", options.task];

    if (options.k) {
      args.push("--k", String(options.k));
    }

    if (options.minReward !== undefined) {
      args.push("--min-reward", String(options.minReward));
    }

    if (options.onlyFailures) {
      args.push("--only-failures");
    }

    if (options.onlySuccesses) {
      args.push("--only-successes");
    }

    args.push("--synthesize-context");

    const result = await this.runCLI(args);

    if (!result.success) {
      return {
        success: false,
        episodes: [],
        error: result.error,
      };
    }

    return {
      success: true,
      episodes: [],
      synthesizedContext: result.output,
    };
  }

  async store(options: StoreOptions): Promise<StoreResult> {
    if (!this.cliPath) {
      return { success: false, message: "AgentDB CLI not found" };
    }

    const args = [
      "reflexion",
      "store",
      options.sessionId,
      options.task,
      String(options.reward),
      options.success ? "true" : "false",
    ];

    if (options.critique) {
      args.push(options.critique);
    }

    const result = await this.runCLI(args);

    if (result.success) {
      return {
        success: true,
        message: "Episode stored successfully",
      };
    }

    return {
      success: false,
      message: result.error || "Failed to store episode",
    };
  }

  async getCritiqueSummary(task: string, k = 5): Promise<string | null> {
    if (!this.cliPath) {
      return null;
    }

    const result = await this.runCLI([
      "reflexion",
      "critique-summary",
      task,
      String(k),
    ]);

    if (result.success) {
      return result.output;
    }

    return null;
  }

  getDbPath(): string {
    return this.absoluteDbPath;
  }

  getCliPath(): string | null {
    return this.cliPath;
  }

  close(): void {
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }
}
