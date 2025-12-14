import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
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

function findAgentDBCLI(): string {
  const possiblePaths = [
    resolve(dirname(fileURLToPath(import.meta.url)), "../node_modules/.bin/agentdb"),
    resolve(dirname(fileURLToPath(import.meta.url)), "../../node_modules/.bin/agentdb"),
    resolve(process.cwd(), "node_modules/.bin/agentdb"),
  ];

  for (const p of possiblePaths) {
    if (existsSync(p)) {
      return p;
    }
  }

  return "agentdb";
}

export class AgentDBClient {
  private config: Required<AgentDBConfig>;
  private cliPath: string;
  private initialized = false;

  constructor(config: AgentDBConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.cliPath = findAgentDBCLI();
  }

  private async runCLI(args: string[]): Promise<CLIResult> {
    return new Promise((resolve) => {
      const env = {
        ...process.env,
        AGENTDB_PATH: this.config.dbPath,
      };

      const proc = spawn(this.cliPath, args, {
        env,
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
        resolve({
          success: false,
          output: "",
          error: `Failed to spawn agentdb CLI: ${error.message}`,
        });
      });

      proc.on("close", (code) => {
        if (code === 0) {
          resolve({
            success: true,
            output: stdout.trim(),
          });
        } else {
          resolve({
            success: false,
            output: stdout.trim(),
            error: stderr.trim() || `CLI exited with code ${code}`,
          });
        }
      });
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    const result = await this.runCLI([
      "init",
      "--dimension",
      String(this.config.dimension),
      "--preset",
      "medium",
    ]);

    if (!result.success && !result.error?.includes("already")) {
      console.warn(`[AgentDB] Init warning: ${result.error}`);
    }

    this.initialized = true;
  }

  async checkHealth(): Promise<HealthResult> {
    const result = await this.runCLI(["db", "stats"]);

    if (result.success) {
      return {
        healthy: true,
        initialized: true,
      };
    }

    if (result.error?.includes("not found") || result.error?.includes("ENOENT")) {
      return {
        healthy: false,
        initialized: false,
        error: "AgentDB CLI not found. Ensure agentdb is installed.",
      };
    }

    return {
      healthy: false,
      initialized: this.initialized,
      error: result.error,
    };
  }

  async retrieve(options: RetrieveOptions): Promise<MemoryResult> {
    const args = [
      "reflexion",
      "retrieve",
      options.task,
    ];

    if (options.k) {
      args.push(String(options.k));
    }

    if (options.minReward !== undefined) {
      args.push(String(options.minReward));
    }

    if (options.onlyFailures) {
      args.push("true");
    }

    if (options.onlySuccesses) {
      args.push("false", "true");
    }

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

  close(): void {
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }
}
