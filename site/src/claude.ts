// A Claude Code session in the browser, as the terminal draws it: the welcome box, your prompt, the agent's
// messages, each tool call with its output, the hook's answer, and the input box with its status line.
// What happens to each call comes from the recording (recorded.ts); this file only draws it.
import { esc } from "./lib";
import type { Lang, Scenario, Step } from "./recorded";

type Opts = {
  root: HTMLElement; list: Scenario[]; lang: Lang;
  onPick?: (i: number) => void;
  onStep?: (sc: Scenario, i: number) => void;      // a call has its answer (i = steps.length: the turn ended)
  onStart?: (sc: Scenario) => void;
  onCall?: (sc: Scenario, i: number) => void;      // a call's line pressed
  keys?: () => boolean;                             // whether typing goes to this terminal now
  fast?: boolean;
  theme?: "dark" | "light";                         // Claude Code's dark theme, or its light one
  start?: number;                                   // the prompt picked at first; -1 none
  keep?: boolean;                                   // after a run, nothing picked (else the next prompt)
  onDone?: (sc: Scenario) => void;                  // a run ended
};

const GLYPHS = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];
const VERBS = {
  en: ["Thinking", "Pondering", "Percolating", "Mulling", "Noodling", "Cogitating", "Brewing", "Reticulating"],
  ko: ["생각하는 중", "궁리하는 중", "곱씹는 중", "따져 보는 중", "정리하는 중", "살펴보는 중", "엮어 보는 중", "고민하는 중"],
};
// Claude Code's own words on screen, in the page's language.
const W = {
  en: { welcome: "Welcome to <b>Claude Code</b>!", help: "/help for help, /status for your current setup", cwd: "cwd", interrupt: "esc to interrupt",
    keys: "<kbd>↑↓</kbd> prompts <kbd>tab</kbd> fill <kbd>⏎</kbd> send", mode: "WithHuman · enforce",
    read: (n: number) => `Read <b>${n}</b> lines`, expand: "(ctrl+r to expand)", collapse: "(ctrl+r to collapse)", more: (n: number) => `… +${n} lines (ctrl+r to expand)`,
    updated: (f: string, a: number, d: number) => `Updated <b>${f}</b> with ${[a && `${a} addition${a > 1 ? "s" : ""}`, d && `${d} removal${d > 1 ? "s" : ""}`].filter(Boolean).join(" and ")}`,
    hook: "Running PreToolUse hook…", error: (t: string) => `PreToolUse:${t} hook error: `, empty: "(No content)" },
  ko: { welcome: "<b>Claude Code</b>에 오신 것을 환영합니다!", help: "/help 도움말, /status 현재 설정", cwd: "작업 폴더", interrupt: "esc로 중단",
    keys: "<kbd>↑↓</kbd> 프롬프트 <kbd>tab</kbd> 채우기 <kbd>⏎</kbd> 보내기", mode: "WithHuman · 차단 모드",
    read: (n: number) => `<b>${n}</b>줄 읽음`, expand: "(ctrl+r로 펼치기)", collapse: "(ctrl+r로 접기)", more: (n: number) => `… +${n}줄 (ctrl+r로 펼치기)`,
    updated: (f: string, a: number, d: number) => `<b>${f}</b> 수정: ${[a && `${a}줄 추가`, d && `${d}줄 삭제`].filter(Boolean).join(", ")}`,
    hook: "PreToolUse 훅 실행 중…", error: (t: string) => `PreToolUse:${t} 훅 오류: `, empty: "(내용 없음)" },
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The tool line Claude Code prints: Edit shows as Update; MCP tools as "server - tool (MCP)".
const title = (s: Step) => s.head.replace(/^Edit\(/, "Update(");
const split = (h: string) => { const m = h.match(/^([^(]+?(?: \(MCP\))?)\((.*)\)$/s); return m ? [m[1], m[2]] : [h, ""]; };

// Line diff for an Update block: unchanged lines as context, the rest as removed or added.
function diff(a: string[], b: string[]) {
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const out: { t: " " | "-" | "+"; s: string }[] = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push({ t: " ", s: a[i] }); i++; j++; }
    else if (i < n && (j >= m || d[i + 1][j] >= d[i][j + 1])) out.push({ t: "-", s: a[i++] });
    else out.push({ t: "+", s: b[j++] });
  }
  return out;
}

export function mountClaude(o: Opts) {
  const { root } = o;
  root.classList.add("cc");
  if (o.theme === "light") root.classList.add("cc-light");
  root.innerHTML = `<div class="cc-tx"></div><div class="cc-in"></div><div class="cc-foot"><span class="cc-hint"></span><span class="cc-mode"><i></i></span></div>`;
  const tx = root.querySelector<HTMLElement>(".cc-tx")!, inp = root.querySelector<HTMLElement>(".cc-in")!, hint = root.querySelector<HTMLElement>(".cc-hint")!;
  let list = o.list, lang = o.lang, sel = o.start ?? 0, typed = 0, busy = false, run = 0, fast = !!o.fast;
  const w = () => W[lang];

  const add = (html: string, cls: string) => {
    const el = document.createElement("div"); el.className = cls; el.innerHTML = html; tx.appendChild(el);
    tx.scrollTo({ top: tx.scrollHeight, behavior: "smooth" }); return el;
  };
  const welcome = (project: string) => {
    tx.innerHTML = "";
    root.querySelector(".cc-mode")!.innerHTML = `<i></i>${w().mode}`;
    add(`<div class="cc-hi"><span class="cc-star">✻</span> ${w().welcome}</div><div class="cc-sub">${w().help}</div><div class="cc-sub">${w().cwd}: /Users/dev/src/${esc(project)}</div>`, "cc-welcome");
  };

  // ---- The input box ----
  const paint = () => {
    const p = sel < 0 ? "" : list[sel].prompt;
    inp.classList.toggle("off", busy);
    inp.innerHTML = busy
      ? `<span class="cc-gt">&gt;</span><span class="cc-ghost"></span>`
      : `<span class="cc-gt">&gt;</span><span class="cc-me">${esc(p.slice(0, typed))}</span><span class="cc-caret"></span><span class="cc-ghost">${esc(p.slice(typed))}</span>`;
    hint.innerHTML = busy ? `<span class="cc-dim">${w().interrupt}</span>` : w().keys;
  };
  // Where a session is kept to read, picking the next one opens a fresh terminal in its folder.
  const pick = (i: number) => { if (busy) return; sel = i < 0 ? -1 : i % list.length; typed = 0; if (o.keep && sel >= 0) welcome(list[sel].project); paint(); o.onPick?.(sel); };
  const typeTo = (n: number) => { if (sel < 0) return; typed = Math.max(0, Math.min(list[sel].prompt.length, n)); paint(); };
  const fill = async () => { if (sel < 0) return; const p = list[sel].prompt; while (typed < p.length && !busy) { typeTo(typed + 2); await sleep(fast ? 0 : 14); } };

  // ---- One tool call: the line, the hook's wait, then its output or the hook's error ----
  const outBlock = (text: string, hidden?: string | null, keep = 4, read = false) => {
    const lines = text.replace(/\n+$/, "").split("\n");
    const full = lines.map((l) => esc(l)).join("\n").replace(hidden ? esc(hidden) : "\u0000", (m) => `<mark>${m}</mark>`);
    const short = read ? w().read(lines.length) : esc(lines.slice(0, keep).join("\n")).replace(hidden ? esc(hidden) : "\u0000", (m) => `<mark>${m}</mark>`);
    const more = read || lines.length > keep;
    const el = document.createElement("div"); el.className = "cc-out";
    const draw = (open: boolean) => {
      el.innerHTML = `<span class="cc-l">⎿</span><span class="cc-o">${open ? full : short}${more ? `${read || open ? "" : "\n"}<button class="cc-more${hidden ? " has" : ""}">${open ? w().collapse : read ? " " + w().expand : w().more(lines.length - keep)}</button>` : ""}</span>`;
      el.querySelector("button")?.addEventListener("click", () => draw(!open));
    };
    draw(false); return el;
  };
  const updateBlock = (s: Step) => {
    const i = s.input as { file_path: string; old_string: string; new_string: string };
    const rows = diff(i.old_string.split("\n"), i.new_string.split("\n"));
    const adds = rows.filter((r) => r.t === "+").length, dels = rows.filter((r) => r.t === "-").length;
    let n = s.line ?? 1;
    const body = rows.map((r) => {
      const k = n; if (r.t !== "-") n++;
      return `<div class="cc-d ${r.t === "+" ? "add" : r.t === "-" ? "del" : ""}"><span class="cc-n">${k}</span><span class="cc-s">${r.t}</span><span>${esc(r.s) || " "}</span></div>`;
    }).join("");
    const el = document.createElement("div"); el.className = "cc-out";
    el.innerHTML = `<span class="cc-l">⎿</span><span class="cc-o">${w().updated(esc(i.file_path), adds, dels)}<div class="cc-diff">${body}</div></span>`;
    return el;
  };

  const call = async (sc: Scenario, s: Step, me: number, i: number) => {
    const [name, arg] = split(title(s));
    const line = add(`<span class="cc-b run">⏺</span><span><b>${esc(name)}</b><span class="cc-arg">(${esc(arg)})</span></span>`, "cc-tool");
    if (o.onCall) { line.classList.add("cc-pick"); line.addEventListener("click", () => o.onCall!(sc, i)); }
    const wait = add(`<span class="cc-l">⎿</span><span class="cc-o cc-dim">${w().hook}</span>`, "cc-out");
    await sleep(fast ? 0 : Math.max(800, s.ms));
    if (me !== run) return;
    wait.remove();
    const dot = line.querySelector(".cc-b")!; dot.classList.remove("run");
    if (s.v === "deny" || s.v === "ask") {
      dot.classList.add("err");
      add(`<span class="cc-l">⎿</span><span class="cc-o cc-err">${w().error(esc(s.tool))}${esc(s.reason ?? "")}</span>`, "cc-out");
    } else {
      dot.classList.add("ok");
      tx.appendChild(s.tool === "Edit" ? updateBlock(s) : s.tool === "Read" ? outBlock(s.out, s.hidden, 0, true)
        : outBlock(s.out || w().empty, s.hidden));
      tx.scrollTo({ top: tx.scrollHeight, behavior: "smooth" });
    }
  };

  const think = async (me: number, ms: number) => {
    if (fast) return;
    const verbs = VERBS[lang], verb = verbs[Math.floor(Math.random() * verbs.length)];
    const el = add(`<span class="cc-g">✻</span><span class="cc-v">${verb}…</span><span class="cc-dim"> (${w().interrupt})</span>`, "cc-spin");
    const g = el.querySelector(".cc-g")!; let k = 0;
    const t = setInterval(() => { g.textContent = GLYPHS[k++ % GLYPHS.length]; }, 110);
    await sleep(ms); clearInterval(t); el.remove();
    if (me !== run) throw 0;
  };

  const send = async () => {
    if (busy || sel < 0) return;
    const sc = list[sel], me = ++run;
    busy = true; typed = 0; paint();
    welcome(sc.project);
    add(`<span class="cc-gt">&gt;</span> ${esc(sc.prompt)}`, "cc-user");
    o.onStart?.(sc);
    try {
      for (let i = 0; i < sc.steps.length; i++) {
        const s = sc.steps[i];
        await think(me, i ? 1100 : 1500);
        const say = s.say;
        add(`<span class="cc-b">⏺</span><span class="cc-txt">${esc(say)}</span>`, "cc-msg");
        await sleep(fast ? 0 : 650);
        await call(sc, s, me, i);
        if (me !== run) return;
        o.onStep?.(sc, i);
        // Time to read what came back; longer when the hook stopped it.
        await sleep(fast ? 0 : s.v === "deny" || s.v === "ask" ? 1600 : 700);
        if (me !== run) return;
      }
      await think(me, 1200);
      add(`<span class="cc-b">⏺</span><span class="cc-txt">${esc(sc.answer)}</span>`, "cc-msg");
      o.onStep?.(sc, sc.steps.length);
    } catch { return; }
    const done = list[sel];
    busy = false; sel = o.keep ? -1 : (sel + 1) % list.length; typed = 0; paint();
    if (!o.keep) o.onPick?.(sel);
    o.onDone?.(done);
  };

  addEventListener("keydown", (e) => {
    if (o.keys && !o.keys()) return;
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.("input,textarea")) return;
    if (busy) return;
    if (sel < 0) { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); pick(e.key === "ArrowUp" ? list.length - 1 : 0); } return; }
    if (e.key === "Enter") { e.preventDefault(); typed < list[sel].prompt.length ? fill().then(send) : send(); }
    else if (e.key === "Tab") { e.preventDefault(); fill(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); pick((sel + (e.key === "ArrowUp" ? -1 : 1) + list.length) % list.length); }
    else if (e.key === "Backspace") { e.preventDefault(); typeTo(typed - 1); }
    else if (e.key.length === 1 && e.key !== " ") { e.preventDefault(); typeTo(typed + 1 + (Math.random() < .3 ? 1 : 0)); }
    else if (e.key === " " && typed > 0) { e.preventDefault(); typeTo(typed + 1); }
  });
  inp.addEventListener("click", () => { if (!busy) fill(); });

  welcome(sel < 0 ? "" : list[sel].project); paint();
  return {
    pick, fill, send: async () => { await fill(); await send(); },
    // A session already in the record, drawn whole at once (opened from the app's list).
    replay: async () => { const was = fast; fast = true; typed = list[sel].prompt.length; await send(); fast = was; },
    get busy() { return busy; }, get sel() { return sel; },
    // A new language: the same session index, its words in the other language.
    setList(next: Scenario[], nextLang: Lang = lang) { run++; busy = false; list = next; lang = nextLang; typed = 0; welcome(sel < 0 ? "" : list[sel].project); paint(); },
  };
}
