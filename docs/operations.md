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

Filter by monitor, text or level. Select an event for detail or export results as JSON or CSV for a shift report. Configure failure and recovery webhooks when creating a monitor. Receivers can verify the signature before processing an alert.

![Audit log with sample check events](../website/public/screens/logs.webp)

## Service status

The status page summarizes each service and its last check. The host controls access through `publicStatus`. Assign read, run and manage permissions in the host application.

![Service status page listing the sample monitors](../website/public/screens/status.webp)

## Choose the right check

Use TLS for certificate expiry, HTTP for application assertions, and a heartbeat for a scheduled job. The host controls private targets, system probes and filesystem roots. See the [probe reference](probes.md), [manual and OpenAPI setup](start.md) and [storage guide](storage.md).

The overview and drill-down follow [Grafana's dashboard guidance](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/). The status filters and incident queue draw on [Datadog's monitor list](https://docs.datadoghq.com/monitors/manage/).

[راهنمای فارسی](operations.fa.md)
