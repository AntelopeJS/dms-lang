import type { ProcedureOrigin } from "@antelopejs/interface-dms-automation";

const AUTOMATION_INTERFACE_PACKAGE = "@antelopejs/interface-dms-automation";

export type AutomationInterface =
  typeof import("@antelopejs/interface-dms-automation");

interface ModuleLoadError extends Error {
  code?: string;
}

let automationInterfacePromise:
  | Promise<AutomationInterface | undefined>
  | undefined;
let loadedAutomationInterface: AutomationInterface | undefined;

/** Whether a load error says the optional automation interface package is not installed, and nothing else. */
export function isMissingAutomationInterface(error: ModuleLoadError): boolean {
  const firstLine = error.message.split("\n", 1)[0] ?? "";
  return (
    ["MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND"].includes(error.code ?? "") &&
    (firstLine === `Cannot find module '${AUTOMATION_INTERFACE_PACKAGE}'` ||
      firstLine.startsWith(
        `Cannot find package '${AUTOMATION_INTERFACE_PACKAGE}' imported from `,
      ))
  );
}

async function loadAutomationInterface(): Promise<
  AutomationInterface | undefined
> {
  try {
    loadedAutomationInterface =
      await import("@antelopejs/interface-dms-automation");
    return loadedAutomationInterface;
  } catch (error) {
    if (error instanceof Error && isMissingAutomationInterface(error))
      return undefined;
    throw error;
  }
}

/** The optional automation interface package, or `undefined` when the project does not install it. */
export function getAutomationInterface(): Promise<
  AutomationInterface | undefined
> {
  automationInterfacePromise ??= loadAutomationInterface();
  return automationInterfacePromise;
}

/**
 * The run whose step executes in the caller's async chain, as
 * `GetProcedureOrigin` answers it. `undefined` outside a step, without the
 * automation interface package, and before {@link getAutomationInterface}
 * loaded it: no trigger listens before then.
 */
export function currentProcedureOrigin(): ProcedureOrigin | undefined {
  return loadedAutomationInterface?.GetProcedureOrigin();
}
