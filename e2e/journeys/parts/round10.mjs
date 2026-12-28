import { freshId, seedWorkspace } from "../../lang.mjs";

/** @typedef {import("../../lang.mjs").Ctx} Ctx */

export const roundTenNames = [
  {
    id: "language-names-carry-the-region-only-when-shared",
    title: "a language shows its region (Français (Belgique)) only when another language of the workspace shares it, in the matrix, the heatmap and the queue",
    entryPoint: "/modules/lang/translations, /overview, /language",
    async run(/** @type {Ctx} */ ctx) {
      const shared = freshId(ctx, "share");
      const alone = freshId(ctx, "alone");
      await seedWorkspace(ctx, shared, { locales: ["en", "fr", "fr-BE"], keys: { "a.b": { en: "x" } } });
      await seedWorkspace(ctx, alone, { locales: ["en", "pt-BR"], keys: { "a.b": { en: "x" } } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/translations?workspace=${shared}`);
      await ctx.verify("matrix: both French columns, the regional one named with its region", [
        tab.visible({ role: "columnheader", name: /^Français \d+ missing/ }),
        tab.visible({ role: "columnheader", name: /^Français \(Belgique\) \d+ missing/ }),
      ]);
      await tab.goto(`/modules/lang/overview?workspace=${shared}`);
      await ctx.verify("heatmap: the cell names the region", [tab.visible({ role: "link", name: /^a · Français \(Belgique\): / })]);
      await tab.goto(`/modules/lang/language?workspace=${shared}&locale=fr-BE`);
      await ctx.verify("queue: the title names the region", [tab.shows(/Français \(Belgique\)/)]);
      await tab.goto(`/modules/lang/overview?workspace=${alone}`);
      await ctx.verify("alone, Brazilian Portuguese is plain Português", [tab.visible({ role: "link", name: /^a · Português: / }), tab.visible({ role: "link", name: /Brasil/ }, { hidden: true })]);
    },
  },
];

export const roundTenQueue = [
  {
    id: "keys-of-a-namespace-come-in-key-order",
    title: "within a namespace the queue walks the missing keys in key order: auth.login, then auth.logout",
    entryPoint: "/modules/lang/language?locale=de",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "order");
      await seedWorkspace(ctx, id, { locales: ["en", "de"], keys: { "auth.logout": { en: "Bye" }, "auth.login": { en: "Hello" }, "auth.reset": { en: "Reset" } } });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/language?workspace=${id}&locale=de`);
      await ctx.verify("the first key is auth.login", [tab.visible({ role: "textbox", name: "Hello" })]);
      await tab.fill({ role: "textbox", name: "Hello" }, "Hallo");
      await tab.click({ role: "button", name: /Save & next/ });
      await ctx.verify("then auth.logout", [tab.visible({ role: "textbox", name: "Bye" })]);
      await tab.fill({ role: "textbox", name: "Bye" }, "Tschüss");
      await tab.click({ role: "button", name: /Save & next/ });
      await ctx.verify("then auth.reset", [tab.visible({ role: "textbox", name: "Reset" })]);
    },
  },
];

export const roundTenLimits = [
  {
    id: "up-next-lists-four-keys",
    title: "the queue's Up next lists the next four keys",
    entryPoint: "/modules/lang/language?locale=fr",
    async run(/** @type {Ctx} */ ctx) {
      const id = freshId(ctx, "upnext");
      /** @type {Record<string, Record<string, string>>} */
      const keys = {};
      for (let n = 0; n < 8; n += 1) keys[`a.k${n}`] = { en: `Text${n}` };
      await seedWorkspace(ctx, id, { locales: ["en", "fr"], keys });
      const tab = await ctx.tab("admin");
      await tab.signIn("admin");
      await tab.goto(`/modules/lang/language?workspace=${id}&locale=fr`);
      await ctx.verify("a.k1 to a.k4 are listed, a.k5 is not", [
        tab.visible({ role: "button", name: "a.k1" }),
        tab.visible({ role: "button", name: "a.k4" }),
        tab.visible({ role: "button", name: "a.k5" }, { hidden: true }),
      ]);
    },
  },
];
