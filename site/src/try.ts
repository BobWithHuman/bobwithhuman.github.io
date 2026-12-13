// The demo on its own page, walked through: pick a situation in the header, read what it is beside the
// terminal, send it, and once Claude Code is done the right side says what WithHuman did. The right side is
// the personal app's own record page in its frame, fed the sessions as the app reads them from the engine's
// database. English and Korean, each recorded on the engine in its language.
import "./try.css";
import "./claude.css";
import { mountClaude } from "./claude";
import { GUIDE, TOUR, UI } from "./guide";
import { ICON } from "./icons";
import { esc } from "./lib";
import { appFor, scenarios, type Lang, type Ran, type Scenario } from "./recorded";

const q = new URLSearchParams(location.search);
const stored = (() => { try { return localStorage.getItem("whLang"); } catch { return null; } })();
let lang: Lang = q.get("lang") === "ko" || q.get("lang") === "en" ? (q.get("lang") as Lang)
  : stored === "ko" || stored === "en" ? stored : navigator.language.startsWith("ko") ? "ko" : "en";

const T = { demo: ["Demo", "데모"], home: ["Landing page", "랜딩 페이지"] } as const;
const t = (k: keyof typeof T) => T[k][lang === "en" ? 0 : 1];
const $ = (id: string) => document.getElementById(id)!;

const rail = $("rail"), frame = $("gframe") as HTMLIFrameElement, tt = $("tt"), coach = $("coach"), graph = $("graph"), hole = $("hole");
let list = scenarios(lang), shown: Scenario | null = null, upto = -1;
// The call whose reason the app shows: the latest one stopped or noted, or one pressed in the terminal.
let focus: number | undefined;
// The sessions run in this visit, in this language: how far each got and when it started.
let ran: Ran = {};

// ---- The app on the right: it takes the record from WHRecord.render and asks through __whRecordSend ----
let ready = false;
const app = () => { try { return (frame.contentWindow as any)?.WHRecord; } catch { return null; } };
const draw = () => { if (ready && shown) try { app().render(appFor(shown, upto, lang, list, ran, focus)); } catch {} };
(window as any).__whRecordSend = (m: { do?: string; id?: string; lang?: string }) => {
  if (m.do === "open" && m.id) {
    const i = list.findIndex((s) => s.app.session.id === m.id);
    if (i < 0 || term.busy) return;
    term.pick(i);
    term.replay();
  } else if (m.do === "lang" && (m.lang === "en" || m.lang === "ko") && m.lang !== lang) setLang(m.lang);
};
const loadApp = () => {
  ready = false;
  // The app's side panel starts closed; it opens on the first call stopped.
  try { localStorage.setItem("withhuman.recordPanel.open", "0"); } catch {}
  // The app's page asked for anew each visit; its files are named by their content, so they stay cached.
  frame.src = `/demo/?follow&lang=${lang}&v=${Date.now()}`;
  const wait = () => { if (app()) { ready = true; if (shown) draw(); else idle(); } else setTimeout(wait, 80); };
  setTimeout(wait, 120);
};
// Before a run: the app open on the session picked, with only its prompt.
const idle = () => { if (ready && term.sel >= 0) try { app().render(appFor(list[term.sel], -1, lang, list, ran)); } catch {} };

// ---- The walk-through: a card pointing at what to do next ----
type Stage = "pick" | "send" | "run" | "done" | "tour";
let stage: Stage = "pick";
const ui = () => UI[lang];
const ring = (el: Element | null) => {
  document.querySelectorAll(".t-ring").forEach((x) => x.classList.remove("t-ring"));
  el?.classList.add("t-ring");
};

// The record's own parts, found in the app's page and put in this page's coordinates.
type Box = { left: number; top: number; right: number; bottom: number };
const doc = () => { try { return frame.contentDocument; } catch { return null; } };
const inApp = (els: Element[]): Box | null => {
  const f = frame.getBoundingClientRect(), rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width);
  if (!rs.length) return null;
  const box = { left: Math.min(...rs.map((r) => r.left)), top: Math.min(...rs.map((r) => r.top)), right: Math.max(...rs.map((r) => r.right)), bottom: Math.max(...rs.map((r) => r.bottom)) };
  // Kept inside the app's pane.
  return { left: Math.max(f.left, f.left + box.left), top: Math.max(f.top, f.top + box.top), right: Math.min(f.right, f.left + box.right), bottom: Math.min(f.bottom, f.top + box.bottom) };
};
const nodes = (ids: string[]) => ids.flatMap((id) => [...(doc()?.querySelectorAll(`.react-flow__node[data-id$="-Tstep_${id}"]`) ?? [])]);

