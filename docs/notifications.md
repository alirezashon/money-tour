# Incident notifications

Money Tour records one incident per outage. Its built-in categories are `application`, `network`, `infrastructure` and `heartbeat`. Set a custom category such as `billing` for any monitor. The same policy works for manual probes, OpenAPI operations, heartbeats and custom adapters.

## Route checks to a team

```js
import { createMonitorService } from 'money-tour';
import { createEmailNotifier } from 'money-tour/email';

const notify = createEmailNotifier({
  host: process.env.SMTP_HOST,
  user: process.env.SMTP_USER,
  password: process.env.SMTP_PASSWORD,
  from: process.env.SMTP_USER,
  to: ['oncall@example.com'],
  routes: { billing: ['payments@example.com'] },
});
const service = createMonitorService({
  notify,
  notificationDefaults: { failures: 2 },
  categoryPolicies: { billing: { failures: 1, owner: 'Payments' } },
});
```

Use the same options with `createMonitorHandler` in an existing application. The port defaults to 465 with TLS. Port 587 requires STARTTLS. A provider mailbox supplies the sender address and SMTP credentials. Templates include the display name, event, timestamp, category and incident ID. Use non-sensitive display names. Sender, recipients and credentials come from trusted host configuration. Email exposes the category as a header for inbox filters and references the original message on recovery.

Open **Edit settings → Notification settings** in the dashboard. Configure the category, consecutive failures (1–20), events, delivery channels, owner and the local time when maintenance ends. Empty fields inherit the host setting. Category rules override global defaults and individual settings override category rules. An empty events or channels list turns delivery off. A webhook URL configured on a monitor is required to use its webhook channel. The host channel calls the configured email notifier or a custom delivery callback.

For automation, supply `notificationPolicy` on creation or replace the policy with a settings PATCH. Send `{ "notificationPolicy": {} }` to restore inheritance. A manager can acknowledge the currently open incident by passing its ID as `acknowledgeIncident`. Opening or acknowledging an incident does not change the probe result. The next successful check closes it. Checks continue during maintenance. An outage that starts and ends entirely inside a mute window sends no page.

## Delivery and signed incoming webhooks

Health and queued notices are saved in the same monitor store. Each channel preserves order. Transient failures retry after 10, 30, 120 and 300 seconds on scheduler ticks or subsequent manual runs. A pending notice expires after one hour. Each monitor holds its most recent 64 channel deliveries. With scheduling off, a host can call `service.runDue()` to advance due work. Monitor replacement clears its old delivery queue to avoid sending earlier payloads to a new target.

A webhook keeps the original event, monitor and result fields and adds a delivery ID, incident ID, category and timestamp. Its signature covers the exact JSON bytes. For an existing Web Request handler:

```js
import { createEmailWebhookHandler } from 'money-tour/email-webhook';

const receiver = createEmailWebhookHandler({
  secret: process.env.NOTIFICATION_SIGNING_SECRET,
  receiptFile: '/private/app-data/mail-receipts.sqlite',
  notify,
});
export const POST = (request) => receiver.handle(request);
```

Use a random signing secret of at least 32 bytes. The receiver checks the signature, event schema, body size and age before sending mail. SQLite receipts prevent replay across restarts and coordinate concurrent requests on the same local filesystem. A sender can retry a temporary 503 with the same delivery ID. SMTP acceptance and local persistence are separate operations. An interrupted acknowledgement can cause redelivery with the same message ID. Use one email path for a given destination to avoid independent copies. The receiver accepts the 0.6 event envelope.
