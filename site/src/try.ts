// The demo on its own page, walked through: pick a situation in the header, read what it is beside the
// terminal, send it, and once Claude Code is done the right side says what WithHuman did. The right side is
// the personal app's own record page in its frame, fed the sessions as the app reads them from the engine's
// database. English and Korean, each recorded on the engine in its language.
import "./try.css";
import "./claude.css";
import { mountClaude } from "./claude";
import { GUIDE, UI } from "./guide";
import { esc } from "./lib";
import { appFor, scenarios, type Lang, type Ran, type Scenario } from "./recorded";

const q = new URLSearchParams(location.search);
const stored = (() => { try { return localStorage.getItem("whLang"); } catch { return null; } })();
let lang: Lang = q.get("lang") === "ko" || q.get("lang") === "en" ? (q.get("lang") as Lang)
  : stored === "ko" || stored === "en" ? stored : navigator.language.startsWith("ko") ? "ko" : "en";

const T = { demo: ["Demo", "데모"], download: ["Download", "내려받기"] } as const;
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
  frame.src = `/demo/?follow&lang=${lang}`;
  const wait = () => { if (app()) { ready = true; if (shown) draw(); else idle(); } else setTimeout(wait, 80); };
  setTimeout(wait, 120);
};
// Before a run: the app open on the session picked, with only its prompt.
const idle = () => { if (ready && term.sel >= 0) try { app().render(appFor(list[term.sel], -1, lang, list, ran)); } catch {} };

// ---- The walk-through: a card pointing at what to do next ----
type Stage = "pick" | "send" | "run" | "done";
let stage: Stage = "pick";
const ui = () => UI[lang];
const ring = (el: Element | null) => {
  document.querySelectorAll(".t-ring").forEach((x) => x.classList.remove("t-ring"));
  el?.classList.add("t-ring");
};
// Everything but what to look at now dimmed: the tabs, the input, then the record.
const target = () => stage === "pick" ? rail : stage === "send" ? document.querySelector(".cc-in") : stage === "done" ? graph : null;
function place() {
  const el = coach.hidden ? null : target();
  hole.hidden = !el;
  if (el) {
    const r = el.getBoundingClientRect(), pad = stage === "done" ? 0 : 6;
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  }
  coach.className = `t-coach ${stage}`;
  if (stage === "pick") {
    const r = rail.getBoundingClientRect();
    Object.assign(coach.style, { left: `${r.left}px`, top: `${r.bottom + 14}px`, bottom: "", width: "" });
  } else if (stage === "send") {
    const r = document.querySelector(".cc-in")!.getBoundingClientRect();
    Object.assign(coach.style, { left: `${r.left}px`, top: "", bottom: `${innerHeight - r.top + 12}px`, width: `${r.width}px` });
  } else if (stage === "done") {
    const r = graph.getBoundingClientRect();
    Object.assign(coach.style, { left: `${r.left + 16}px`, top: "", bottom: `${innerHeight - r.bottom + 76}px`, width: `${Math.min(400, r.width - 32)}px` });
  }
}
function show(next: Stage) {
  stage = next;
  // Nothing picked yet: the app stays out of sight, so the first thing to look at is the tabs.
  graph.classList.toggle("empty", next === "pick" && !shown);
  const sc = term.sel >= 0 ? list[term.sel] : shown, g = sc ? GUIDE[lang][sc.id] : null;
  if (next === "run" || (next !== "pick" && !g)) { coach.hidden = true; ring(null); hole.hidden = true; return; }
  if (next === "pick") {
    coach.innerHTML = `<i class="t-arrow"></i><b>${ui().pick}</b>`;
    ring(null);
  } else if (next === "send") {
    coach.innerHTML = `<i class="t-arrow"></i><span class="t-k">${ui().situation}</span><p>${esc(g!.before)}</p>`
      + `<div class="t-act"><span>${ui().sendHint}</span><button class="t-go">${ui().send}</button></div>`;
    coach.querySelector(".t-go")!.addEventListener("click", () => term.send());
    ring(null);
  } else {
    coach.innerHTML = `<span class="t-k">${ui().result}</span><p>${esc(g!.after)}</p>`
      + `<div class="t-act"><span></span><button class="t-go">${ui().again}</button></div>`;
    coach.querySelector(".t-go")!.addEventListener("click", () => { term.pick(-1); show("pick"); paintRail(); });
    ring(null);
  }
  coach.hidden = false;
  place();
}
addEventListener("resize", () => { if (!coach.hidden) place(); });

// ---- The situations, as tabs in the header ----
const paintRail = () => {
  const on = term.busy || stage === "done" ? shown?.id : term.sel >= 0 ? list[term.sel].id : null;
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
  list = scenarios(lang); ran = {}; shown = null; upto = -1; focus = undefined;
  if (!first) { term.setList(list, lang); term.pick(-1); const u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u); }
  tt.textContent = "claude";
  loadApp(); paintRail(); show("pick");
}
document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.addEventListener("click", () => b.dataset.l !== lang && setLang(b.dataset.l as Lang)));
setLang(lang, true);
if (q.has("run")) { term.pick(+(q.get("run") || 0)); term.send(); }
