import { randomUUID } from "node:crypto";
import { internal } from "@antelopejs/interface-dms-automation";
import type {
  ActionType,
  ExecutionCtx,
  JsonObject,
  JsonValue,
  ProcedureOrigin,
  TriggerType,
} from "@antelopejs/interface-dms-automation";
import { getTranslationConfig, setTranslationConfig } from "../../utils/config";

/** The procedure a test step runs in. */
export const PROCEDURE_ID = "procedure-lang-test";

/** The name of the procedure a test step runs in. */
export const PROCEDURE_NAME = "Lang test procedure";

export function stepCtx(dryRun = false): ExecutionCtx {
  return {
    procedureId: PROCEDURE_ID,
    procedureName: PROCEDURE_NAME,
    runId: `run-${randomUUID()}`,
    nodeId: "node-1",
    dryRun,
    log: () => undefined,
  };
}

/** Runs an action as a procedure step does: its dry run in a test run, `execute` otherwise. */
export async function step(
  action: ActionType<JsonObject, JsonObject>,
  input: JsonObject,
  dryRun = false,
): Promise<JsonObject> {
  if (dryRun) {
    if (!action.dryRun) throw new Error(`${action.id} has no dry run`);
    return action.dryRun(input, stepCtx(true));
  }
  const ctx = stepCtx();
  return internal.RunAsProcedureOrigin(
    {
      procedureId: ctx.procedureId,
      procedureName: PROCEDURE_NAME,
      runId: ctx.runId,
      chain: [],
    },
    () => action.execute(input, ctx),
  );
}

/** The message `work` fails with, or `"no failure"` when it succeeds. */
export async function failureOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
    return "no failure";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** What an armed trigger received, its handle, and how to disarm it. */
export interface Capture<TPayload, THandle> {
  received: TPayload[];
  /** The origin each payload was emitted with, in the order of `received`. */
  origins: (ProcedureOrigin | undefined)[];
  handle: THandle;
  stop: () => Promise<void>;
}

/** Arms `trigger` with `config` and keeps every payload it emits. */
export async function capture<TConfig, TPayload extends JsonValue, THandle>(
  trigger: TriggerType<TConfig, TPayload, THandle>,
  config: TConfig,
): Promise<Capture<TPayload, THandle>> {
  const received: TPayload[] = [];
  const origins: (ProcedureOrigin | undefined)[] = [];
  const handle = await trigger.activate(config, (payload, origin) => {
    received.push(payload);
    origins.push(origin);
  });
  return { received, origins, handle, stop: () => trigger.deactivate(handle) };
}

/** Runs `work` with Lang editing switched to `editable`, then switches it back. */
export async function withEditable<T>(
  editable: boolean,
  work: () => Promise<T>,
): Promise<T> {
  const previous = getTranslationConfig();
  setTranslationConfig({ ...previous, editable });
  try {
    return await work();
  } finally {
    setTranslationConfig(previous);
  }
}
