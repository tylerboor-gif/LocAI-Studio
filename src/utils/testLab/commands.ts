import {
  GLOBAL_DESTINATIONS,
  type GlobalDestinationId,
  type CloudProviderId,
} from "../../globalNavigation";
import { providerSurfacesFor } from "../providerSurfaces";

export interface NamedEntity {
  id: string;
  name: string;
}
export interface CommandContext {
  projects: NamedEntity[];
  roundtables: NamedEntity[];
}
export interface CommandDefinition {
  command: string;
  aliases: string[];
  description: string;
  destination: GlobalDestinationId;
  provider?: CloudProviderId;
  page?: string;
  entityType?: "project" | "roundtable";
  prefill: boolean;
  resolver: "destination" | "provider" | "exact-entity";
}
/** Experiment only: destinations and provider membership derive from the production navigation. */
export const COMMANDS: CommandDefinition[] = [
  ...GLOBAL_DESTINATIONS.filter((d) => !["forge", "comfy"].includes(d.id)).map((d) => ({
    command: `/${d.id}`,
    aliases: [],
    description: d.title,
    destination: d.id,
    prefill: false,
    resolver: "destination" as const,
  })),
  ...providerSurfacesFor("generate", {})
    .filter((s) => s.hasPages)
    .map((s) => ({
      command: `/generate-${s.id}`,
      aliases: s.id === "openai" ? ["/generate-gpt"] : s.id === "alibaba" ? ["/generate-qwen"] : [],
      description: `Open ${s.name} image generation with an unsent draft`,
      destination: "generate" as const,
      provider: s.id,
      page: s.items[0].page,
      prefill: true,
      resolver: "provider" as const,
    })),
  {
    command: "/project-[name]",
    aliases: ["/projects-[name]"],
    description: "Open an exact named Project",
    destination: "projects",
    entityType: "project",
    prefill: true,
    resolver: "exact-entity",
  },
  {
    command: "/roundtable-[name]",
    aliases: [],
    description: "Open an exact named Roundtable",
    destination: "roundtable",
    entityType: "roundtable",
    prefill: true,
    resolver: "exact-entity",
  },
];
export interface NavigationPlan {
  command: CommandDefinition;
  destination: GlobalDestinationId;
  provider?: CloudProviderId;
  page?: string;
  entityId?: string;
  entityName?: string;
  prompt: string;
}
export type ParseResult =
  | { status: "ready"; plan: NavigationPlan }
  | {
      status: "incomplete" | "invalid" | "no-match" | "choose";
      message: string;
      choices?: NamedEntity[];
      command?: CommandDefinition;
      prompt?: string;
    };
const normalized = (s: string) => s.normalize("NFKC").trim().toLocaleLowerCase("en-US");
export function parseCommand(text: string, context: CommandContext): ParseResult {
  const input = text.trimStart();
  if (!input || input === "/")
    return { status: "incomplete", message: "Choose a command. Nothing is sent." };
  if (!input.startsWith("/"))
    return {
      status: "invalid",
      message: "Start with / to navigate. Plain text stays in this experiment.",
    };
  const named = /^\/(project|projects|roundtable)-\[([^\]]+)\](?:\s+([\s\S]*))?$/i.exec(input);
  if (named) {
    const entityType = named[1].toLowerCase() === "roundtable" ? "roundtable" : "project";
    const command = COMMANDS.find((c) => c.entityType === entityType)!;
    const list = entityType === "project" ? context.projects : context.roundtables;
    const literal = list.filter((e) => e.name === named[2]);
    const choices = literal.length
      ? literal
      : list.filter((e) => normalized(e.name) === normalized(named[2]));
    const prompt = named[3] ?? "";
    if (!choices.length)
      return {
        status: "no-match",
        message: `No ${entityType} named “${named[2]}”. Choose an existing name below; no fuzzy routing.`,
        command,
        prompt,
        choices: list,
      };
    if (choices.length > 1)
      return {
        status: "choose",
        message: "Several matching names exist. Choose the exact destination.",
        command,
        prompt,
        choices,
      };
    return {
      status: "ready",
      plan: {
        command,
        destination: command.destination,
        entityId: choices[0].id,
        entityName: choices[0].name,
        prompt,
      },
    };
  }
  if (/^\/(?:projects?|roundtable)-\[/i.test(input))
    return {
      status: "invalid",
      message:
        "Use /project-[Name With Spaces] or /roundtable-[Name With Spaces], then a space before the optional draft.",
    };
  const [token, ...rest] = input.trimEnd().split(/\s+/);
  const command = COMMANDS.find(
    (c) =>
      !c.entityType && [c.command, ...c.aliases].some((a) => normalized(a) === normalized(token)),
  );
  if (!command)
    return {
      status: "invalid",
      message: "Unknown command. Choose a supported destination from the menu.",
    };
  const prompt = input.slice(token.length).trimStart();
  if (rest.length && !command.prefill)
    return {
      status: "invalid",
      message: `${command.command} opens the destination home without a draft. Use a named Project/Roundtable or provider Generate command for prefill.`,
    };
  return {
    status: "ready",
    plan: {
      command,
      destination: command.destination,
      provider: command.provider,
      page: command.page,
      prompt,
    },
  };
}
export interface CommandSuggestion {
  text: string;
  description: string;
  destination: string;
}
export function commandSuggestions(text: string, context: CommandContext): CommandSuggestion[] {
  if (!text.trimStart().startsWith("/")) return [];
  let query = normalized(text.trimStart());
  const aliased = COMMANDS.find((c) => c.aliases.some((a) => normalized(a) === query));
  if (aliased) query = normalized(aliased.command);
  const all: CommandSuggestion[] = COMMANDS.filter((c) => !c.entityType).map((c) => ({
    text: c.command,
    description: c.description,
    destination: c.destination,
  }));
  for (const [kind, entities] of [
    ["project", context.projects],
    ["roundtable", context.roundtables],
  ] as const) {
    for (const e of entities.filter((e) => !/[\u005b\u005d]/.test(e.name)))
      all.push({
        text: `/${kind}-[${e.name}]`,
        description: e.name,
        destination: kind === "project" ? "projects" : "roundtable",
      });
  }
  return all
    .filter(
      (s) =>
        query === "/" ||
        normalized(s.text).includes(query) ||
        normalized(s.description).includes(query.slice(1)),
    )
    .slice(0, 30);
}
export function chooseEntity(result: ParseResult, entity: NamedEntity): NavigationPlan {
  if (!("choices" in result) || !result.choices?.some((e) => e.id === entity.id) || !result.command)
    throw new Error("Choose a current listed destination.");
  return {
    command: result.command,
    destination: result.command.destination,
    entityId: entity.id,
    entityName: entity.name,
    prompt: result.prompt ?? "",
  };
}
export interface WorkspaceNavigationRequest {
  id: string;
  entityId?: string;
  prompt: string;
}
