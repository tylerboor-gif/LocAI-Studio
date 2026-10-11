import {
  COMMANDS,
  type NavigationPlan,
  type NamedEntity,
  type WorkspaceNavigationRequest,
} from "./commands";
import { spaceForProvider, type GlobalDestinationId } from "../../globalNavigation";
import { type SpaceId } from "../../spaces";
export interface LabNavigationHost {
  destination: (destination: GlobalDestinationId) => void;
  provider: (space: SpaceId, page: string, prompt: string) => void;
  workspace: (destination: "projects" | "roundtable", request: WorkspaceNavigationRequest) => void;
  entities: (destination: "projects" | "roundtable") => Promise<NamedEntity[]>;
}
/** Navigation and draft delivery only. Deliberately no transport, tool or send callback. */
export async function navigateLabPlan(
  plan: NavigationPlan,
  host: LabNavigationHost,
): Promise<void> {
  const command = COMMANDS.find((c) => c.command === plan.command.command);
  if (
    !command ||
    command.destination !== plan.destination ||
    command.provider !== plan.provider ||
    command.page !== plan.page ||
    (!command.prefill && plan.prompt) ||
    !!command.entityType !== !!plan.entityId
  )
    throw new Error("Command changed. Preview it again.");
  if (plan.destination === "projects" || plan.destination === "roundtable") {
    if (plan.entityId) {
      const list = await host.entities(plan.destination);
      if (!list.some((e) => e.id === plan.entityId && e.name === plan.entityName))
        throw new Error("The named destination changed. Refresh names and choose again.");
    }
    host.workspace(plan.destination, {
      id: crypto.randomUUID(),
      entityId: plan.entityId,
      prompt: plan.prompt,
    });
    return;
  }
  if (plan.provider && plan.page) {
    const space = spaceForProvider(plan.provider);
    if (!space) throw new Error("Provider destination unavailable.");
    host.provider(space, plan.page, plan.prompt);
  } else host.destination(plan.destination);
}
