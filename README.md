# bobwithhuman.github.io

The WithHuman website, served by GitHub Pages from `main`.

- `index.html` — the landing page, built from `site/` (Vite + TypeScript, GSAP, Lenis) into one file:

```sh
cd site && npm install && npm run ship   # builds and copies dist/index.html to ../index.html
```

  `npm run dev` serves it with `demo/`, `docs/` and `assets/` from this folder.
- `demo/` — the personal app's record screen, built from `withhuman-viewer/web/langflow`
  in English. On its own it shows a demo session; the landing's demo opens it with `?embed` and
  renders its own sessions into it.

```sh
cd withhuman-viewer/web/langflow
npm run build:site
rm -rf ../../../bobwithhuman.github.io/demo && cp -r dist-site ../../../bobwithhuman.github.io/demo
```