// The walk through the record: where the instruction was, the calls stopped or noted, the reason.
type TourStep = { text: string; box: () => Box | null; side: "below" | "left"; zoom?: string[] };
let tour: TourStep[] = [], tk = 0;
function tourOf(sc: Scenario): TourStep[] {
  const words = TOUR[lang][sc.id], calls = sc.app.steps.filter((x) => x.kind === "call").map((x) => x.id as string);
  if (!words) return [];
  const marked = sc.steps.map((x, i) => (x.v !== "allow" ? i : -1)).filter((i) => i >= 0);
  const from = sc.steps.find((x) => x.instructed && x.v !== "allow")?.cause?.step;
  const out: TourStep[] = [];
  if (words.source && from != null) out.push({ text: words.source, box: () => inApp(nodes([calls[from]])), side: "below", zoom: [calls[from]] });
  // Nothing stopped: the walk shows the calls that went through, and there is no reason to read.
  const hit = marked.length ? marked.map((i) => calls[i]) : calls;
  out.push({ text: words.call, box: () => inApp(nodes(hit)), side: "below", zoom: hit });
  if (words.panel) out.push({ text: words.panel, box: () => { const d = doc()?.querySelector("[data-testid=record-detail]"); const card = d?.firstElementChild; return card ? inApp([card]) : null; }, side: "left" });
  return out;
}

// Everything but what to look at now dimmed: the tabs, the input, the record, then each part of it.
const boxOf = (el: Element | null): Box | null => el ? el.getBoundingClientRect() : null;
const target = (): Box | null => stage === "pick" ? boxOf(rail) : stage === "send" ? boxOf(document.querySelector(".cc-in"))
  : stage === "done" ? boxOf(graph) : stage === "tour" ? tour[tk]?.box() ?? null : null;
