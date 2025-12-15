# OpenCode Memento Architecture

This document provides visual diagrams to help understand how opencode-memento works.

## Table of Contents

- [System Overview](#system-overview)
- [Component Architecture](#component-architecture)
- [Session Lifecycle](#session-lifecycle)
- [Memory Operations](#memory-operations)
- [Data Model](#data-model)

---

## System Overview

The high-level architecture showing how opencode-memento integrates with OpenCode and AgentDB:

```mermaid
flowchart TB
    subgraph OpenCode["OpenCode Runtime"]
        Agent["AI Agent"]
        PluginSystem["Plugin System"]
    end
    
    subgraph Memento["opencode-memento"]
        Plugin["MementoPlugin"]
        Client["AgentDBClient"]
        Tools["Tools<br/>search_memory<br/>save_learning<br/>get_primed_context"]
    end
    
    subgraph AgentDB["AgentDB"]
        CLI["AgentDB CLI"]
        ReasoningBank["ReasoningBank<br/>(Reflexion Store)"]
        VectorIndex["Vector Index<br/>(Embeddings)"]
        SQLite["SQLite Database"]
    end
    
    Agent <-->|"uses tools"| Tools
    PluginSystem -->|"loads"| Plugin
    Plugin -->|"manages"| Tools
    Plugin -->|"creates"| Client
    Client -->|"spawns processes"| CLI
    CLI -->|"reads/writes"| ReasoningBank
    ReasoningBank -->|"stores"| SQLite
    ReasoningBank -->|"indexes"| VectorIndex
    VectorIndex -->|"persists"| SQLite

    style OpenCode fill:#e1f5fe
    style Memento fill:#fff3e0
    style AgentDB fill:#f3e5f5
```

---

## Component Architecture

Detailed view of the internal components and their relationships:

```mermaid
classDiagram
    class MementoPlugin {
        -config: MementoPluginOptions
        -client: AgentDBClient
        -currentSessionId: string
        -primedContext: string
        +event(event): void
        +tool.search_memory()
        +tool.save_learning()
        +tool.get_primed_context()
    }
    
    class AgentDBClient {
        -config: AgentDBConfig
        -cliPath: string
        -absoluteDbPath: string
        -initialized: boolean
        +initialize(): Promise
        +retrieve(options): Promise~MemoryResult~
        +store(options): Promise~StoreResult~
        +checkHealth(): Promise~HealthResult~
        +getCritiqueSummary(): Promise~string~
        +close(): void
        -runCLI(args): Promise~CLIResult~
        -ensureDbDirectory(): void
    }
    
    class Episode {
        +id: number
        +sessionId: string
        +task: string
        +critique: string
        +reward: number
        +success: boolean
        +createdAt: string
        +similarity: number
    }
    
    class AgentDBConfig {
        +dbPath: string
        +dimension: number
        +embeddingModel: string
        +embeddingProvider: string
    }
    
    class MementoPluginOptions {
        +primeOnSessionStart: boolean
        +primeResultCount: number
    }
    
    MementoPlugin --> AgentDBClient : creates & uses
    MementoPlugin --> MementoPluginOptions : configured by
    AgentDBClient --> AgentDBConfig : configured by
    AgentDBClient ..> Episode : retrieves/stores
    MementoPluginOptions --|> AgentDBConfig : extends
```

---

## Session Lifecycle

### Plugin Initialization

What happens when OpenCode loads the plugin:

```mermaid
sequenceDiagram
    autonumber
    participant OC as OpenCode
    participant Plugin as MementoPlugin
    participant Client as AgentDBClient
    participant CLI as AgentDB CLI
    participant DB as SQLite DB

    OC->>Plugin: Load plugin
    activate Plugin
    Plugin->>Plugin: Merge config with defaults
    Plugin->>Client: new AgentDBClient(config)
    activate Client
    Client->>Client: findAgentDBCLI()
    Client-->>Plugin: client instance
    deactivate Client
    
    Plugin->>Client: getCliPath()
    alt CLI found
        Client-->>Plugin: "/path/to/agentdb"
        Plugin->>Plugin: Log CLI path
        Plugin->>Client: initialize()
        activate Client
        Client->>Client: ensureDbDirectory()
        Client->>CLI: agentdb init [dbPath] --dimension 384
        activate CLI
        CLI->>DB: CREATE TABLE IF NOT EXISTS...
        DB-->>CLI: OK
        CLI-->>Client: Success
        deactivate CLI
        Client-->>Plugin: initialized
        deactivate Client
    else CLI not found
        Client-->>Plugin: null
        Plugin->>Plugin: Log error: CLI not found
    end
    
    Plugin-->>OC: Plugin ready (with tools)
    deactivate Plugin
```

### Session Start & Memory Priming

What happens when a user starts a new session:

```mermaid
sequenceDiagram
    autonumber
    participant User
    participant OC as OpenCode
    participant Plugin as MementoPlugin
    participant Client as AgentDBClient
    participant CLI as AgentDB CLI
    participant DB as SQLite DB

    User->>OC: Start session with prompt
    OC->>Plugin: event(session.created)
    activate Plugin
    Plugin->>Plugin: Store session.id
    Plugin->>Plugin: Log session created
    
    alt primeOnSessionStart enabled AND session has title
        Plugin->>Plugin: Log "Priming context for: [title]"
        Plugin->>Client: retrieve({ task: session.title, k: 5 })
        activate Client
        Client->>CLI: agentdb reflexion retrieve [title] --k 5 --synthesize-context
        activate CLI
        CLI->>DB: Vector similarity search
        DB-->>CLI: Matching episodes
        CLI->>CLI: Synthesize context from episodes
        CLI-->>Client: Synthesized context string
        deactivate CLI
        Client-->>Plugin: MemoryResult { success, synthesizedContext }
        deactivate Client
        
        alt memories found
            Plugin->>Plugin: Store primedContext
            Plugin->>Plugin: Log "Context primed"
        else no memories
            Plugin->>Plugin: Log "No relevant memories"
        end
    end
    
    Plugin-->>OC: Event handled
    deactivate Plugin
    OC-->>User: Session ready (with primed context)
```

---

## Memory Operations

### Searching Memory

When the AI agent searches for relevant past experiences:

```mermaid
sequenceDiagram
    autonumber
    participant Agent as AI Agent
    participant Tool as search_memory
    participant Plugin as MementoPlugin
    participant Client as AgentDBClient
    participant CLI as AgentDB CLI
    participant DB as SQLite DB

    Agent->>Tool: search_memory({ query, max_results })
    activate Tool
    
    Tool->>Tool: Check for primedContext
    
    Tool->>Client: retrieve({ task: query, k: max_results })
    activate Client
    Client->>CLI: agentdb reflexion retrieve [query] --k [k] --synthesize-context
    activate CLI
    
    CLI->>DB: Generate embedding for query
    CLI->>DB: Vector similarity search in ReasoningBank
    DB-->>CLI: Top K similar episodes
    CLI->>CLI: Synthesize context from episodes
    CLI-->>Client: Synthesized context string
    deactivate CLI
    
    Client-->>Tool: MemoryResult
    deactivate Client
    
    Tool->>Tool: Build result string
    Note over Tool: Combines primed context<br/>+ retrieved memories
    
    Tool-->>Agent: Formatted memory context
    deactivate Tool
```

### Saving a Learning

When the AI agent saves a lesson learned (reflexion):

```mermaid
sequenceDiagram
    autonumber
    participant Agent as AI Agent
    participant Tool as save_learning
    participant Plugin as MementoPlugin
    participant Client as AgentDBClient
    participant CLI as AgentDB CLI
    participant DB as SQLite DB

    Agent->>Tool: save_learning({ task_name, lesson, success_rating })
    activate Tool
    
    Tool->>Tool: Get sessionId from context
    Tool->>Tool: Determine success (rating >= 0.5)
    
    Tool->>Client: store({ sessionId, task, reward, success, critique })
    activate Client
    
    Client->>CLI: agentdb reflexion store [sessionId] [task] [reward] [success] [critique]
    activate CLI
    
    CLI->>DB: Generate embedding for task
    CLI->>DB: INSERT episode into ReasoningBank
    CLI->>DB: Index embedding in vector store
    DB-->>CLI: OK
    CLI-->>Client: Success
    deactivate CLI
    
    Client-->>Tool: StoreResult { success: true }
    deactivate Client
    
    Tool-->>Agent: "Lesson saved successfully!"
    deactivate Tool
```

### Getting Primed Context

Retrieving the auto-loaded session context:

```mermaid
sequenceDiagram
    autonumber
    participant Agent as AI Agent
    participant Tool as get_primed_context
    participant Plugin as MementoPlugin

    Agent->>Tool: get_primed_context()
    activate Tool
    
    alt primedContext exists
        Tool-->>Agent: "## Primed Context\n\n[context]"
    else no primed context
        Tool-->>Agent: "No context was primed. Use search_memory..."
    end
    
    deactivate Tool
```

---

## Data Model

### Episode Structure

The core data entity stored in the ReasoningBank:

```mermaid
erDiagram
    EPISODE {
        int id PK "Auto-generated ID"
        string sessionId "Session identifier"
        string task "Task description (indexed for search)"
        string critique "Lesson learned / reflexion"
        float reward "Success rating 0.0-1.0"
        boolean success "Task completed successfully"
        string input "Optional: Input context"
        string output "Optional: Output/result"
        int latencyMs "Optional: Execution time"
        int tokensUsed "Optional: Token count"
        datetime createdAt "Timestamp"
    }
    
    VECTOR_INDEX {
        int episodeId FK "Links to episode"
        blob embedding "384-dim vector"
        float similarity "Computed at query time"
    }
    
    EPISODE ||--|| VECTOR_INDEX : "has embedding"
```

### Configuration Flow

How configuration options flow through the system:

```mermaid
flowchart LR
    subgraph User["User Config"]
        UserOpts["createMementoPlugin({<br/>  dbPath: './memory.db',<br/>  dimension: 384,<br/>  primeOnSessionStart: true,<br/>  primeResultCount: 5<br/>})"]
    end
    
    subgraph Defaults["Default Config"]
        DefOpts["DEFAULT_OPTIONS:<br/>  dbPath: './agentdb.db'<br/>  dimension: 384<br/>  embeddingModel: 'all-MiniLM-L6-v2'<br/>  embeddingProvider: 'transformers'<br/>  primeOnSessionStart: true<br/>  primeResultCount: 5"]
    end
    
    subgraph Merged["Merged Config"]
        FinalOpts["Final Config<br/>(User overrides defaults)"]
    end
    
    subgraph Components["Component Distribution"]
        PluginConfig["Plugin Config<br/>primeOnSessionStart<br/>primeResultCount"]
        ClientConfig["Client Config<br/>dbPath<br/>dimension<br/>embeddingModel<br/>embeddingProvider"]
    end
    
    UserOpts --> FinalOpts
    DefOpts --> FinalOpts
    FinalOpts --> PluginConfig
    FinalOpts --> ClientConfig
```

---

## Tool Invocation Flow

Complete flow showing how an AI agent interacts with the memory system:

```mermaid
flowchart TD
    subgraph Session["Session Lifecycle"]
        Start([Session Start]) --> Prime{Prime enabled?}
        Prime -->|Yes| Retrieve[Retrieve memories<br/>for session title]
        Prime -->|No| Ready
        Retrieve --> Store[Store primed context]
        Store --> Ready[Session Ready]
    end
    
    subgraph Tools["Available Tools"]
        Ready --> Agent{AI Agent<br/>Decision}
        Agent -->|"Need past experience"| Search[search_memory]
        Agent -->|"Solved something"| Save[save_learning]
        Agent -->|"Check session context"| Get[get_primed_context]
    end
    
    subgraph Operations["Database Operations"]
        Search --> QueryDB[(Query<br/>ReasoningBank)]
        Save --> WriteDB[(Write to<br/>ReasoningBank)]
        Get --> Memory[(In-memory<br/>primed context)]
        
        QueryDB --> |"Synthesized context"| Response[Return to Agent]
        WriteDB --> |"Success/Failure"| Response
        Memory --> |"Primed context"| Response
    end
    
    Response --> Agent

    style Session fill:#e8f5e9
    style Tools fill:#fff3e0
    style Operations fill:#e3f2fd
```

---

## File Structure

```
opencode-memento/
├── src/
│   ├── index.ts          # Public exports
│   ├── plugin.ts         # MementoPlugin & tools
│   ├── agentdb-client.ts # AgentDB CLI wrapper
│   └── types.ts          # TypeScript interfaces
├── docs/
│   └── architecture.md   # This file
├── package.json
├── tsconfig.json
├── README.md
└── QUICKSTART.md
```

---

## Key Concepts

### Reflexion-Based Learning

The plugin implements the **Reflexion** pattern where AI agents:

1. **Experience** - Work through tasks and problems
2. **Reflect** - Analyze what worked and what didn't
3. **Store** - Save insights as "episodes" in the ReasoningBank
4. **Recall** - Retrieve relevant past experiences for new tasks

### Vector Similarity Search

Memories are retrieved using semantic similarity:

1. Task descriptions are converted to 384-dimensional vectors
2. Queries are embedded using the same model
3. Cosine similarity finds the most relevant past experiences
4. Results are synthesized into actionable context

### Session Priming

When `primeOnSessionStart` is enabled:

1. The session title/prompt is used as a search query
2. Relevant past experiences are automatically retrieved
3. This context is cached and available via `get_primed_context`
4. The AI agent starts with institutional knowledge
