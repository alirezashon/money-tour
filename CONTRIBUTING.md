# Customize and contribute

The source and dashboard are MIT-licensed. You may inspect, modify, redistribute and use them commercially subject to the license. The GitHub repository contains `src/`, the documentation, TypeScript configuration and build scripts. Keep the lockfile when working from the repository for reproducible dependency installation.

1. Install Node.js 22.17 or newer and run `npm ci` from the source repository (or `npm install` when working from an archive without its lockfile).
2. Change server behavior in `src/server.ts`, service behavior in `src/index.ts`/`src/core/`, or UI in `src/ui/`.
3. `styles.css` contains theme variables and CSS animations; `messages.ts` and `suite-messages.ts` contain Persian/English/Arabic translations.
4. Run `npm run typecheck`, `npm run build`, `npm test` and `npm run test:package` as relevant. The repository contains tests and test fixtures; the consumer archive excludes them.
5. Create your own archive with `npm pack`. If publishing a fork, choose a package name/scope you control.

Use options, custom storage and custom probes before modifying internals when they fit your needs. `branding` changes display name/tagline, `defaultLanguage` sets the initial language, and `basePath` changes routes without rebuilding. For arbitrary design or behavior changes, edit the source and rebuild; no hosted control plane or paid customization gate is involved.

Do not include real credentials, user data or private endpoints in fixtures. Test certificates are localhost-only development fixtures and are not shipped in the npm package. Retain bundled dependency notices and [Vazirmatn's OFL license](docs/licenses/Vazirmatn-OFL.txt) when redistributing fonts.
