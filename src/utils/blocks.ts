import { basename } from "node:path";
import { ownValue } from "./own-value";
import type { KeyValueListItem } from "@antelopejs/interface-dms/base/key-value-list";
import type { StatGroupItem } from "@antelopejs/interface-dms/base/stat-group";
import type {
  BlockText,
  ComposedText,
  Tone,
} from "@antelopejs/interface-dms/base/types";
import { findWorkspace } from "./catalog";
import { getTranslationConfig } from "./config";
import { LANG_TEXTS } from "./constants";
import { coveragePercent } from "./coverage";
import { percentParam } from "./languages";
import { findLocale } from "./locale-codes";
import { type FlatResult, needsReview, resolveFlat } from "./resolve";
import {
  countTranslated,
  sumMissing,
  targetCoverage,
  targetLocales,
} from "./summary";
import type { WorkspaceSummary } from "./workspaces";

const NAMESPACE_SEPARATOR = ".";
const HIGH_COVERAGE = 90;
const MID_COVERAGE = 60;
const NO_VALUE = "—";

export interface BlockItems<T> {
  items: T[];
}

function counted(key: string, value: number): ComposedText {
  return {
    key: `${LANG_TEXTS}.${key}`,
    params: { n: { type: "count", value } },
  };
}

function percent(value: number): ComposedText {
  return {
    key: `${LANG_TEXTS}.common.value`,
    params: { value: percentParam(value) },
  };
}

/** A number written in the reader's format ("2,439"). */
function amount(value: number): ComposedText {
  return {
    key: `${LANG_TEXTS}.common.value`,
    params: { value: { type: "number", value } },
  };
}

function namespaceCount(flat: FlatResult): number {
  return new Set(flat.rows.map((row) => row.key.split(NAMESPACE_SEPARATOR)[0]))
    .size;
}

/** Nothing to translate reads neutral, not as a success. */
function missingTone(missing: number, hasWork: boolean): Tone {
  if (!hasWork) return "neutral";
  return missing > 0 ? "warning" : "success";
}

/** How many namespaces the keys sit in, and next to it how many have no base text: the translators have nothing to start from. */
function keysDetail(
  flat: FlatResult,
): Pick<StatGroupItem, "detail" | "detailTone"> {
  const namespaces = counted("kpis.keys_detail", namespaceCount(flat));
  if (!flat.baseMissing) return { detail: namespaces };
  return {
    detail: {
      key: `${LANG_TEXTS}.kpis.keys_detail_base_missing`,
      params: {
        namespaces,
        missing: counted("kpis.keys_base_missing", flat.baseMissing),
      },
    },
    detailTone: "warning",
  };
}

function kpiItems(flat: FlatResult): StatGroupItem[] {
  const targets = targetLocales(flat).length;
  const missing = sumMissing(flat);
  const coverage = targetCoverage(flat);
  return [
    {
      id: "languages",
      icon: "i-ph-globe",
      tone: "primary",
      eyebrow: `$${LANG_TEXTS}.kpis.languages`,
      value: flat.locales.length,
      detail: counted("kpis.languages_detail", targets),
    },
    {
      id: "keys",
      icon: "i-ph-key",
      tone: "neutral",
      eyebrow: `$${LANG_TEXTS}.kpis.keys`,
      value: flat.totalKeys,
      ...keysDetail(flat),
    },
    {
      id: "missing",
      icon: "i-ph-warning",
      tone: missingTone(missing, coverage !== undefined),
      eyebrow: `$${LANG_TEXTS}.kpis.missing`,
      value: missing,
      detail: counted("kpis.missing_detail", targets),
    },
    {
      id: "coverage",
      icon: "i-ph-chart-bar",
      tone: "primary",
      eyebrow: `$${LANG_TEXTS}.kpis.coverage`,
      value: coverage === undefined ? NO_VALUE : percent(coverage),
      detail: `$${LANG_TEXTS}.kpis.coverage_detail`,
    },
  ];
}

/** The four headline figures of an existing workspace (Overview). */
export function workspaceKpis(workspace: string): BlockItems<StatGroupItem> {
  return { items: kpiItems(resolveFlat(workspace)) };
}

function folderOf(summary: WorkspaceSummary): BlockText {
  return summary.kind === "added"
    ? `${basename(getTranslationConfig().workspacesDir)}/${summary.id}`
    : { key: `${LANG_TEXTS}.workspace_kinds.${summary.kind}.folder` };
}

