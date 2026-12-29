import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "chai";
import { type Answer, failure, lang, send } from "./helpers/api";
import { seed, useWorkspaceStorage } from "./helpers/api-suite";

const FOREIGN_ORIGIN = "https://shop.example.org";

/** A storefront with two keys: French lacks one. */
function checkoutWorkspace(id: string): Promise<Answer> {
  return seed(id, {
    locales: ["en", "fr"],
    keys: {
      "checkout.pay": { en: "Pay now", fr: "Payer maintenant" },
      "checkout.cancel": { en: "Cancel order" },
    },
  });
}

describe("[integration] the public translation files over HTTP", () => {
  const storage = useWorkspaceStorage(true);

  it("serves-the-nested-tree: serves a language as its nested tree without the keys it has no text for, and an edit shows on the next read", async () => {
    await checkoutWorkspace("storefront");
    const french = await send("/i18n/storefront/fr.json");
    expect(french.status).to.equal(200);
    expect(french.body).to.deep.equal({
      checkout: { pay: "Payer maintenant" },
    });
    expect(french.headers.get("content-type")).to.match(/^application\/json/);
    expect(french.headers.get("content-language")).to.equal("fr");
    expect((await send("/i18n/storefront/en.json")).body).to.deep.equal({
      checkout: { pay: "Pay now", cancel: "Cancel order" },
    });
    await lang("PUT", "/key", {
      workspace: "storefront",
      path: "checkout.pay",
      values: { fr: "Régler" },
    });
    expect((await send("/i18n/storefront/fr.json")).body).to.deep.equal({
      checkout: { pay: "Régler" },
    });
  });

  it("no-cache-and-no-credentials: asks clients to revalidate and opens the file to any origin without credentials", async () => {
    await checkoutWorkspace("storefront-cors");
    const path = "/i18n/storefront-cors/fr.json";
    const read = await send(path, { headers: { origin: FOREIGN_ORIGIN } });
    expect(read.headers.get("cache-control")).to.equal("no-cache");
    expect(read.headers.get("access-control-allow-origin")).to.equal("*");
    expect(read.headers.get("access-control-allow-credentials")).to.equal(null);
    const preflight = await send(path, {
      method: "OPTIONS",
      headers: {
        origin: FOREIGN_ORIGIN,
        "access-control-request-method": "GET",
      },
    });
    expect(preflight.status).to.equal(204);
    expect(preflight.headers.get("access-control-allow-origin")).to.equal("*");
    expect(preflight.headers.get("access-control-allow-methods")).to.equal(
      "GET,HEAD,OPTIONS",
    );
    const missing = await send("/i18n/storefront-cors/de.json", {
      headers: { origin: FOREIGN_ORIGIN },
    });
    expect([
      missing.status,
      missing.headers.get("access-control-allow-origin"),
    ]).to.deep.equal([404, "*"]);
  });

  it("an-unchanged-file-is-not-sent-again: answers 304 without a body to a client that holds the current file, and 200 with the new text after an edit", async () => {
    await checkoutWorkspace("storefront-tag");
    const path = "/i18n/storefront-tag/fr.json";
    const tag = (await send(path)).headers.get("etag") ?? "";
    for (const held of [tag, `"older", ${tag}`, `W/${tag}`]) {
      const again = await send(path, { headers: { "if-none-match": held } });
      expect([again.status, again.body], held).to.deep.equal([304, ""]);
      const tagTheClientHolds = held.startsWith("W/") ? held : tag;
      expect(again.headers.get("etag"), held).to.equal(tagTheClientHolds);
      expect(again.headers.get("access-control-allow-origin")).to.equal("*");
    }
    await lang("PUT", "/key", {
      workspace: "storefront-tag",
      path: "checkout.pay",
      values: { fr: "Régler" },
    });
    const edited = await send(path, { headers: { "if-none-match": tag } });
    expect([edited.status, edited.body]).to.deep.equal([
      200,
      { checkout: { pay: "Régler" } },
    ]);
  });

  it("a-file-edited-by-hand-is-served-anew: answers the new text under a new tag to a client that holds the file as it was, not a 304 from a tag kept since the first read", async () => {
    await checkoutWorkspace("storefront-hand");
    const path = "/i18n/storefront-hand/fr.json";
    const tag = (await send(path)).headers.get("etag") ?? "";
    const messages = { checkout: { pay: "Régler la commande" } };
    writeFileSync(
      join(storage.folder("storefront-hand"), "fr.json"),
      JSON.stringify(messages),
    );
    const edited = await send(path, { headers: { "if-none-match": tag } });
    expect([edited.status, edited.body]).to.deep.equal([200, messages]);
    expect(edited.headers.get("etag")).to.be.a("string").and.not.equal(tag);
  });

  it("unknown-workspace-or-locale-is-404: answers 404 for a missing workspace or language, not for a valid language with no texts yet", async () => {
    await seed("storefront-empty", { locales: ["en", "fr"] });
    expect(failure(await send("/i18n/nowhere/fr.json"))).to.deep.equal([
      404,
      "unknown_locale",
    ]);
    expect((await send("/i18n/storefront-empty/de.json")).status).to.equal(404);
    const empty = await send("/i18n/storefront-empty/fr.json");
    expect([empty.status, empty.body]).to.deep.equal([200, {}]);
  });

  it("private-workspaces-are-not-public: never serves the project files or the installed modules", async () => {
    for (const id of ["default", "modules"])
      expect((await send(`/i18n/${id}/en.json`)).status, id).to.equal(404);
  });

  it("workspace-ids-are-case-insensitive: reads the same file for a workspace id in capitals", async () => {
    await checkoutWorkspace("storefront-case");
    const answer = await send("/i18n/STOREFRONT-CASE/fr.json");
    expect([answer.status, answer.body]).to.deep.equal([
      200,
      { checkout: { pay: "Payer maintenant" } },
    ]);
  });

  it("a-region-without-a-file-is-served-its-language: serves the fr file with Content-Language fr for fr-BE when the workspace has no fr-BE", async () => {
    await seed("region", {
      locales: ["en", "fr"],
      keys: { "a.b": { en: "x", fr: "y" } },
    });
    const served = await send("/i18n/region/fr-BE.json");
    expect(served.status).to.equal(200);
    expect(served.body).to.deep.equal({ a: { b: "y" } });
    expect(served.headers.get("content-language")).to.equal("fr");
  });
});
