# Operator guide

The screenshots below show a running Money Tour dashboard with sample services.

## Shift overview

Check the connection indicator before interpreting a count. The overview reports the latest results of enabled monitors and the average latency of those with measurements. The incident queue lists up to six recently checked failing services. Select one to open its monitor details.

![Shift overview and a failing service in the incident queue](../website/public/screens/overview.webp)

## Inventory and actions

Search by monitor name or filter by status. A monitor card shows its latest result, timings and available actions. Select individual monitors for bulk actions. With no selection, run, pause and resume apply to all monitors. Bulk deletion requires a selection and confirmation.

![Service inventory showing the latest results](../website/public/screens/inventory.webp)

## Live checks

Use the live view to see in-flight checks, recent response times and the event stream. If the connection drops, check the sync indicator. Use the logs for events retained beyond the current stream.

![Live response times and check events](../website/public/screens/live.webp)

## Audit logs and notifications

Filter by monitor, text or level. On narrow screens, each event displays its timestamp, severity, localized title, monitor, actor and result together. Select its title to expand the original event code and raw details,. Open **Export report** to select inclusive local calendar dates, any combination of result statuses, and one or more monitors. Empty selections include all choices. “No check result” includes events such as configuration changes. The monitor selector includes deleted monitors while their history is retained. Expand additional filters to adjust severity or search. Preview the match count and download CSV or JSON containing every matching retained event. Each download reads the current store once, so newer activity may change the count after preview. Loading, an empty history and filters with no matches have distinct states. The audit page shows the host's age and count limits and its scheduled logging mode. [Log sizing and scheduled checks](storage.md)

The inventory shows the success condition for each probe. For example a DNS check requires at least one record of its configured type and any configured content match, while HTTP checks use the expected status. Configure failure and recovery webhooks when creating a monitor. Receivers can verify the signature before processing an alert.

![Audit log with sample check events](../website/public/screens/logs.webp)

## Service status

The status page summarizes each service and its last check. The host controls access through `publicStatus`. Assign read, run and manage permissions in the host application.

![Service status page listing the sample monitors](../website/public/screens/status.webp)

## Choose the right check

Use TLS for certificate expiry, HTTP for application assertions, and a heartbeat for a scheduled job. The host controls private targets, system probes and filesystem roots. See the [probe reference](probes.md), [manual and OpenAPI setup](start.md) and [storage guide](storage.md).

The overview and drill-down follow [Grafana's dashboard guidance](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/). The status filters and incident queue draw on [Datadog's monitor list](https://docs.datadoghq.com/monitors/manage/).

[راهنمای فارسی](operations.fa.md)