function place() {
  const r = coach.hidden ? null : target();
  hole.hidden = !r;
  if (r) {
    const pad = stage === "done" ? 0 : 6;
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.right - r.left + pad * 2}px`, height: `${r.bottom - r.top + pad * 2}px` });
  }
  coach.className = `t-coach ${stage}`;
  if (stage === "pick") {
    const b = rail.getBoundingClientRect();
    Object.assign(coach.style, { left: `${b.left}px`, top: `${b.bottom + 14}px`, bottom: "", width: "" });
  } else if (stage === "send") {
    const b = document.querySelector(".cc-in")!.getBoundingClientRect();
    Object.assign(coach.style, { left: `${b.left}px`, top: "", bottom: `${innerHeight - b.top + 12}px`, width: `${b.width}px` });
  } else if (stage === "done") {
    const b = graph.getBoundingClientRect();
    Object.assign(coach.style, { left: `${b.left + 16}px`, top: "", bottom: `${innerHeight - b.bottom + 76}px`, width: `${Math.min(400, b.width - 32)}px` });
  } else if (stage === "tour" && !r) {
    // The part is not on screen: the card where the result was.
    const b = graph.getBoundingClientRect();
    Object.assign(coach.style, { left: `${b.left + 16}px`, top: "", bottom: `${innerHeight - b.bottom + 76}px`, width: "360px" });
  } else if (stage === "tour" && r) {
    const w = 360, h = coach.offsetHeight || 180, g = graph.getBoundingClientRect();
    let left: number, top: number;
    if (tour[tk].side === "left" || r.bottom + 18 + h > innerHeight - 12) {
      // Beside it, on the left, else above it.
      left = r.left - 18 - w; top = r.top;
      if (left < g.left + 8) { left = r.left; top = r.top - 18 - h; }
    } else { left = r.left; top = r.bottom + 18; }
    left = Math.max(12, Math.min(left, innerWidth - w - 12)); top = Math.max(12, Math.min(top, innerHeight - h - 12));
    Object.assign(coach.style, { left: `${left}px`, top: `${top}px`, bottom: "", width: `${w}px` });
  }
}
// The canvas brought close to a part, or back to the whole session.
const zoom = (steps: string[] | null) => { try { app()?.frame?.(steps); } catch {} };
const again = () => { zoom(null); term.pick(-1); show("pick"); paintRail(); };
function show(next: Stage) {
  stage = next;
  // Nothing picked yet: the app stays out of sight, so the first thing to look at is the tabs.
  graph.classList.toggle("empty", next === "pick" && !shown);
  const sc = term.sel >= 0 ? list[term.sel] : shown, g = sc ? GUIDE[lang][sc.id] : null;
  if (next === "run" || (next !== "pick" && !g)) { coach.hidden = true; ring(null); hole.hidden = true; return; }
  ring(null);
  if (next === "pick") {
    coach.innerHTML = `<i class="t-arrow"></i><b>${ui().pick}</b>`;
  } else if (next === "send") {
    coach.innerHTML = `<i class="t-arrow"></i><span class="t-k">${ui().situation}</span><p>${esc(g!.before)}</p>`
      + `<div class="t-act"><span>${ui().sendHint}</span><button class="t-go">${ui().send}</button></div>`;
    coach.querySelector(".t-go")!.addEventListener("click", () => term.send());
  } else if (next === "done") {
    tour = sc ? tourOf(sc) : []; tk = 0;
    coach.innerHTML = `<span class="t-k">${ui().result}</span><p>${esc(g!.after)}</p>`
      + `<div class="t-act"><button class="t-ghost">${ui().again}</button>${tour.length ? `<button class="t-go">${ui().how}</button>` : ""}</div>`;
    coach.querySelector(".t-ghost")!.addEventListener("click", again);
    coach.querySelector(".t-go")?.addEventListener("click", () => show("tour"));
    zoom(null);
  } else {
    const last = tk === tour.length - 1;
    coach.innerHTML = `<span class="t-k">${tk + 1} / ${tour.length}</span><p>${esc(tour[tk].text)}</p>`
      + (last ? `<div class="t-act"><span></span><button class="t-go">${ui().again}</button></div>`
        : `<div class="t-act"><button class="t-ghost">${ui().again}</button><button class="t-go">${ui().next}</button></div>`);
    coach.querySelector(".t-ghost")?.addEventListener("click", again);
    coach.querySelector(".t-go")!.addEventListener("click", () => { if (last) again(); else { tk++; show("tour"); } });
  }
  coach.hidden = false;
  // A part brought close first; the card and the light follow once the canvas has moved.
  if (next === "tour" && tour[tk].zoom) {
    zoom(tour[tk].zoom!);
    coach.style.visibility = "hidden"; hole.hidden = true;
    setTimeout(() => { if (stage === "tour") { coach.style.visibility = ""; place(); } }, 560);
    return;
  }
  coach.style.visibility = "";
  place();
}
addEventListener("resize", () => { if (!coach.hidden) place(); });

// ---- The situations, as tabs in the header ----
const paintRail = () => {
  const on = term.busy || stage === "done" || stage === "tour" ? shown?.id : term.sel >= 0 ? list[term.sel].id : null;
  rail.innerHTML = list.map((sc) => `<button class="t-sc${sc.id === on ? " on" : ""}" title="${esc(sc.prompt)}">${esc(sc.label)}</button>`).join("");
  rail.querySelectorAll<HTMLButtonElement>(".t-sc").forEach((b, i) => b.addEventListener("click", () => {
    if (term.busy) return;
    term.pick(i);
  }));
};

const term = mountClaude({
  root: $("cc"), list, lang, theme: "light", start: -1, keep: true,
  keys: () => !(document.activeElement instanceof HTMLButtonElement && document.activeElement.closest(".t-tabs, .t-coach")),
  onPick: (i) => {
    if (i < 0) return;
    shown = null; focus = undefined;
    tt.textContent = `claude — ~/src/${list[i].project}`;
    idle(); show("send"); paintRail();
    void term.fill();
  },
  onStart: (sc) => {
    shown = sc; upto = -1; focus = undefined; ran[sc.id] = { n: -1, at: Date.now() };
    tt.textContent = `claude — ~/src/${sc.project}`; show("run"); draw(); paintRail();
  },
  onCall: (sc, i) => { if (shown?.id === sc.id) { focus = i; draw(); } },
  onStep: (sc, i) => { upto = i; if (sc.steps[i] && sc.steps[i].v !== "allow") focus = i; ran[sc.id].n = Math.min(i, sc.steps.length - 1); draw(); },
  onDone: () => { show("done"); paintRail(); },
});

// ---- Language ----
function setLang(next: Lang, first = false) {
  lang = next; document.documentElement.lang = lang;
  try { localStorage.setItem("whLang", lang); } catch {}
  document.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t as keyof typeof T)));
  document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.classList.toggle("on", b.dataset.l === lang));
  document.title = `WithHuman — ${t("demo")}`;
  // The situation being looked at stays picked in the other language; a run in progress starts over.
  const was = shown ? list.findIndex((x) => x.id === shown!.id) : term.sel;
  list = scenarios(lang); ran = {}; shown = null; upto = -1; focus = undefined;
  if (!first) { term.setList(list, lang); term.pick(-1); const u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u); }
  tt.textContent = "claude";
  loadApp(); paintRail(); show("pick");
  if (!first && was >= 0) term.pick(was);
}
document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.addEventListener("click", () => b.dataset.l !== lang && setLang(b.dataset.l as Lang)));
document.getElementById("gh-ic")!.innerHTML = ICON.gh;
document.getElementById("home-ic")!.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`;
setLang(lang, true);
if (q.has("run")) { term.pick(+(q.get("run") || 0)); term.send(); }
