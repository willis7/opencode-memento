/**
 * Type definitions for opencode-memento
 */

/**
 * Episode data structure for storing reflexion memories
 */
export interface Episode {
  id?: number;
  sessionId: string;
  task: string;
  input?: string;
  output?: string;
  critique?: string;
  reward: number;
  success: boolean;
  latencyMs?: number;
  tokensUsed?: number;
  createdAt?: string;
  similarity?: number;
}

/**
 * Query options for retrieving memories
 */
export interface RetrieveOptions {
  task: string;
  k?: number;
  onlyFailures?: boolean;
  onlySuccesses?: boolean;
  minReward?: number;
}

/**
 * Options for storing a reflexion
 */
export interface StoreOptions {
  sessionId: string;
  task: string;
  reward: number;
  success: boolean;
  critique?: string;
  input?: string;
  output?: string;
  latencyMs?: number;
  tokensUsed?: number;
}

/**
 * Configuration for AgentDB client initialization
 */
export interface AgentDBConfig {
  /**
   * Path to the database file
   * @default "./agentdb.db"
   */
  dbPath?: string;

  /**
   * Vector embedding dimension
   * @default 384
   */
  dimension?: number;

  /**
   * Embedding model to use
   * @default "all-MiniLM-L6-v2"
   */
  embeddingModel?: string;

  /**
   * Embedding provider
   * @default "transformers"
   */
  embeddingProvider?: string;
}

/**
 * Result from memory retrieval with synthesized context
 */
export interface MemoryResult {
  success: boolean;
  episodes: Episode[];
  synthesizedContext?: string;
  error?: string;
}

/**
 * Result from storing a reflexion
 */
export interface StoreResult {
  success: boolean;
  episodeId?: number;
  message: string;
}

/**
 * Health check result
 */
export interface HealthResult {
  healthy: boolean;
  initialized: boolean;
  episodeCount?: number;
  error?: string;
}
