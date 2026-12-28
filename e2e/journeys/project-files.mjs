import { guarded, lang } from "../lang.mjs";
import { projectFileJourneys } from "./parts/frontend-modules.mjs";

/** @typedef {import("../lang.mjs").Ctx} Ctx */

/** The project files: the locale files of the application layer, merged and written back where the key lives. */
export const journeys = guarded([
  {
    id: "no-workspace-query-defaults-to-the-project-files",
    title: "a page opened without ?workspace= by someone who never chose one lands on the project files",
    entryPoint: "/modules/lang/overview",
    async run(/** @type {Ctx} */ ctx) {
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto("/modules/lang/overview");
      await ctx.verify("the scope bar names the project files", [tab.shows(/workspace\s*project files/i)]);
      const bare = await lang(ctx, "read the figures with a valueless workspace parameter", "GET", "/kpis?workspace");
      const named = await lang(ctx, "read the figures of the project files", "GET", "/kpis?workspace=default");
      await ctx.verify("a valueless ?workspace reads the project files", [ctx.status(bare, 200), ctx.status(named, 200), ctx.equal("figures", bare.body, named.body)]);
    },
  },
  ...projectFileJourneys,
]);
