import {
  IsHTTPResult,
  ReadBody,
  type RequestContext,
  SetParameterProvider,
} from "@antelopejs/interface-api";
import { MakeParameterAndPropertyDecorator } from "@antelopejs/interface-core/decorators";
import { errorStatus, fail } from "./errors";
import { type JsonValue, parseJson } from "./json";

function parseBody(raw: Buffer): JsonValue {
  const text = raw.toString().trim();
  if (text === "") return {};
  try {
    return parseJson(text);
  } catch {
    return fail("invalid_body", {}, "invalid_json");
  }
}

const MEBIBYTE = 1024 * 1024;

/**
 * {@link ReadBody}, whose refusal of a large body is a plain text the dashboard
 * cannot translate: a route that raised its limit names it instead.
 */
async function readBody(context: RequestContext, limit?: number) {
  try {
    return await ReadBody(context, limit);
  } catch (error) {
    const isTooLarge =
      IsHTTPResult(error) &&
      error.getStatus() === errorStatus("backup_too_large");
    if (limit === undefined || !isTooLarge) throw error;
    return fail("backup_too_large", { params: { limit: limit / MEBIBYTE } });
  }
}

/**
 * The parsed JSON body of a request, for its route schema to validate: a
 * malformed body answers 400 instead of the 500 of `JSONBody`, and one above
 * `limit` bytes 413 (1 MiB when the route names no limit). The route that names
 * one reads a backup, so its 413 says so with the limit.
 */
export const JsonBody = MakeParameterAndPropertyDecorator(
  (target, key, index, limit?: number) => {
    SetParameterProvider(target, key, index, (context: RequestContext) =>
      readBody(context, limit).then(parseBody),
    );
  },
);
