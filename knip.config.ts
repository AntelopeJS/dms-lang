import { antelopeKnipConfig } from "@antelopejs/tooling-configs/knip";

export default antelopeKnipConfig({
  /** The docs scenes are loaded by `antelopejs-capture`, not imported. */
  entry: ["docs/captures.ts"],
  project: ["tests/**/*.mjs", "docs/**/*.ts"],
  ignore: [".amp/**"],
  /**
   * The frontend tests import Vite as the installed renderer
   * resolves them (tests/helpers/frontend-runtime.mjs,
   * tests/backend-boundary.test.mjs), not from the root.
   */
  ignoreDependencies: ["vite"],
});
