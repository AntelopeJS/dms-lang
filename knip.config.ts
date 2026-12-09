import { antelopeKnipConfig } from "@antelopejs/tooling-configs/knip";

export default antelopeKnipConfig({
  /** The docs scenes are loaded by `antelopejs-capture`, not imported. */
  entry: ["docs/captures.ts"],
  project: ["tests/**/*.mjs", "docs/**/*.ts"],
  ignore: [".amp/**"],
  /**
   * tests/backend-boundary.test.mjs imports Vite as the installed renderer
   * resolves it, not from the root.
   */
  ignoreDependencies: ["vite"],
});
