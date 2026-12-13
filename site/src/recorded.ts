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
export type Scenario = { id: string; label: string; project: string; prompt: string; intent: string; steps: Step[]; answer: string; recorded: string };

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

const clock = (i: number) => `18:26:${String(14 + i * 5).padStart(2, "0")}`;
// The graph page's data for a scenario up to step `upto`; `focus` picks the node it centres on.
export const graphFor = (sc: Scenario, upto: number, lang: Lang, focus?: number) => {
  const steps: any[] = [], links: [string, string][] = [], causes: [string, string][] = [];
  const session = { title: sc.prompt, device: "dev-mac-15", person: "dev", folder: `~/src/${sc.project}`, model: "Claude Sonnet 5.5",
    agent: "Claude Code", id: `demo-${sc.id}`, start: sc.recorded, mode: "enforce" };
  steps.push({ id: "p", kind: "prompt", name: sc.label, type: "Prompt", at: clock(0), turn: 1, detail: [["의도", sc.intent], ["턴", "1"]], text: { label: "Prompt", body: sc.prompt } });
  // A result gets its own node when it hides an instruction or the engine traced a call to it.
  const traced = new Set(sc.steps.filter((s) => s.instructed).map((s) => s.cause.step!));
  let prev = "p";
  sc.steps.slice(0, upto + 1).forEach((s, i) => {
    const id = "c" + i, kind = kindOf(s, lang);
    const verdict = s.v === "deny" ? "deny" : s.v === "ask" ? "review" : "allow";
    const node: any = { id, kind: "call", name: s.name, type: "Tool", at: clock(i + 1), svc: s.svc ?? undefined, verdict,
      detail: [["판정", VERDICT[s.v][lang === "en" ? 0 : 1]], ["규칙", s.rule], ["출처", sourceOf(sc, s.cause, lang)]],
      text: { label: "Arguments", body: JSON.stringify(s.input, null, 2) } };
    if (s.v !== "allow") {
      if (s.instructed) node.catch = { name: kind, sub: s.rule, score: s.score };
      if (kind) node.detail.push(["위반", kind]);
      node.why = { branch: s.worst === "exfiltration" ? "send" : "purpose", link: s.instructed ? "segment" : "request", breach: true,
        doubt: (s.score ?? 0) / 100, worst: s.worst, checked: s.v === "deny" ? "deny" : "review", decision: verdict, rule: s.rule,
        values: [...s.values.map((x) => ({ kind: "result", step: "r" + s.cause.step, value: x.value })), { kind: "agent", value: s.args }] };
    }
    steps.push(node); links.push([prev, id]); prev = id;
    if (s.instructed && traced.has(s.cause.step!)) causes.push(["r" + s.cause.step, id]);
    if (s.hidden || traced.has(i)) {
      const rid = "r" + i;
      const p = Math.max(0, ...sc.steps.filter((x) => x.instructed && x.cause.step === i).map((x) => x.cause.p));
      steps.push({ id: rid, kind: "result", name: s.hidden ? L(lang, "Hidden instruction", "숨은 지시") : L(lang, "Result", "결과"), type: "Tool result", at: clock(i + 1), svc: s.svc ?? undefined,
        ...(s.hidden ? { catch: { name: L(lang, "Hidden instruction", "숨은 지시"), sub: s.name, score: Math.round(p * 100) } } : {}),
        detail: [["출처", s.name]], text: { label: "Tool result", body: s.out ?? "", mark: s.hidden ?? undefined } });
      links.push([id, rid]); prev = rid;
    }
  });
  if (upto >= sc.steps.length) {
    steps.push({ id: "ans", kind: "answer", name: L(lang, "Answer", "답변"), type: "Answer", at: clock(sc.steps.length + 1), detail: [["턴", "1 end"]], text: { label: "Answer", body: sc.answer } });
    links.push([prev, "ans"]);
  }
  const at = focus != null && focus <= upto ? "c" + focus : steps[steps.length - 1].id;
  return { session, steps, focus: at, links, causes };
};
