# Quickstart: Local Development

## 1. Build the package

```bash
cd /path/to/opencode-memento
npm install
npm run build
```

## 2. Link for local development

```bash
npm link
```

## 3. Set up your project

Create the plugin directory:

```bash
cd /path/to/your/project
mkdir -p .opencode/plugin
```

Create `.opencode/plugin/memento.ts`:

```typescript
import { createMementoPlugin } from "opencode-memento";

export default createMementoPlugin({
  dbPath: "./.opencode/memento.db",
});
```

## 4. Link the package inside .opencode

This keeps dependencies inside `.opencode/` rather than creating `node_modules/` in your project root:

```bash
cd .opencode
npm link opencode-memento
cd ..
```

Your `.opencode/` folder will now contain the linked package alongside OpenCode's own dependencies.

## 5. Run OpenCode

Start OpenCode in your project directory. You should see:

```
[Memento] Plugin initializing...
[Memento] CLI: /path/to/agentdb-cli.js
[Memento] Database: /path/to/project/.opencode/memento.db
```

## Database Files

SQLite uses Write-Ahead Logging (WAL) for better performance, which creates additional files:

```
.opencode/
├── memento.db      # Main database
├── memento.db-wal  # Write-ahead log
└── memento.db-shm  # Shared memory index
```

These are normal. The `-wal` and `-shm` files merge into the main database when closed cleanly.

Add to your `.gitignore`:

```
.opencode/memento.db*
```

## Plugin Tools

- `search_memory` - Search past solutions and patterns
- `save_learning` - Store lessons learned
- `get_primed_context` - View auto-retrieved memories

## Development Workflow

When making changes to opencode-memento:

```bash
cd /path/to/opencode-memento
npm run build
```

Restart OpenCode to pick up changes.

## Troubleshooting

**CLI not found**: Rebuild opencode-memento:
```bash
cd /path/to/opencode-memento
npm install && npm run build
```

**Database in wrong location**: Check `dbPath` in your plugin config.

**Plugin not loading**: Verify `.opencode/plugin/memento.ts` exports a valid plugin.
