import { dashboardSession, freshId, raw, renderedUrl, resetProjectFiles, seedWorkspace } from "../../lang.mjs";

/** @typedef {import("../../lang.mjs").Ctx} Ctx */

/** Journeys of the project files that read the server's render. */
export const projectFileJourneys = [
  {
    id: "pages-arrive-rendered-by-the-server",
    title: "the frontend server renders the matrix and the queue filled, and a page opened without ?workspace= is sent by the server for the workspace used last, else the project files",
    entryPoint: "GET /modules/lang/translations and /modules/lang/language on the dashboard origin, without a browser",
    async run(/** @type {Ctx} */ ctx) {
      resetProjectFiles(ctx);
      const id = freshId(ctx, "ssr");
      await seedWorkspace(ctx, id, { locales: ["en", "fr"], keys: { "deck.title": { en: "Rendered deck", fr: "Pont rendu" }, "deck.empty": { en: "Nothing rendered yet" } } });
      const cookie = await dashboardSession(ctx);
      const matrix = await raw(ctx, "read the matrix as the server sends it", { origin: "web", path: `/modules/lang/translations?workspace=${id}`, headers: { cookie } });
      ctx.record(matrix.folder, [
        ctx.equal("status", matrix.status, 200),
        ctx.holds("the rows are in the markup", matrix.text.includes("Open deck.title in the panel") && matrix.text.includes("Open deck.empty in the panel"), String(matrix.text.length)),
        ctx.holds("with their texts", matrix.text.includes("Pont rendu"), ""),
      ]);
      const queue = await raw(ctx, "read the queue as the server sends it", { origin: "web", path: `/modules/lang/language?workspace=${id}&locale=fr`, headers: { cookie } });
      ctx.record(queue.folder, [ctx.equal("status", queue.status, 200), ctx.holds("the first missing key and its base text are in the page", queue.text.includes("deck.empty") && queue.text.includes("Nothing rendered yet"), String(queue.text.length))]);
      const last = await raw(ctx, "open the matrix without a workspace, the last one used being the new one", { origin: "web", path: "/modules/lang/translations", headers: { cookie: `${cookie}; dms-lang-workspace=${id}` } });
      const never = await raw(ctx, "open the matrix without a workspace, none used before", { origin: "web", path: "/modules/lang/translations", headers: { cookie } });
      ctx.record(last.folder, [ctx.equal("the server sends the workspace used last", renderedUrl(last.text), `/modules/lang/translations?workspace=${id}`), ctx.holds("filled with its rows", last.text.includes("Open deck.title in the panel"), "")]);
      ctx.record(never.folder, [ctx.equal("the server sends the project files", renderedUrl(never.text), "/modules/lang/translations?workspace=default"), ctx.holds("filled with their rows", never.text.includes("Open shop.title in the panel"), "")]);
    },
  },
];
