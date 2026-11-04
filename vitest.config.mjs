import { configDefaults, defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // Los worktrees de Claude Code viven en .claude/worktrees y duplicarian los tests
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
})
