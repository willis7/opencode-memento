export { AgentDBClient } from "./agentdb-client.js";
export { createMementoPlugin, MementoPlugin, default as MementoPluginDefault } from "./plugin.js";
export type {
  AgentDBConfig,
  Episode,
  RetrieveOptions,
  StoreOptions,
  MemoryResult,
  StoreResult,
  HealthResult,
} from "./types.js";
export type { MementoPluginOptions } from "./plugin.js";

import { MementoPlugin as DefaultPlugin } from "./plugin.js";
export default DefaultPlugin;
