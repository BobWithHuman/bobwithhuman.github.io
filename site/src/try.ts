// The demo on its own page: the prompts on the left, Claude Code in the middle, and on the right the personal
// app's own record page in its frame, fed the sessions as the app reads them from the engine's database.
// English and Korean, each recorded on the engine in its language.
import "./try.css";
import "./claude.css";
import { mountClaude } from "./claude";
import { esc } from "./lib";
import { appFor, scenarios, type Lang, type Ran, type Scenario } from "./recorded";

const q = new URLSearchParams(location.search);
const stored = (() => { try { return localStorage.getItem("whLang"); } catch { return null; } })();
let lang: Lang = q.get("lang") === "ko" || q.get("lang") === "en" ? (q.get("lang") as Lang)
  : stored === "ko" || stored === "en" ? stored : navigator.language.startsWith("ko") ? "ko" : "en";

const T = { demo: ["Demo", "데모"], download: ["Download", "내려받기"], prompts: ["Prompts", "프롬프트"] } as const;
const t = (k: keyof typeof T) => T[k][lang === "en" ? 0 : 1];

const rail = document.getElementById("rail")!, frame = document.getElementById("gframe") as HTMLIFrameElement, tt = document.getElementById("tt")!;
let list = scenarios(lang), shown: Scenario | null = null, upto = -1;
// The sessions run in this visit, in this language: how far each got and when it started.
let ran: Ran = {};

// ---- The app on the right: it takes the record from WHRecord.render and asks through __whRecordSend ----
let ready = false;
const app = () => { try { return (frame.contentWindow as any)?.WHRecord; } catch { return null; } };
const draw = () => { if (ready && shown) try { app().render(appFor(shown, upto, lang, list, ran)); } catch {} };
(window as any).__whRecordSend = (m: { do?: string; id?: string; lang?: string }) => {
  if (m.do === "open" && m.id) {
    const i = list.findIndex((s) => s.app.session.id === m.id);
    if (i < 0 || term.busy) return;
    term.pick(i);
    term.replay();
  } else if (m.do === "lang" && (m.lang === "en" || m.lang === "ko") && m.lang !== lang) setLang(m.lang);
};
const loadApp = () => {
  ready = false; frame.src = `/demo/?lang=${lang}`;
  const wait = () => { if (app()) { ready = true; if (!shown) idle(); else draw(); } else setTimeout(wait, 80); };
  setTimeout(wait, 120);
};
// Before anything ran: the app open on the session about to run, with only its prompt.
const idle = () => { if (ready) try { app().render(appFor(list[term.sel], -1, lang, list, ran)); } catch {} };

// ---- The prompts on the left ----
const paintRail = () => {
  const sel = term.sel;
  rail.innerHTML = `<div class="t-h">${t("prompts")}</div>` + list.map((sc, i) => {
    const n = ran[sc.id]?.n ?? -1, on = shown ? shown.id === sc.id : i === sel, next = !on && i === sel && !term.busy;
    const dots = sc.steps.map((s, k) => `<i class="${k <= n ? s.v : ""}"></i>`).join("");
    return `<button class="t-sc${on ? " on" : ""}${next ? " next" : ""}" data-i="${i}"><span class="t-l">${esc(sc.label)}</span><span class="t-dots">${dots}</span><span class="t-p">${esc(sc.prompt)}</span></button>`;
  }).join("");
  rail.querySelectorAll<HTMLButtonElement>(".t-sc").forEach((b) => b.addEventListener("click", () => {
    if (term.busy) return;
    term.pick(+b.dataset.i!); term.send();
  }));
};

const term = mountClaude({
  root: document.getElementById("cc")!, list, lang, theme: "light",
  keys: () => !(document.activeElement instanceof HTMLButtonElement && document.activeElement.closest(".t-rail")),
  onPick: (i) => { if (!shown) { tt.textContent = `claude — ~/src/${list[i].project}`; idle(); } paintRail(); },
  onStart: (sc) => { shown = sc; upto = -1; ran[sc.id] = { n: -1, at: Date.now() }; tt.textContent = `claude — ~/src/${sc.project}`; draw(); paintRail(); },
  onStep: (sc, i) => { upto = i; ran[sc.id].n = Math.min(i, sc.steps.length - 1); draw(); paintRail(); },
});

// ---- Language ----
function setLang(next: Lang, first = false) {
  lang = next; document.documentElement.lang = lang;
  try { localStorage.setItem("whLang", lang); } catch {}
  document.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t as keyof typeof T)));
  document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.classList.toggle("on", b.dataset.l === lang));
  document.title = `WithHuman — ${t("demo")}`;
  list = scenarios(lang); ran = {}; shown = null; upto = -1;
  if (!first) { term.setList(list, lang); const u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u); }
  tt.textContent = `claude — ~/src/${list[term.sel].project}`;
  loadApp(); paintRail();
}
document.querySelectorAll<HTMLButtonElement>(".t-lang button").forEach((b) => b.addEventListener("click", () => b.dataset.l !== lang && setLang(b.dataset.l as Lang)));
setLang(lang, true);
if (q.has("run")) { term.pick(+(q.get("run") || 0)); term.send(); }
