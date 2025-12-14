# opencode-memento

Persistent memory plugin for OpenCode using AgentDB's ReasoningBank for reflexion-based learning.

## Installation

```bash
npm install opencode-memento
```

## Usage

### As an OpenCode Plugin

```typescript
import { createMementoPlugin } from "opencode-memento";

const plugin = createMementoPlugin({
  dbPath: "./my-memory.db",
  dimension: 384,
  primeOnSessionStart: true,
  primeResultCount: 5,
});
```

Or use the default configuration:

```typescript
import { MementoPlugin } from "opencode-memento";
```

### Standalone AgentDB Client

```typescript
import { AgentDBClient } from "opencode-memento";

const client = new AgentDBClient({
  dbPath: "./agentdb.db",
  dimension: 384,
});

await client.initialize();

// Store a learning
await client.store({
  sessionId: "session-123",
  task: "Fix OAuth2 authentication",
  reward: 0.95,
  success: true,
  critique: "Used PKCE flow for better security",
});

// Retrieve relevant memories
const result = await client.retrieve({
  task: "authentication implementation",
  k: 10,
});

if (result.success) {
  console.log(result.synthesizedContext);
}

client.close();
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `dbPath` | string | `"./agentdb.db"` | Path to SQLite database file |
| `dimension` | number | `384` | Vector embedding dimension |
| `embeddingModel` | string | `"all-MiniLM-L6-v2"` | Embedding model name |
| `embeddingProvider` | string | `"transformers"` | Embedding provider |
| `primeOnSessionStart` | boolean | `true` | Auto-retrieve memories on session start |
| `primeResultCount` | number | `5` | Number of memories to prime |

## Plugin Tools

The plugin provides three tools for the AI agent:

### `search_memory`

Search the ReasoningBank for past solutions, code patterns, or lessons learned.

### `save_learning`

Save a reflexion (lesson learned) to memory after successfully solving a problem.

### `get_primed_context`

Get any memory context that was automatically retrieved when the session started.

## License

MIT
