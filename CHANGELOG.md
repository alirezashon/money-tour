# Changelog

## 0.6.1

- Keep the default install to `ws`; install pinned SMTP/YAML support on first use in a package-owned feature directory, without changing host manifests or lockfiles.
- Use system fonts by default. Add `--font vazirmatn` and explicit feature preinstallation for offline deployments.
- Add sample based rolling availability/latency objectives, error budgets, short/long burn rates and authenticated low-cardinality Prometheus gauges.
- Add opt-in W3C trace propagation, saved correlation IDs and a host telemetry callback without requiring an SDK.
- Refresh the bilingual release roadmap with explicit shipped/current/planned states, document remaining telemetry work, and improve npm monitor discovery.


## 0.6.0 — release candidate

- Incident ownership, acknowledgement, maintenance windows and per-monitor or per-category policies for every probe type.
- Ordered, persistent webhook and host delivery retries with stable event IDs.
- Category-routed SMTP and a signed webhook receiver for existing applications.
- Filterable CSV and JSON reports with local date ranges, multi-monitor selection and result counts. Mobile audit cards show translated event names and inline raw details.
- Probe-specific inventory criteria, a prominent save action and optional completion-only scheduled logging.

## 0.5.3

- Ship compiled runtime files, dashboard assets, the README and license notices in the npm package. Source and examples are available on GitHub.
- Link the project support buttons and npm funding metadata to the Money Tour donation page.

## 0.5.2

- Open Swagger monitor setup in a keyboard-accessible dialog when an operation is selected. Preview and save stay visible while the form scrolls on smaller screens.
- Keep the operation list when changing method filters and ignore superseded requests when switching documents.

## 0.5.1

- Default the dashboard and documentation site to English. The dashboard keeps saved language choices and supports Persian and Arabic.
- Add real screenshots of the seven dashboard views to the website and guides, with previews in the README.

## 0.5.0

- Introduce the Money Tour brand, shift overview, incident queue and filtered monitor inventory.
- Add the Next.js documentation site and operator guide.

## 0.4.3

- Prevent host compression middleware from buffering live SSE events when the dashboard is embedded in Next.js or Express.

## 0.4.2

- Node 22 CommonJS-compatible export conditions for host frameworks that externalize server dependencies with require().

## 0.4.1

- Public GitHub repository metadata and a prepare script for direct Git dependency installation.
- Documented version-pinned GitHub installation, retaining the existing library, dashboard and storage format.

## 0.4.0

- Manual creation without OpenAPI; native network/resource/heartbeat checks and trusted custom adapters.
- Host authentication, read/run/manage permissions, scoped heartbeat tokens and protected status by default with host auth.
- Persistent encrypted logs, retention, filter/export UI and replaceable storage with an in-memory adapter for tests.
- Floating monitoring action dock, selected/batch actions, timing editor, manual webhooks and three-language UI additions.
- Full configuration replacement API, host capabilities, branding, CLI flags, MIT source distribution and integration/storage/probe documentation.
- Compatible with existing 0.3 encrypted data and `/monitor` mount paths.

## 0.3.0

- Persian, English and Arabic dashboard; isolated configurable base paths.

## 0.2.0

- Live SSE dashboard, dark/light themes and CSS animation.

## 0.1.0

- Standalone npm package, OpenAPI monitoring, encrypted file storage and CLI.
