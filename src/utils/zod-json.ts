import type { HTTPBody } from "@antelopejs/interface-api";
import type { ZodIssue } from "zod";
import { parseJson } from "./json";

/**
 * zod's issues as the JSON value `JSON.stringify` writes for them, so a body
 * holding it serializes byte for byte as one holding the issues, a union's
 * branch issues (`errors`) included.
 */
export function zodIssuesJson(issues: readonly ZodIssue[]): HTTPBody {
  return parseJson(JSON.stringify(issues));
}
