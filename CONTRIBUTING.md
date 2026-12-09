# Contributing

Thanks for helping. Issues and pull requests are welcome.

1. `npm install`, then `npm test` and `npm run typecheck`.
2. Keep `src/core` free of React and DOM-framework imports: it is the
   framework-agnostic layer other bindings build on. DOM use there is limited
   to `guard.ts`.
3. Anything that decides whether a change is valid lives in a pure function in
   `src/core` (so servers can run it too) and has a test in `test/`.
4. Editor-facing wording is for non-technical people: short, plain, no jargon,
   and says what to do next.
5. Add a line to `CHANGELOG.md`.
