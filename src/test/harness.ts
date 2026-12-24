import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@antelopejs/interface-core/config";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { SETUP_TOKEN } from "./setup-token";

const API_PORT = 5021;
const LOCAL_BUILD_COMMAND = process.env.DMS_PREBUILT ? [] : ["pnpm build"];
const JWT_SECRET = "test-jwt-secret-at-least-32-bytes-long";
const HTML_RENDER_SECRET = "test-html-render-secret";
const MONGO_BINARY_VERSION = "8.0.8";

process.env.DMS_SETUP_TOKEN = SETUP_TOKEN;

let mongod: MongoMemoryReplSet;
let storageDir: string;

export default defineConfig({
  name: "dms-lang-test",
  cacheFolder: ".antelope/cache",
  logging: {
    channelFilter: {
      "*": "warn",
    },
  },
  modules: {
    local: {
      source: {
        type: "local",
        path: ".",
        installCommand: LOCAL_BUILD_COMMAND,
      },
      config: {},
    },
    dms: {
      source: {
        type: "local",
        path: "playground/node_modules/@antelopejs/dms",
      },
      config: {
        /**
         * No frontend server runs here: the dashboard URL is the API, whose
         * paths the front proxy serves unchanged.
         */
        clientBaseUrl: `http://127.0.0.1:${API_PORT}`,
        auth: {
          jwtSecret: JWT_SECRET,
        },
        /**
         * Outside development, which the test run is not, dms 0.10 refuses
         * to start without a render secret of its own.
         */
        htmlRender: {
          serviceSecret: HTML_RENDER_SECRET,
        },
      },
    },
    mongodb: {
      source: {
        type: "package",
        package: "@antelopejs/mongodb",
        version: "~1.9.4",
      },
    },
    "event-store-database": {
      source: {
        type: "package",
        package: "@antelopejs/event-store-database",
        version: "~0.1.0",
      },
    },
    "auth-jwt": {
      source: {
        type: "package",
        package: "@antelopejs/auth-jwt",
        version: "1.3.0",
      },
      config: {
        secret: JWT_SECRET,
      },
    },
    "file-storage-local": {
      source: {
        type: "package",
        package: "@antelopejs/file-storage-local",
        version: "0.3.0",
      },
    },
    nodemailer: {
      source: {
        type: "package",
        package: "@antelopejs/nodemailer",
        version: "0.0.16",
      },
      config: {
        host: "127.0.0.1",
        port: 0,
        secure: false,
        defaults: { from: "dms-lang@test.local" },
      },
    },
    api: {
      source: { type: "local", path: "node_modules/@antelopejs/api" },
      config: {
        publicBaseUrl: `http://127.0.0.1:${API_PORT}`,
        servers: [{ protocol: "http", host: "127.0.0.1", port: API_PORT }],
      },
    },
  },
  test: {
    folder: "dist/test",
    async setup() {
      mongod = await MongoMemoryReplSet.create({
        replSet: { count: 1 },
        binary: { version: MONGO_BINARY_VERSION },
      });
      storageDir = await mkdtemp(join(tmpdir(), "dms-lang-test-storage-"));
      return {
        modules: {
          mongodb: {
            config: { url: mongod.getUri(), database: "dms-lang-test" },
          },
          "file-storage-local": {
            config: {
              storagePath: storageDir,
              baseUrl: `http://127.0.0.1:${API_PORT}`,
              defaultVisibility: "private",
            },
          },
        },
      };
    },
    /**
     * Awaited inside ajs's finally: a rejection here would replace the run's
     * real outcome with a teardown stack.
     */
    async cleanup() {
      try {
        if (mongod) await mongod.stop();
      } catch (error) {
        console.warn("failed to stop the in-memory mongo", error);
      }
      try {
        if (storageDir) await rm(storageDir, { recursive: true, force: true });
      } catch (error) {
        console.warn("failed to remove the temporary storage", error);
      }
    },
  },
});
