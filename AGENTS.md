# Agent Guidelines

## Commands
- Build: `npm run build` or `yarn build`
- Lint: `npm run lint` or `yarn lint`
- Type check: `npm run typecheck` or `yarn typecheck`
- Test all: `npm test` or `yarn test`
- Test single file: `npm test -- --testNamePattern="filename"` or `yarn test filename`

## Code Style
- Use ES modules with import/export syntax
- Follow existing file naming conventions (kebab-case for files, PascalCase for components)
- Use TypeScript for all new files - prefer explicit types over `any`
- Handle errors with try/catch blocks and proper error logging
- Use meaningful variable and function names
- Keep functions small and focused on single responsibility
- Add JSDoc comments for complex functions
- Follow existing code formatting (use Prettier if configured)

## Rules
- Never commit secrets, API keys, or sensitive data
- Write tests for new features and bug fixes
- Follow Git commit message conventions
- Ensure all tests pass before submitting changes