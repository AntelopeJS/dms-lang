import { roundTenNames } from "./parts/round10.mjs";
import { freshId, guarded, lang, pick, seedWorkspace } from "../lang.mjs";

/** @typedef {import("../lang.mjs").Ctx} Ctx */

/** The languages of a workspace: what a removal costs and how the pages name them. */
export const journeys = guarded([
  {
    id: "remove-a-language",
    title: "the confirmation of a removal names the file and the public URL on the dashboard's origin",
    entryPoint: "GET /api/lang/translations/languages/<workspace>/<code>/removal-confirm",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "atlas");
      await seedWorkspace(ctx, id, { locales: ["en", "fr", "de"], keys: { "home.title": { en: "Home", fr: "Accueil", de: "Start" } } });
      const confirm = await lang(ctx, "ask what removing French costs", "GET", `/languages/${id}/fr/removal-confirm`);
      await ctx.verify("the confirmation names the file and the public URL it removes", [
        ctx.status(confirm, 200),
        ctx.equal("file", pick(confirm.body, "params", "file"), "fr.json"),
        ctx.equal("url", pick(confirm.body, "params", "url"), `${ctx.state.webUrl}/i18n/${id}/fr.json`),
      ]);
    },
  },
  ...roundTenNames,
]);
