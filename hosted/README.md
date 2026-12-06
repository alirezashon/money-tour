# Money Tour browser trial

The project website links to this separately hosted app. Visitors can sign in by email and run on-demand checks of the Money Tour website, sitemap and published npm package. The browser never accepts a target URL. The existing Codespace is available separately for developers.

| Plan | Checks per UTC day | Retention per new report | Price per 30 days |
| --- | ---: | ---: | ---: |
| Free | 5 | 24 hours | Free |
| 7-day history | 20 | 7 days | 2 USDT equivalent |
| 30-day history | 50 | 30 days | 5 USDT equivalent |

## Deploy on Arianet

1. Create a free BaaS project and a Site in the owner account. Apply the root `arianet/config.toml`, SQL migration and `trial` Edge Function. Keep JWT verification on. Enable the service key **inside Edge Functions only**. The API validates each user's session against Auth on every request. Keep email confirmation enabled and configure the Site's exact HTTPS return URL in Auth. Enable magic-link emails. A code template containing the Auth token also works.
2. Build from the repository root with `npm ci --include=dev --ignore-scripts && node hosted/build.mjs`. Publish `output/hosted` on the Site. The build reads the project's public `ARIANET_BAAS_URL` and `ARIANET_BAAS_ANON_KEY`. Keep the service key out of the Site build. Sessions are stored in the visitor's browser tab.
3. Sign in once with the owner's verified mailbox. Set the **Auth user ID** of that account as the Edge secret `MT_OWNER_ID`. The payment review screen and order email recipient both use that account. Configure a verified Mailerino sender in `MT_MAIL_FROM` and a send-only API key in `MT_MAIL_API_KEY`. Verify delivery to the owner's inbox before accepting payments.
4. Set a random `MT_CRON_KEY` in Edge secrets. Schedule an HTTP cron every six hours (UTC, `0 */6 * * *`) on the free project. This uses up to 124 scheduled calls in a 31-day month. Configure the job to POST `{"action":"maintenance"}` to the trial function, with the project anon key in `apikey` and `Authorization: Bearer …`, and the matching secret in `X-Maintenance-Key`. Run the job once. It removes expired objects, removes their database index entries and retries undelivered order notifications. One run processes up to 200 reports and five notices. Expired reports become inaccessible at their exact expiry time even between cleanup runs.
5. After checking sign-in, downloads and the review flow on the actual Site, set the GitHub repository Actions variable `MONEY_TOUR_TRIAL_URL` to its HTTPS address. Run the Documentation workflow. The English and Persian demo pages will link to the corresponding portal language.

## Storage and payments

To receive order notifications by email without a sending domain, request a free form key for the owner's mailbox from [Form Alert](https://www.form-alert.com/). Set `MT_FORM_ALERT_KEY` in Edge secrets. Send `{"action":"test_order_email"}` to the trial function using the same headers as maintenance. After the owner receives the test, set `MT_FORM_ALERT_LIVE=true` to open checkout. A configured form key takes precedence over Bale and Mailerino. The email includes the tracking ID and dashboard URL. The transaction hash, wallet and customer email stay in the authenticated portal.

For a domain-free owner notification, use a dedicated Bale bot. Start a private chat with your bot from the owner's account, verify the destination with a test message, then set `MT_BALE_BOT_TOKEN` and `MT_BALE_CHAT_ID` in Edge secrets. Use the positive ID of that private chat. When configured, Bale handles review notices in place of Mailerino. Only the tracking ID and a link to the authenticated dashboard are sent. Customer sign-in emails continue through the hosting provider. A failed delivery remains in the retry queue.

Reports are small JSON files at `check-results/<auth-user-id>/<check-id>.json` in a private bucket. They contain the fixed target, timestamps, HTTP status and latency. The database holds the index, quotas and payment ledger. Only the authenticated owner of a report can download it through the trial API. Billing records remain available for payment reconciliation independently of report retention.

Each invoice snapshots the asset, network, receiving address, exact amount and a 30-minute payment window. Wallets come from the [owner's published payment page](https://www.daname.ir/buy-me-a-coffee?lang=en). Non-USDT quotes require a recent CoinGecko rate. A small invoice-specific discount helps match transfers to orders. A customer who already paid can submit the transaction ID for one day after the quote expires.

The customer sees their tracking ID in **My orders**. A submitted transaction enters **Awaiting owner review**. Order approval may take 2 to 12 hours after the customer submits their transaction ID. Open **Payment review**, match the confirmed on-chain transfer to the invoice, and approve or decline. Approval enables the paid limits for 30 days. The same transfer cannot activate a second order on that network. Existing reports keep their original expiry. Customers can refresh their order status at any time.
