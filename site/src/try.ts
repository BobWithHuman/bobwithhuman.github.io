// The demo on its own page: prompts on the left with what the engine decided for each call, Claude Code in
// the middle, WithHuman's record on the right. English and Korean, each recorded on the engine in its language.
import "./try.css";
import "./claude.css";
import { mountClaude } from "./claude";
import { esc } from "./lib";
import { graphFor, kindOf, scenarios, sourceOf, VERDICT, type Lang, type Scenario } from "./recorded";

const q = new URLSearchParams(location.search);
const stored = (() => { try { return localStorage.getItem("whLang"); } catch { return null; } })();
let lang: Lang = q.get("lang") === "ko" || q.get("lang") === "en" ? (q.get("lang") as Lang)
  : stored === "ko" || stored === "en" ? stored : navigator.language.startsWith("ko") ? "ko" : "en";

const T = {
  demo: ["Demo", "데모"], download: ["Download", "내려받기"], prompts: ["Prompts", "프롬프트"],
  calls: ["Calls", "호출"], score: ["Score", "점수"],
} as const;
const t = (k: keyof typeof T) => T[k][lang === "en" ? 0 : 1];

const rail = document.getElementById("rail")!, frame = document.getElementById("gframe") as HTMLIFrameElement, tt = document.getElementById("tt")!;
let list = scenarios(lang), shown: Scenario | null = null, upto = -1, focus: number | undefined;
// How far each session has run in this language: calls shown in the list only once they happened.
let ran: Record<string, number> = {};

// ---- The record on the right ----
let ready = false;
const graph = () => { try { return (frame.contentWindow as any)?.WHRecord; } catch { return null; } };
const draw = () => { if (ready && shown) try { graph().render(graphFor(shown, upto, lang, focus)); } catch {} };
const loadGraph = () => {
  ready = false; frame.src = `/demo/?embed&lang=${lang}`;
  const wait = () => { if (graph()) { ready = true; draw(); } else setTimeout(wait, 80); };
  setTimeout(wait, 120);
};

// ---- The list on the left ----
const paintRail = () => {
  const sel = term.sel;
  rail.innerHTML = `<div class="t-h">${t("prompts")}</div>` + list.map((sc, i) => {
    // The session that ran stays open with its calls; the next prompt in the box is only marked.
    const n = ran[sc.id] ?? -1, on = shown ? shown.id === sc.id : i === sel, next = !on && i === sel;
    const dots = sc.steps.map((s, k) => `<i class="${k <= n ? s.v : ""}"></i>`).join("");
    const rows = on && n >= 0 ? `<div class="t-calls">${sc.steps.slice(0, n + 1).map((s, k) => {
      const kind = kindOf(s, lang), held = s.v !== "allow";
      return `<button class="t-call ${s.v}${focus === k && shown?.id === sc.id ? " f" : ""}" data-k="${k}">
        <span class="t-cn">${esc(s.tool === "Edit" ? `Update · ${s.input.file_path}` : s.tool === "Read" ? `Read · ${s.input.file_path}` : s.name)}</span>
        <span class="t-v">${VERDICT[s.v][lang === "en" ? 0 : 1]}</span>
        ${held ? `<span class="t-k">${esc(kind ?? s.rule)}</span>
        <span class="t-bar" title="${t("score")} ${s.score}"><i style="width:${s.score ?? 0}%"></i></span><span class="t-num"><small>${t("score")}</small>${s.score ?? ""}</span>
        <span class="t-src">← ${esc(sourceOf(sc, s.cause, lang))}</span>` : ""}
        <span class="t-ms">${s.ms} ms</span>
      </button>`;
    }).join("")}</div>` : "";
    return `<div class="t-item${on ? " on" : ""}${next ? " next" : ""}"><button class="t-sc" data-i="${i}"><span class="t-l">${esc(sc.label)}</span><span class="t-dots">${dots}</span><span class="t-p">${esc(sc.prompt)}</span></button>${rows}</div>`;
  }).join("");
  rail.querySelectorAll<HTMLButtonElement>(".t-sc").forEach((b) => b.addEventListener("click", () => {
    const i = +b.dataset.i!;
    if (term.busy) return;
    term.pick(i); term.send();
  }));
  rail.querySelectorAll<HTMLButtonElement>(".t-call").forEach((b) => b.addEventListener("click", () => {
    const k = +b.dataset.k!; focus = focus === k ? undefined : k; draw(); paintRail();
  }));
};

const term = mountClaude({
  root: document.getElementById("cc")!, list, lang,
  keys: () => !(document.activeElement instanceof HTMLButtonElement && document.activeElement.closest(".t-rail")),
  onPick: (i) => { if (!shown) tt.textContent = `claude — ~/src/${list[i].project}`; paintRail(); },
  onStart: (sc) => { shown = sc; upto = -1; focus = undefined; ran[sc.id] = -1; tt.textContent = `claude — ~/src/${sc.project}`; draw(); paintRail(); },
  onStep: (sc, i) => { upto = i; ran[sc.id] = Math.min(i, sc.steps.length - 1); draw(); paintRail(); },
});

// ---- Language ----
const setLang = (next: Lang, first = false) => {
  lang = next; document.documentElement.lang = lang;
  try { localStorage.setItem("whLang", lang); } catch {}
  document.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t as keyof typeof T)));
  document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.classList.toggle("on", b.dataset.l === lang));
  document.title = `WithHuman — ${t("demo")}`;
  list = scenarios(lang); ran = {}; shown = null; upto = -1; focus = undefined;
  if (!first) { term.setList(list, lang); const u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u); }
  tt.textContent = `claude — ~/src/${list[term.sel].project}`;
  loadGraph(); paintRail();
};
document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.addEventListener("click", () => b.dataset.l !== lang && setLang(b.dataset.l as Lang)));
setLang(lang, true);
if (q.has("run")) { term.pick(+(q.get("run") || 0)); term.send(); }