function detailItems(summary: WorkspaceSummary): KeyValueListItem[] {
  const items: KeyValueListItem[] = [];
  if (summary.description) {
    items.push({
      id: "description",
      label: `$${LANG_TEXTS}.workspace_details.description_label`,
      value: summary.description,
    });
  }
  if (summary.type) {
    items.push({
      id: "type",
      label: `$${LANG_TEXTS}.workspace_details.type_label`,
      value: `$${LANG_TEXTS}.workspace_types.${summary.type}`,
    });
  }
  return items;
}

/** Description, kind, size and folder of a workspace (workspace settings). */
export function workspaceAbout(
  workspace: string,
): BlockItems<KeyValueListItem> {
  const summary = findWorkspace(workspace);
  const flat = resolveFlat(summary.id);
  return {
    items: [
      ...detailItems(summary),
      {
        id: "kind",
        label: `$${LANG_TEXTS}.about.kind`,
        value: `$${LANG_TEXTS}.workspace_kinds.${summary.kind}.kind`,
      },
      {
        id: "editable",
        label: `$${LANG_TEXTS}.about.editable`,
        value: `$${LANG_TEXTS}.about.${summary.editable ? "yes" : "no"}`,
        tone: summary.editable ? "success" : "warning",
      },
      {
        id: "keys",
        label: `$${LANG_TEXTS}.about.keys`,
        value: amount(flat.totalKeys),
      },
      {
        id: "strings",
        label: `$${LANG_TEXTS}.about.strings`,
        value: amount(countTranslated(flat)),
      },
      {
        id: "folder",
        label: `$${LANG_TEXTS}.about.folder`,
        value: folderOf(summary),
        type: "mono",
      },
    ],
  };
}

function coverageTone(coverage: number): Tone {
  if (coverage >= HIGH_COVERAGE) return "success";
  if (coverage >= MID_COVERAGE) return "warning";
  return "error";
}

function countIssues(flat: FlatResult, locale: string): number {
  return flat.rows.filter((row) => needsReview(row, locale)).length;
}

/** The raw figures of one language of a workspace: what the Language page shows. */
export interface LocaleFigures {
  total: number;
  translated: number;
  missing: number;
  coverage: number;
  /** Texts to review: an issue, or translated from an older base text. */
  issues: number;
}

export function localeFigures(flat: FlatResult, locale: string): LocaleFigures {
  const missing = ownValue(flat.localeMissing, locale) ?? 0;
  const translated = flat.rows.length - missing;
  return {
    total: flat.rows.length,
    translated,
    missing,
    coverage: coveragePercent(translated, flat.rows.length),
    issues: countIssues(flat, locale),
  };
}

function localeStatItems(flat: FlatResult, locale: string): StatGroupItem[] {
  const { missing, translated, coverage, issues } = localeFigures(flat, locale);
  return [
    {
      id: "coverage",
      icon: "i-ph-chart-donut",
      tone: coverageTone(coverage),
      eyebrow: `$${LANG_TEXTS}.progress.coverage`,
      value: percent(coverage),
      detail: counted("progress.coverage_detail", flat.rows.length),
    },
    {
      id: "translated",
      icon: "i-ph-check-circle",
      tone: "success",
      eyebrow: `$${LANG_TEXTS}.progress.translated`,
      value: translated,
    },
    {
      id: "missing",
      icon: "i-ph-warning",
      tone: missingTone(missing, flat.rows.length > 0),
      eyebrow: `$${LANG_TEXTS}.progress.missing`,
      value: missing,
    },
    {
      id: "issues",
      icon: "i-ph-brackets-curly",
      tone: issues ? "error" : "success",
      eyebrow: `$${LANG_TEXTS}.progress.issues`,
      value: issues,
    },
  ];
}

/**
 * Translated, missing and texts to review (an issue, or translated from an
 * older base text: see {@link needsReview}) of one language of an existing
 * workspace (Language page), the code matched on its canonical form (`fr-fr`
 * is `fr-FR`).
 */
export function localeStats(
  workspace: string,
  requested: string,
): BlockItems<StatGroupItem> {
  const flat = resolveFlat(workspace);
  const locale = findLocale(flat.locales, requested);
  return { items: locale === undefined ? [] : localeStatItems(flat, locale) };
}
