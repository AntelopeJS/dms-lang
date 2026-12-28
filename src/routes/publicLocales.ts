import { createHash } from "node:crypto";
import {
  Context,
  Controller,
  Get,
  HandlerPriority,
  HTTPResult,
  Parameter,
  Prefix,
  type RequestContext,
} from "@antelopejs/interface-api";
import { PUBLIC_PATH } from "../utils/constants";
import { errorResult } from "../utils/errors";
import type { JsonObject } from "../utils/json";
import { readWorkspaceLocale } from "../utils/workspaces";

const JSON_SUFFIX_RE = /\.json$/i;
const ANY_ORIGIN = "*";
const ALLOWED_METHODS = "GET,HEAD,OPTIONS";
const PREFLIGHT_MAX_AGE = "86400";
const CACHE_POLICY = "no-cache";
const NOT_MODIFIED = 304;
const WEAK_TAG_RE = /^W\//;
/** Runs before the CORS middleware of the api module (HIGHEST), so its origin list does not apply here. */
const BEFORE_API_CORS = HandlerPriority.HIGHEST - 1;

/** Opens the public files to any origin, without credentials, whatever the CORS config of the api module. */
function openToAnyOrigin(response: HTTPResult): void {
  response.removeHeader("Access-Control-Allow-Credentials");
  response.removeHeader("Vary");
  response.addHeader("Access-Control-Allow-Origin", ANY_ORIGIN);
}

function entityTag(body: string): string {
  return `"${createHash("sha1").update(body).digest("base64url")}"`;
}

const keptTags = new WeakMap<JsonObject, string>();

function tagOf(messages: JsonObject): string {
  const kept = keptTags.get(messages);
  if (kept !== undefined) return kept;
  const tag = entityTag(JSON.stringify(messages));
  keptTags.set(messages, tag);
  return tag;
}

/** Whether an `If-None-Match` header lists `tag`, also as the weak tag a compressing proxy turns it into. */
function listsTag(header: string | undefined, tag: string): boolean {
  const tags = header?.split(",") ?? [];
  return tags.some((listed) => listed.trim().replace(WEAK_TAG_RE, "") === tag);
}

/** The translation files of the added workspaces, public and readable from any site. */
export class PublicLocalesController extends Controller(PUBLIC_PATH) {
  @Prefix("options", "/:workspace/:locale", BEFORE_API_CORS)
  preflight() {
    const response = new HTTPResult(204, null);
    openToAnyOrigin(response);
    response.addHeader("Access-Control-Allow-Methods", ALLOWED_METHODS);
    response.addHeader("Access-Control-Allow-Headers", ANY_ORIGIN);
    response.addHeader("Access-Control-Max-Age", PREFLIGHT_MAX_AGE);
    return response;
  }

  @Get("/:workspace/:locale")
  locale(
    @Context() context: RequestContext,
    @Parameter("workspace", "param") workspace: string,
    @Parameter("locale", "param") rawLocale: string,
    @Parameter("if-none-match", "header") knownTags: string | undefined,
  ) {
    openToAnyOrigin(context.response);
    context.response.addHeader("Cache-Control", CACHE_POLICY);
    const locale = rawLocale.replace(JSON_SUFFIX_RE, "");
    const served = readWorkspaceLocale(workspace, locale);
    if (served === null)
      return errorResult("unknown_locale", { workspace, locale });
    context.response.addHeader("Content-Language", served.code);
    const tag = tagOf(served.messages);
    context.response.addHeader("ETag", tag);
    if (listsTag(knownTags, tag)) return new HTTPResult(NOT_MODIFIED, null);
    return new HTTPResult(
      200,
      JSON.stringify(served.messages),
      "application/json",
    );
  }
}
