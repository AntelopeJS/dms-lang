import { currentUrl, drawnRows, footerGap, heatTone, scrollRows } from "../../files.mjs";
import { clickUntil, fieldValue, freshId, lang, list, pick, seedWorkspace, workspacesDir } from "../../lang.mjs";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

/** @typedef {import("../../lang.mjs").Ctx} Ctx */

/**
 * @param {Ctx} ctx The journey
 * @param {string} id The workspace
 * @param {Record<string, Record<string, string>>} en English texts by namespace then key
 * @param {Record<string, Record<string, string>>} fr French texts by namespace then key
 */
async function importTrees(ctx, id, en, fr) {
  await lang(ctx, "import the trees", "POST", "/import", { format: "dms-lang.workspace", version: 1, id, defaultLocale: "en", locales: [{ code: "en" }, { code: "fr" }], messages: { en, fr } });
}

/** Rules a doc sweep found asserted nowhere: batches, tones, base issues, closers. */
export const roundNineMatrix = [
  {
    id: "rows-are-drawn-in-batches-of-100",
    title: "one namespace of 250 keys draws 100 rows, then 200, then 250 as the end of the list scrolls into view",
    entryPoint: "/modules/lang/translations",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "batch");
      /** @type {Record<string, string>} */
      const ns = {};
      for (let n = 0; n < 250; n += 1) ns[`k${String(n).padStart(3, "0")}`] = `Text ${n}`;
      await importTrees(ctx, id, { all: ns }, { all: {} });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/translations?workspace=${id}`);
      await tab.visible({ role: "button", name: "Open all.k000 in the panel" });
      const first = await drawnRows(tab);
      const second = await scrollRows(tab);
      const third = await scrollRows(tab);
      await ctx.verify("100, then 200, then 250 rows", [ctx.holds("first batch is 100 rows (the group header takes a slot)", first >= 95 && first <= 100, String(first)), ctx.holds("second batch is 200", second >= 195 && second <= 200, String(second)), ctx.equal("third batch", third, 250)]);
    },
  },
  {
    id: "issues-tab-holds-a-base-text-that-does-not-compile",
    title: "a key whose base text does not compile is an issue of the base language and is listed under Issues; a valid base is not",
    entryPoint: "/modules/lang/translations?filter=issues",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "badbase");
      await importTrees(ctx, id, { a: { broken: "Pay {price", fine: "Fine" } }, { a: { broken: "Payer", fine: "Bien" } }).catch(() => undefined);
      const made = await lang(ctx, "read the keys", "GET", `/flat?workspace=${id}`);
      if (made.status !== 200) {
        await seedWorkspace(ctx, id, { locales: ["en", "fr"], keys: { "a.fine": { en: "Fine", fr: "Bien" } } });
        writeFileSync(join(workspacesDir(ctx, id), "en.json"), `${JSON.stringify({ a: { broken: "Pay {price", fine: "Fine" } }, null, "\t")}\n`);
      }
      const flat = await lang(ctx, "read the keys again", "GET", `/flat?workspace=${id}`);
      const broken = list(flat.body, "rows").find((row) => row.key === "a.broken");
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/translations?workspace=${id}&filter=issues`);
      await ctx.verify("the broken base text is an issue of en and listed", [
        ctx.equal("issues", broken?.issues, ["en"]),
        tab.visible({ role: "button", name: "Open a.broken in the panel" }),
        tab.visible({ role: "button", name: "Open a.fine in the panel" }, { hidden: true }),
      ]);
    },
  },
  {
    id: "overridden-badge-opens-the-override",
    title: "in the installed modules a click on the Overridden badge opens the override in the project files",
    entryPoint: "/modules/lang/translations?workspace=modules",
    async run(/** @type {Ctx} */ ctx) {
      await lang(ctx, "override a module text", "PUT", "/key", { workspace: "default", path: "dms.button.save_changes", values: { fr: "Enregistrer mes changements" } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto("/modules/lang/translations?workspace=modules&q=dms.button.save_changes");
      await tab.visible({ role: "button", name: "Overridden" });
      await tab.click({ role: "button", name: "Overridden" });
      await tab.visible({ role: "heading", name: "dms.button.save_changes" });
      await ctx.verify("the project files open on the key", [
        ctx.holds("workspace and key in the URL", /workspace=default/.test(currentUrl(tab)) && /key=dms\.button\.save_changes/.test(currentUrl(tab)), currentUrl(tab)),
        tab.shows(/Enregistrer mes changements/),
      ]);
      await lang(ctx, "drop the override", "DELETE", "/key/override", { workspace: "default", path: "dms.button.save_changes", locales: ["fr"] });
    },
  },
  {
    id: "the-tabs-are-named-incomplete-and-missing",
    title: "the status tab reads Incomplete over several languages and Missing when one language is counted",
    entryPoint: "/modules/lang/translations",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "tabs");
      await seedWorkspace(ctx, id, { locales: ["en", "fr", "de"], keys: { "a.one": { en: "One" } } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/translations?workspace=${id}`);
      await ctx.verify("every language: Incomplete", [tab.visible({ role: "radio", name: "Incomplete 1" })]);
      await tab.goto(`/modules/lang/translations?workspace=${id}&missingIn=fr&filter=missing`);
      await ctx.verify("one language: Missing", [tab.visible({ role: "radio", name: "Missing 1" })]);
    },
  },
  {
    id: "key-panel-closers-save-the-changed-language",
    title: "closing the key panel with a click outside saves the changed language first",
    entryPoint: "/modules/lang/translations?key=",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "closers");
      await seedWorkspace(ctx, id, { locales: ["en", "fr"], keys: { "a.z": { en: "Z" } } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/translations?workspace=${id}&key=a.z`);
      await clickUntil(tab, { role: "textbox", name: "Français" }, { role: "heading", name: "a.z" });
      await tab.fill({ role: "textbox", name: "Français" }, "fr a.z");
      await tab.page.mouse.click(5, 300);
      await ctx.verify("closing by a click outside saved the text", [ctx.equal("fr", await eventuallyValue(ctx, id, "a.z"), "fr a.z")]);
    },
  },
];

