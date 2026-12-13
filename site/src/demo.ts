// The landing's demo window: Claude Code on the left (claude.ts), WithHuman's record on the right, both fed by
// sessions recorded on the real engine. The prompts sit under the window, with the way to the full-screen demo.
import "./claude.css";
import gsap from "gsap";
import { $, $$, esc, fine, q, reduced, still } from "./lib";
import { mountClaude } from "./claude";
import { appFor, scenarios, type Scenario } from "./recorded";

// Lucide maximize-2.
const MAX = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/></svg>`;

export function initDemo() {
  const pin = $("#demo-pin"), win = $("#win"), term = $("#term"), frame = $<HTMLIFrameElement>("#gframe"), chips = $("#demo-chips");
  const list = scenarios("en");
  let shown: Scenario | null = null, upto = -1, ready = false, inView = false;

  // The graph is the personal app's own page (demo/, about 2 MB compressed): loaded once the demo comes near.
  const load = () => { if (!frame.src) frame.src = frame.dataset.src!; };
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { load(); o.disconnect(); } }, { rootMargin: "1200px 0px" }).observe(pin);
  if (still) load();
  const draw = () => { if (ready && shown) try { (frame.contentWindow as any).WHRecord.render(appFor(shown, upto, "en", list, {})); } catch {} };
  const waitGraph = () => { try { if ((frame.contentWindow as any)?.WHRecord) { ready = true; draw(); return; } } catch {} setTimeout(waitGraph, 80); };
  waitGraph();
  const glow = () => { if (still) return; win.classList.remove("hit-b"); void win.offsetWidth; win.classList.add("hit-b"); };

  const paintChips = (sel: number) => {
    chips.innerHTML = list.map((s, i) => `<button class="${i === sel ? "on" : ""}" data-i="${i}">${esc(s.label)}</button>`).join("")
      + `<a class="full" href="try/?lang=en">${MAX}Full screen</a>`;
    $$<HTMLButtonElement>("button", chips).forEach((b) => b.addEventListener("click", () => { if (!cc.busy) { cc.pick(+b.dataset.i!); cc.send(); } }));
  };
  new IntersectionObserver((es) => (inView = es[0].isIntersecting), { threshold: .4 }).observe(win);
  const cc = mountClaude({ theme: "light",
    root: term, list, lang: "en", fast: still, keys: () => inView,
    onPick: (i) => { if (!shown) $(".tt", win).textContent = `claude — ~/src/${list[i].project}`; paintChips(i); },
    onStart: (sc) => { shown = sc; upto = -1; $("#gwait").style.opacity = "0"; $(".tt", win).textContent = `claude — ~/src/${sc.project}`; draw(); },
    onStep: (sc, i) => { upto = i; if (sc.steps[i]?.v === "deny") glow(); draw(); },
  });
  paintChips(0);

  // The window leans toward the pointer.
  if (fine && !reduced && !still) {
    const rx = gsap.quickTo(win, "rotationX", { duration: .8, ease: "power3" }), ry = gsap.quickTo(win, "rotationY", { duration: .8, ease: "power3" });
    pin.addEventListener("pointermove", (e) => { const r = pin.getBoundingClientRect(); ry(((e.clientX - r.left) / r.width - .5) * 3); rx(-((e.clientY - r.top) / r.height - .5) * 2); });
    pin.addEventListener("pointerleave", () => { rx(0); ry(0); });
  }

  // The graph takes the wheel for zooming; it sits behind a cover until clicked, so the page keeps scrolling.
  const cover = $("#shield-g");
  cover.addEventListener("click", () => cover.classList.add("off"));
  $("#graph").addEventListener("pointerleave", () => cover.classList.remove("off"));

  if (still) { cc.pick(+(q.get("sc") || 0)); cc.send(); }
}
