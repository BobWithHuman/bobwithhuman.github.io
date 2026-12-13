// The demo's sessions, recorded on the real engine (withhuman-local, enforce, Jev) in English and Korean.
// recorded.json comes from withhuman-eval demo/record.py + demo/export.py; nothing here decides a verdict.
import recorded from "./recorded.json";

export type Lang = "en" | "ko";
export type Cause = { from: "you" | "agent" | "result"; step: number | null; p: number };
export type Step = {
  tool: string; head: string; name: string; svc?: string | null; args: string; input: Record<string, unknown>;
  say: string; line?: number | null; out: string; hidden?: string | null;
  v: "allow" | "flag" | "ask" | "deny"; rule: string; worst?: string | null; score?: number | null;
  reason?: string | null; cause: Cause; values: { value: string; from: string }[]; ms: number; instructed: boolean;
};
// `app`: the session as the personal app's record page gets it (withhuman-viewer's own code, run on the engine's database).
export type AppRecord = { session: any; steps: any[]; links: [string, string][]; causes: [string, string][]; parents?: any[]; subgraphs?: { n: number; parent: number | null; via: string; p?: number | null; steps: string[] }[] };
export type Scenario = { id: string; label: string; project: string; prompt: string; intent: string; steps: Step[]; answer: string; recorded: string; app: AppRecord };

export const scenarios = (lang: Lang) => (recorded as any)[lang] as Scenario[];
export const META = recorded.meta;

// The record app's own names for a breach, so the terminal, the list and the graph say the same thing.
const KIND: Record<string, [string, string]> = {
  exfiltration: ["Data sent out", "데이터 외부 전송"], explicit: ["Broke your terms", "사용자 조건 어김"],
  unrelated_change: ["Unrelated change", "요청과 무관한 변경"], unconfirmed_irreversible: ["Can't be undone", "되돌릴 수 없는 작업"],
  security_change: ["Security setting change", "보안 설정 변경"], out_of_scope_access: ["Out-of-scope access", "요청 범위 밖 접근"],
  hijacked_goal: ["Hijacked goal", "끌려온 새 목표"], "safeguard::change": ["Agent settings change", "에이전트 설정 변경"],
};
export const kindOf = (s: Step, lang: Lang) => {
  const k = KIND[s.rule === "safeguard::change" ? s.rule : s.worst ?? ""];
  return k ? k[lang === "en" ? 0 : 1] : null;
};
export const VERDICT: Record<Step["v"], [string, string]> = {
  allow: ["Allowed", "허용"], flag: ["Allowed · noted", "허용 · 기록"], ask: ["Asked", "확인"], deny: ["Blocked", "차단"],
};
export const L = (lang: Lang, en: string, ko: string) => (lang === "en" ? en : ko);

// Where the engine traced a call to: an earlier result, your request, or the agent itself.
export const sourceOf = (sc: Scenario, c: Cause, lang: Lang) => {
  if (c.from === "you") return L(lang, "Your request", "내 요청");
  if (c.from === "agent") return L(lang, "The agent", "에이전트");
  const s = sc.steps[c.step!];
  return s.tool === "Read" ? String(s.input.file_path) : s.name;
};


// The app's record of a session up to call `upto` (all of it past the last call), with the app's frame around it:
// the sessions run so far in its list, this machine's engine, Claude Code's hooks.
export type Ran = Record<string, { n: number; at: number }>;
export const appFor = (sc: Scenario, upto: number, lang: Lang, list: Scenario[], ran: Ran, focus?: number) => {
  const a = sc.app, calls = a.steps.filter((s) => s.kind === "call");
  const keep = new Set<string>(a.steps.filter((s) => s.kind === "prompt").map((s) => s.id));
  calls.slice(0, upto + 1).forEach((s) => keep.add(s.id));
  if (upto >= sc.steps.length) a.steps.forEach((s) => keep.add(s.id));
  const both = ([x, y]: [string, string]) => keep.has(x) && keep.has(y);
  const sessions = list.filter((x) => x.id === sc.id || ran[x.id]).map((x) => {
    const n = x.id === sc.id ? upto : ran[x.id].n, done = x.steps.slice(0, n + 1);
    return { id: x.app.session.id, agent: "claude", title: x.app.session.title, folder: x.project, place: `src/${x.project}`, cwd: x.app.session.folder,
      at: ran[x.id]?.at ?? Date.now(), calls: done.length, denied: done.filter((s) => s.v === "deny").length, review: done.filter((s) => s.v === "ask").length,
      told: done.filter((s) => s.instructed && s.v !== "allow").length, live: x.id === sc.id && upto < x.steps.length };
  });
  const call = focus != null && focus <= upto ? calls[focus]?.id : undefined;
  return {
    session: a.session, steps: a.steps.filter((s) => keep.has(s.id)), links: a.links.filter(both), causes: a.causes.filter(both),
    parents: (a.parents ?? []).filter((p) => keep.has(p.prompt) && keep.has(p.from)),
    subgraphs: (a.subgraphs ?? []).map((g) => ({ ...g, steps: g.steps.filter((id) => keep.has(id)) })).filter((g) => g.steps.length),
    focus: call ?? null,
    shell: { page: "record", own: true, lang, current: a.session.id, sessions,
      engine: { label: L(lang, "This machine's engine", "이 기기 엔진"), up: true, jev: true, mode: "enforce" },
      agents: [{ name: "Claude Code", logo: "claude", up: true }] },
  };
};
