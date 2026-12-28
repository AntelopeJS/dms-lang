const fs = require("node:fs");
const path = require("node:path");
const { AddFrontendModule } = require("@antelopejs/interface-dms/page");
const { SubscribeMessage } = require("@antelopejs/interface-dms/realtime");

/** The topic the docs tell a module of its own to subscribe to. */
const TRANSLATIONS_TOPIC = "dms-lang.translations";

/** One JSON line per message the backend hears on {@link TRANSLATIONS_TOPIC}, as a third-party subscriber would. */
const HEARD = path.join(process.env.HOME ?? ".", "e2e-realtime-heard.jsonl");

/** Registers the project's own frontend module, flagged as the writable application layer. */
async function construct() {
  await AddFrontendModule({
    name: "e2e-app-frontend-vue",
    sourcePath: path.join(__dirname, "frontend-vue"),
    renderer: { name: "vue", version: "3" },
    configKey: "e2eApp",
    priority: 1,
    options: { dmsI18nAppLayer: true },
  });
  SubscribeMessage(TRANSLATIONS_TOPIC, (message) => {
    fs.appendFile(HEARD, `${JSON.stringify({ topic: message.topic, type: message.type, payload: message.payload })}\n`, () => undefined);
  });
}

module.exports = { construct };
