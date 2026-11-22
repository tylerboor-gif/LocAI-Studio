/**
 * v6.8.3 Gate C — the Universal Composer's behavior, extracted VERBATIM in semantics from TestLab.tsx so it can
 * live inside the TAI Companion surface. LocAI authority stays here (Test Lab layer), never in components/tai:
 *
 *   · "/…" text resolves through the deterministic command registry; Enter / "Open destination" navigates and
 *     PREFILLS an unsent draft through the existing onNavigate contract — it never sends or generates;
 *   · duplicate / missing names require the owner's choice; malformed commands explain themselves;
 *   · plain text (no leading "/") is a typed conversation turn handed to the host's onSay — the TAI Session
 *     Controller records it; it is never interpreted as a command and never executes anything;
 *   · keyboard: ↑/↓ choose, Tab completes, Enter acts, Shift+Enter adds a line, Escape closes, IME composition ignored.
 */
import { useEffect, useRef, useState } from "react";
import { useSharedProjects } from "../projectStore";
import { loadProjects } from "../projectChat";
import { commandSuggestions, parseCommand, chooseEntity, type CommandSuggestion, type NamedEntity, type NavigationPlan } from "./commands";
import { emitTestLabEvent } from "./events";
import { noteOwnerActivity } from "../knowing/workPriority";
/** v6.8.5.3 Gate E reissue (C): what the host reports after asking for a route — it changed, it was already there, or it
 *  did not commit. A host that returns nothing (the original Test Lab contract) is treated as committed. */
export type ComposerNavOutcome = "committed" | "already" | "failed";

export interface LabComposerOptions {
  active: boolean;
  onNavigate: (plan: NavigationPlan) => Promise<ComposerNavOutcome | void>;
  /** Plain text for TIA's conversation. Absent → plain text is inert (the original Composer behavior).
   *  v6.8.6.3 Gate S round 2 (CORR-03): a host may report the outcome. `{ accepted: false }` keeps the draft and shows the
   *  reason; nothing typed is lost. A host that returns nothing keeps the original contract (resolved = sent). */
  onSay?: (text: string) => Promise<void | ComposerSayOutcome> | void | ComposerSayOutcome;
}
export interface ComposerSayOutcome { accepted: boolean; reason?: string }