/**
 * @param {Ctx} ctx The journey
 * @param {string} id The workspace
 * @param {string} key The key
 * @returns {Promise<unknown>} The French text once stored, or what is there after a few reads
 */
async function eventuallyValue(ctx, id, key) {
  let value;
  for (let attempt = 0; attempt < 8 && value === undefined; attempt += 1) {
    value = pick((await lang(ctx, `read ${key}`, "GET", `/row?workspace=${id}&key=${key}`)).body, "row", "values", "fr");
    if (value === undefined) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return value;
}

export const roundNineOverview = [
  {
    id: "heatmap-tones-switch-at-90-and-60",
    title: "a heatmap cell is green from 90%, amber from 60 to 89% and red below 60%",
    entryPoint: "/modules/lang/overview",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "tone");
      /** @type {Record<string, Record<string, string>>} */
      const en = {};
      /** @type {Record<string, Record<string, string>>} */
      const fr = {};
      /** @type {[string, number][]} */
      const shares = [["n90", 9], ["n80", 8], ["n60", 6], ["n50", 5]];
      for (const [ns, translated] of shares) {
        en[ns] = {};
        fr[ns] = {};
        for (let n = 0; n < 10; n += 1) {
          en[ns][`k${n}`] = `T${n}`;
          if (n < translated) fr[ns][`k${n}`] = `F${n}`;
        }
      }
      en.n89 = {};
      fr.n89 = {};
      for (let n = 0; n < 100; n += 1) {
        en.n89[`k${n}`] = `T${n}`;
        if (n < 89) fr.n89[`k${n}`] = `F${n}`;
      }
      await importTrees(ctx, id, en, fr);
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/overview?workspace=${id}`);
      await tab.visible({ role: "link", name: /^n90 · Français/ });
      await ctx.verify("90 is green, 89 and 80 and 60 amber, 50 red", [
        ctx.equal("90", await heatTone(tab, /^n90 · Français/), "success"),
        ctx.equal("89", await heatTone(tab, /^n89 · Français/), "warning"),
        ctx.equal("80", await heatTone(tab, /^n80 · Français/), "warning"),
        ctx.equal("60", await heatTone(tab, /^n60 · Français/), "warning"),
        ctx.equal("50", await heatTone(tab, /^n50 · Français/), "error"),
      ]);
    },
  },
];

export const roundNineQueue = [
  {
    id: "s-and-p-typed-in-the-field-are-text",
    title: "typing s and p in the text field writes the letters and does not skip or go back",
    entryPoint: "/modules/lang/language?locale=fr",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "typing");
      await seedWorkspace(ctx, id, { locales: ["en", "fr"], keys: { "a.one": { en: "Bye" }, "a.two": { en: "Hi" } } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/language?workspace=${id}&locale=fr`);
      await tab.fill({ role: "textbox", name: "Bye" }, "");
      await tab.page.getByRole("textbox", { name: "Bye" }).pressSequentially("sp");
      await ctx.verify("the letters are in the field of the same key", [ctx.equal("field", await fieldValue(tab, { role: "textbox", name: "Bye" }), "sp"), tab.visible({ role: "textbox", name: "Hi" }, { hidden: true })]);
    },
  },
];

export const roundNinePanel = [
  {
    id: "key-panel-footer-stays-on-the-bottom-edge",
    title: "the footer of the key panel sits on the drawer's bottom edge whether the key has two languages or six",
    entryPoint: "/modules/lang/translations?key=",
    async run(/** @type {Ctx} */ ctx) {
      const few = freshId(ctx, "foot");
      const many = freshId(ctx, "feet");
      await seedWorkspace(ctx, few, { locales: ["en", "fr"], keys: { "a.b": { en: "x" } } });
      await seedWorkspace(ctx, many, { locales: ["en", "fr", "de", "es", "it", "pt"], keys: { "a.b": { en: "x" } } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      const gaps = [];
      for (const id of [few, many]) {
        await tab.goto(`/modules/lang/translations?workspace=${id}&key=a.b`);
        await tab.visible({ role: "heading", name: "a.b" });
        await tab.page.waitForTimeout(1500);
        gaps.push(await footerGap(tab, "a.b", "Save"));
      }
      await ctx.verify("the Save button is within 40 px of the drawer's bottom in both", [ctx.holds("gaps", gaps.every((gap) => gap >= 0 && gap <= 40), gaps.join(", "))]);
    },
  },
];
