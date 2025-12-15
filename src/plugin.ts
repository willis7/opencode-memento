import type { Plugin } from "@opencode-ai/plugin";
import { tool, type ToolContext } from "@opencode-ai/plugin/tool";
import { AgentDBClient } from "./agentdb-client.js";
import type { AgentDBConfig } from "./types.js";

let primedContext: string | null = null;

export interface MementoPluginOptions extends AgentDBConfig {
  primeOnSessionStart?: boolean;
  primeResultCount?: number;
}

const DEFAULT_OPTIONS: Required<MementoPluginOptions> = {
  dbPath: "./agentdb.db",
  dimension: 384,
  embeddingModel: "all-MiniLM-L6-v2",
  embeddingProvider: "transformers",
  primeOnSessionStart: true,
  primeResultCount: 5,
};

export function createMementoPlugin(
  options: MementoPluginOptions = {}
): Plugin {
  const config = { ...DEFAULT_OPTIONS, ...options };

  return async () => {
    console.log("[Memento] Plugin initializing...");

    const client = new AgentDBClient({
      dbPath: config.dbPath,
      dimension: config.dimension,
      embeddingModel: config.embeddingModel,
      embeddingProvider: config.embeddingProvider,
    });

    let currentSessionId: string | null = null;

    const cliPath = client.getCliPath();
    if (!cliPath) {
      console.error("[Memento] AgentDB CLI not found - install agentdb package");
    } else {
      console.log(`[Memento] CLI: ${cliPath}`);
      console.log(`[Memento] Database: ${client.getDbPath()}`);
      try {
        await client.initialize();
      } catch (error) {
        console.error(
          "[Memento] Failed to initialize:",
          error instanceof Error ? error.message : error
        );
      }
    }

    return {
      event: async ({ event }) => {
        if (event.type === "session.created") {
          const session = event.properties.info;
          currentSessionId = session.id;

          console.log(`[Memento] Session created: ${session.id}`);

          if (!client.isInitialized()) {
            try {
              await client.initialize();
            } catch (error) {
              console.error(
                "[Memento] Failed to initialize on session start:",
                error instanceof Error ? error.message : error
              );
              return;
            }
          }

          if (config.primeOnSessionStart && session.title) {
            console.log(`[Memento] Priming context for: "${session.title}"`);

            const result = await client.retrieve({
              task: session.title,
              k: config.primeResultCount,
            });

            if (result.success && result.synthesizedContext) {
              primedContext = result.synthesizedContext;
              console.log("[Memento] Context primed with relevant memories");
            } else {
              console.log("[Memento] No relevant prior memories found");
            }
          }
        }
      },

      tool: {
        search_memory: tool({
          description: `Search the ReasoningBank for past solutions, code patterns, or lessons learned. 
Use this proactively when:
- Starting a complex task to check for prior solutions
- Hitting an error to see if similar issues were solved before
- Implementing a pattern you've used previously
- Looking for best practices from past work

Returns synthesized context from similar past experiences.`,
          args: {
            query: tool.schema
              .string()
              .describe(
                "Search query describing what you're looking for (e.g., 'authentication bug fix', 'React state management pattern')"
              ),
            max_results: tool.schema
              .number()
              .optional()
              .describe("Maximum number of results to retrieve (default: 10)"),
          },
          async execute(args: { query: string; max_results?: number }) {
            const k = args.max_results ?? 10;
            let result = "";

            if (primedContext) {
              result += "## Primed Session Context\n";
              result += primedContext + "\n\n";
            }

            const memories = await client.retrieve({
              task: args.query,
              k,
            });

            if (memories.success && memories.synthesizedContext) {
              result += "## Retrieved Memories\n";
              result += memories.synthesizedContext;
              return result || "Relevant memories retrieved successfully.";
            }

            if (result) {
              return result + "\n\nNo additional memories found for the specific query.";
            }

            return (
              memories.error ||
              "No relevant memories found. This might be a new type of problem."
            );
          },
        }),

        save_learning: tool({
          description: `Save a 'Reflexion' (lesson learned) to memory. 
Call this ONLY after successfully fixing a difficult bug or mastering a new pattern.

This stores your experience so you can recall it in future sessions when facing similar challenges.

Guidelines for when to save:
- After fixing a non-trivial bug (not simple typos)
- After implementing a complex pattern successfully
- After discovering a useful workaround or best practice
- After learning something that took significant effort

Do NOT save for trivial fixes or common knowledge.`,
          args: {
            task_name: tool.schema
              .string()
              .describe(
                "Short, descriptive name for the task/problem solved (e.g., 'OAuth2 PKCE authentication fix')"
              ),
            lesson: tool.schema
              .string()
              .describe(
                "The key insight or lesson learned. Be specific about what worked and why."
              ),
            success_rating: tool.schema
              .number()
              .min(0)
              .max(1)
              .describe(
                "How successful was the solution? 0.0 = failed, 0.5 = partial, 1.0 = complete success"
              ),
          },
          async execute(
            args: { task_name: string; lesson: string; success_rating: number },
            context: ToolContext
          ) {
            const sessionId = context.sessionID || currentSessionId || "opencode-session";

            const storeResult = await client.store({
              sessionId,
              task: args.task_name,
              reward: args.success_rating,
              success: args.success_rating >= 0.5,
              critique: args.lesson,
            });

            if (storeResult.success) {
              return `Lesson saved successfully!

**Task:** ${args.task_name}
**Success Rating:** ${(args.success_rating * 100).toFixed(0)}%
**Lesson:** ${args.lesson}

This experience will be recalled when you encounter similar problems in future sessions.`;
            }

            return `Failed to save lesson: ${storeResult.message}

You may want to try again or check if AgentDB is properly configured.`;
          },
        }),

        get_primed_context: tool({
          description: `Get any memory context that was automatically retrieved when this session started.
Use this if you want to review what memories were primed based on the session's initial prompt.`,
          args: {},
          async execute() {
            if (primedContext) {
              return `## Primed Context (from session start)\n\n${primedContext}`;
            }
            return "No context was primed for this session. Use search_memory to find relevant past experiences.";
          },
        }),
      },
    };
  };
}

export const MementoPlugin = createMementoPlugin();

export default MementoPlugin;
