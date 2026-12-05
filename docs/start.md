# Getting started

Money Tour requires Node.js 22.17 or later. Install the [npm package](https://www.npmjs.com/package/money-tour) in your project to run the standalone dashboard or [mount it in an existing admin application](integration.md).

```sh
npm install money-tour
npx money-tour serve --port 4310
```

Open [the local dashboard](http://127.0.0.1:4310/monitor/). English is the default. The language menu also offers Persian and Arabic. To set the initial language for your deployment, configure `defaultLanguage` or pass `--language fa` or `--language ar` to the CLI. The dashboard remembers each browser's choice.

## Run your first check

If you already see monitors or logs, the dashboard has opened the current OS user's saved store. Projects and ports share it by default. On Ubuntu it lives in `~/.swagger-monitor/`. Give each project its own `--data-dir` for separate histories. [Storage locations and examples](storage.md)

1. Choose **Manual monitor** in the workspace and select HTTP. Enter the health endpoint of a service you operate.
2. Set the expected status, timeout and check interval. Run a preview to send a real request. Save the monitor to start scheduled checks.
3. Open the live view to see its response time and result. Open the audit logs to find previous checks.

![Manual monitor setup, protocol selection and parameters](../website/public/screens/manual.webp)

## Import an existing API

Open the Swagger builder, enter the URL of an OpenAPI document or Swagger UI, and choose a read-only operation. Supply its required parameters, preview the request and save the monitor.

![OpenAPI workbench with an example specification](../website/public/screens/openapi.webp)

## Run one check from a terminal

```sh
npx money-tour check --probe-file node_modules/money-tour/examples/http-monitor.json
```

## Run the documentation site

Clone the repository to work on the documentation site.

```sh
git clone https://github.com/alirezashon/money-tour.git
cd money-tour/website
npm ci
npm run dev
```

Open [the local site](http://localhost:3000/). To deploy a static copy, run `npm run build` in the website directory and serve its `out` folder.

[راهنمای فارسی](start.fa.md)
