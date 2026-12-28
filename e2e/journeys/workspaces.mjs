import { roundElevenOrder } from "./parts/round11.mjs";
import { roundTenLimits } from "./parts/round10.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { freshId, guarded, lang, list, pick, projectLocalesDir, raw, readLocaleFile, recordRaw, seedWorkspace, workspaceFiles } from "../lang.mjs";

/** @typedef {import("../lang.mjs").Ctx} Ctx */

/** The workspaces a person creates for their other apps: create, describe, rename and delete. */
export const journeys = guarded([
  {
    id: "create-and-list",
    tag: "@smoke",
    title: "a created workspace is listed with its languages, details and public URL, and its files are stored",
    entryPoint: "POST /api/lang/translations/workspace, then GET /workspaces",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "partner");
      const created = await lang(ctx, "create the workspace", "POST", "/workspace", {
        id,
        locale: { code: "en" },
        description: "Texts of the partner app",
        type: "mobile",
      });
      await ctx.verify("the workspace is created with its details", [
        ctx.status(created, 200),
        ctx.equal("the summary", created.body, {
          id,
          kind: "added",
          editable: true,
          defaultLocale: "en",
          locales: [{ code: "en" }],
          description: "Texts of the partner app",
          type: "mobile",
        }),
      ]);
      const listed = await lang(ctx, "list the workspaces", "GET", "/workspaces");
      const all = list(listed.body, "workspaces");
      const entry = all.find((workspace) => workspace.id === id);
      await ctx.verify("the list holds the three kinds of workspace", [
        ctx.status(listed, 200),
        ctx.equal("the kinds, project files first and modules last", all.filter((workspace) => workspace.kind !== "added" || workspace.id === id).map((workspace) => workspace.kind), ["default", "added", "modules"]),
        ctx.equal("the public URL template of the created one", entry?.publicUrl, `${ctx.state.webUrl}/i18n/${id}/{locale}.json`),
        ctx.equal("the project files have no public URL", all.find((workspace) => workspace.id === "default")?.publicUrl, undefined),
        ctx.equal("the modules workspace is read-only", all.find((workspace) => workspace.id === "modules")?.editable, false),
        ctx.equal("the module is editable", pick(listed.body, "editable"), true),
      ]);
      await ctx.verify("the files are stored in the workspaces folder, one JSON file per language", [
        ctx.equal("the folder", workspaceFiles(ctx, id), [".workspace.json", "en.json"]),
        ctx.equal("the English file starts empty", readLocaleFile(ctx, id, "en"), {}),
      ]);
      const edited = await lang(ctx, "describe it again", "PATCH", "/workspace", { id, description: null, type: "" });
      await ctx.verify("an empty type and a null description clear the details", [
        ctx.status(edited, 200),
        ctx.equal("the summary", edited.body, { id, kind: "added", editable: true, defaultLocale: "en", locales: [{ code: "en" }] }),
      ]);
      const badType = await lang(ctx, "set an unknown type", "PATCH", "/workspace", { id, type: "desktop" });
      await ctx.verify("an unknown type is refused", [ctx.status(badType, 400), ctx.equal("code", pick(badType.body, "code"), "invalid_body")]);
    },
  },
  {
    id: "delete-removes-everything",
    title: "deleting a workspace removes its files and its public URL and leaves the other workspaces and the project files alone",
    entryPoint: "DELETE /api/lang/translations/workspace",
    async run(/** @type {Ctx} */ ctx) {
      const doomed = freshId(ctx, "doomed");
      const kept = freshId(ctx, "kept");
      await seedWorkspace(ctx, doomed, { locales: ["en", "fr"], keys: { "a.b": { en: "A", fr: "B" } } });
      await seedWorkspace(ctx, kept, { locales: ["en"], keys: { "a.b": { en: "Kept" } } });
      const before = readFileSync(join(projectLocalesDir(ctx), "app-fr-FR.json"), "utf8");
      const deleted = await lang(ctx, "delete the workspace", "DELETE", "/workspace", { id: doomed });
      const listing = await lang(ctx, "list the workspaces", "GET", "/workspaces");
      /** @type {string[]} */
      const ids = list(listing.body, "workspaces").map((workspace) => workspace.id);
      await ctx.verify("the workspace and its files are gone, the others stay", [
        ctx.status(deleted, 200),
        ctx.equal("its folder", workspaceFiles(ctx, doomed), []),
        ctx.holds("the list drops it", !ids.includes(doomed), ids.join(", ")),
        ctx.holds("the list keeps the other workspace and the project files", ids.includes(kept) && ids.includes("default"), ids.join(", ")),
        ctx.equal("the other workspace's files", workspaceFiles(ctx, kept), [".workspace.json", "en.json"]),
        ctx.equal("the project file is untouched", readFileSync(join(projectLocalesDir(ctx), "app-fr-FR.json"), "utf8"), before),
      ]);
      const gone = await raw(ctx, "read the deleted workspace", { path: `/i18n/${doomed}/fr.json` });
      const still = await raw(ctx, "read the other workspace", { path: `/i18n/${kept}/en.json` });
      recordRaw(ctx, gone, [ctx.equal("the deleted workspace answers 404", gone.status, 404)]);
      recordRaw(ctx, still, [ctx.equal("the other workspace answers its texts", still.json, { a: { b: "Kept" } })]);
      const twice = await lang(ctx, "delete it again", "DELETE", "/workspace", { id: doomed });
      await ctx.verify("deleting again says the workspace is unknown", [ctx.equal("answer", [twice.status, pick(twice.body, "code")], [404, "unknown_workspace"])]);
    },
  },
  {
    id: "dialog-checks-the-name-live",
    title: "the New workspace dialog tells a taken name and a reserved or malformed one before anything is created",
    entryPoint: "/modules/lang/workspaces?action=new-workspace",
    async run(/** @type {Ctx} */ ctx) {
      const taken = freshId(ctx, "taken");
      await seedWorkspace(ctx, taken);
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto("/modules/lang/workspaces?action=new-workspace");
      await tab.fill({ role: "textbox", name: "Workspace name" }, taken);
      await ctx.verify("a taken name is named as existing", [tab.shows(new RegExp(`a workspace named ${taken} already exists`, "i"))]);
      for (const reserved of ["default", "modules", "two words"]) {
        await tab.fill({ role: "textbox", name: "Workspace name" }, reserved);
        await ctx.verify(`"${reserved}" gets the naming rule`, [tab.shows(/lowercase letters, digits, dashes and underscores; default and modules are reserved/i)]);
      }
      await tab.fill({ role: "textbox", name: "Workspace name" }, freshId(ctx, "free"));
      await ctx.verify("a free name is announced as available", [tab.shows(/is available/i)]);
    },
  },
  ...roundTenLimits,
  ...roundElevenOrder,
]);
