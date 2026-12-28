import { isJsonObject } from "./product/index.mjs";

/** @typedef {import("./product/index.mjs").JsonObject} JsonObject */

/**
 * A deep copy of a catalog.
 *
 * @param {JsonObject} data A catalog
 * @returns {JsonObject} Its copy
 */
export function clone(data) {
  /** @type {JsonObject} */
  const next = {};
  for (const [name, value] of Object.entries(data)) next[name] = isJsonObject(value) ? clone(value) : value;
  return next;
}