export function useLabComposer({ active, onNavigate, onSay }: LabComposerOptions) {
  const [projects, , ready] = useSharedProjects();
  const [roundtables, setRoundtables] = useState<NamedEntity[]>([]),
    [namesReady, setNamesReady] = useState(false);
  const [command, setCommand] = useState(""),
    [menu, setMenu] = useState(false),
    [index, setIndex] = useState(0),
    [placement, setPlacement] = useState<"above" | "below">("below"),
    [chosen, setChosen] = useState<NavigationPlan | null>(null),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const sending = useRef(false);   // CORR-03: one send at a time, even before React re-renders `busy`

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void loadProjects("compare").then((t) => { if (!cancelled) { setRoundtables(t); setNamesReady(true); } }).catch((e) => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [active]);

  useEffect(() => {
    if (!active || !menu) return;
    const position = () => {
      const rect = input.current?.getBoundingClientRect();
      if (rect) setPlacement(window.innerHeight - rect.bottom < 260 && rect.top > window.innerHeight - rect.bottom ? "above" : "below");
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => { window.removeEventListener("resize", position); window.removeEventListener("scroll", position, true); };
  }, [active, menu, command]);

  const context = { projects, roundtables },
    parsed = parseCommand(command, context);
  const suggestions: (CommandSuggestion & { entity?: NamedEntity })[] = !chosen && 'choices' in parsed && parsed.choices?.length
    ? parsed.choices.map(entity => ({ text: command, description: entity.name, destination: `${parsed.command?.destination ?? 'Destination'} · ${entity.id}`, entity }))
    : commandSuggestions(!command.trim() && menu ? '/' : command, context);
  const plan = chosen ?? (parsed.status === "ready" ? parsed.plan : null);
  /* A named Project/Roundtable needs the names list; a plain destination ("/hub", "/gallery") never waits for it. */
  const executable = !!plan && (!plan.entityId || (ready && namesReady));
  const planLabel = plan ? `${plan.entityName ?? plan.provider ?? plan.destination}${plan.page ? ` · ${plan.page}` : ""}` : "";
  const conversational = !!command.trim() && !command.trimStart().startsWith("/");

  /* Composer resolution is a Test Lab FACT that TIA may visualize. */
  const lastResolved = useRef("");
  useEffect(() => {
    const key = plan ? `${plan.destination}|${planLabel}` : "";
    if (key === lastResolved.current) return;
    const hadPlan = !!lastResolved.current;
    lastResolved.current = key;
    if (plan) emitTestLabEvent({ type: "composer.route-resolved", destination: plan.destination, label: planLabel });
    else if (hadPlan) emitTestLabEvent({ type: "composer.route-cleared" });
  }, [plan, planLabel]);

  const update = (text: string) => {
    setCommand(text); setChosen(null); setIndex(0); setNotice("");
    if (text.trim()) noteOwnerActivity();   // v6.8.6.6 Gate 1e: typing makes background work yield
    setMenu(text.trimStart().startsWith("/"));
  };
  const select = (text: string) => { update(text); setMenu(false); input.current?.focus(); };
  const refresh = async () => { setNamesReady(false); setRoundtables(await loadProjects("compare")); setNamesReady(true); };
  const navigate = async () => {
    if (!plan) return;
    setBusy(true); setError("");
    try {
      const outcome = (await onNavigate(plan)) ?? "committed";
      setMenu(false);
      // Only a route that actually changed earns the success notice and TIA's handoff reaction.
      if (outcome === "committed") { emitTestLabEvent({ type: "composer.route-opened", destination: plan.destination, label: planLabel }); setNotice(plan.prompt ? "Destination opened. Draft remains unsent." : "Destination opened."); }
      else if (outcome === "already") setNotice(plan.prompt ? `Already in ${planLabel}. Draft remains unsent.` : `Already in ${planLabel}.`);
      else setError(`Couldn't open ${planLabel}. You're still where you were; nothing was sent.`);
    } catch (e) { setError(String(e instanceof Error ? e.message : e)); } finally { setBusy(false); }
  };
  const say = async () => {
    if (!conversational || !onSay || busy || sending.current) return;
    const text = command.trim();
    sending.current = true; setBusy(true); setError("");
    try {
      const out = await onSay(text);
      // The draft is cleared only when the host took the turn.
      if (out && out.accepted === false) setError(out.reason ? `Not sent: ${out.reason} Your text is still here.` : "Not sent. Your text is still here.");
      else update("");
    } catch (e) { setError(`Not sent: ${e instanceof Error ? e.message : String(e)} Your text is still here.`); }
    finally { sending.current = false; setBusy(false); }
  };
  const onKeyDown = (e: { key: string; shiftKey?: boolean; nativeEvent?: { isComposing?: boolean }; preventDefault(): void }) => {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === "Escape") { e.preventDefault(); setMenu(false); return; }
    if (e.key === 'ArrowDown' && !menu && command.trimStart().startsWith('/')) {   // reopen a "/" draft after Esc; an empty field never opens it
      e.preventDefault(); setMenu(true); setIndex(0); return;
    }
    if (menu && suggestions.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length);
      return;
    }
    if (e.key === "Tab" && !command.trim()) { setMenu(false); return; }
    if (e.key === "Enter" && e.shiftKey) return;
    if (e.key === "Enter" && executable && !busy) { e.preventDefault(); void navigate(); return; }
    if (menu && suggestions.length && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); selectSuggestion(Math.min(index, suggestions.length - 1)); return; }
    if (e.key === "Enter" && conversational && onSay) { e.preventDefault(); void say(); }
  };
  const choose = (entity: NamedEntity) => { if ("choices" in parsed) { setChosen(chooseEntity(parsed, entity)); setMenu(false); input.current?.focus(); } };
  const selectSuggestion = (i: number) => { const s = suggestions[i]; if (!s) return; if (s.entity) choose(s.entity); else select(s.text); };

  return { input, command, menu, setMenu, index, placement, suggestions, parsed, plan, planLabel, chosen, conversational, ready, namesReady, executable, busy, notice, error, update, select, refresh, navigate, say, onKeyDown, choose, selectSuggestion, canSay: !!onSay };
}
export type LabComposerModel = ReturnType<typeof useLabComposer>;
