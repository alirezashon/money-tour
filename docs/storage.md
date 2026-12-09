# Storage locations, ownership and backups

## Default encrypted files

No database is required. Monitor configurations, latest results and bounded logs live in one AES-256-GCM encrypted file. Directory precedence:

1. Library `dataDir` / CLI `--data-dir`.
2. Environment `MONITOR_STORE_DIR`.
3. `path.join(os.homedir(), '.swagger-monitor')`.

Relative paths resolve from the Node process's current working directory. The service's OS account determines its home directory.

| Deployment | Example |
| --- | --- |
| Windows default | `%USERPROFILE%\.swagger-monitor` |
| Linux/macOS default | `$HOME/.swagger-monitor` |
| Project private data | `dataDir: './.private/monitor'` |
| Linux service | `dataDir: '/var/lib/my-admin/monitor'` |
| Container | Mount volume at `/data/monitor`; set `MONITOR_STORE_DIR=/data/monitor` |
| Windows service | `dataDir: 'C:\\ProgramData\\MyAdmin\\monitor'` with service-account ACLs |

### Why do previous monitors and logs appear?

By default, two projects run by the same OS account use the same store. Starting the dashboard on a different port or from another project directory opens the saved monitors and their retained check history. While a scheduler is running, enabled monitors continue to record checks at their configured intervals. The audit log contains Money Tour events such as scheduled checks, previews and configuration changes.

On Ubuntu, a user named `ali` with home directory `/home/ali` gets `/home/ali/.swagger-monitor/monitors.enc`. A service running as another user uses that account's home. For systemd, the service's `User=` setting determines the account. To see the default directory, run this as the same user and with the same environment as the Node process:

```sh
node -p "require('node:path').join(require('node:os').homedir(), '.swagger-monitor')"
```

To give one project its own history, set a dedicated directory on each launch. This example creates a separate store on its first write and leaves the existing history in place:

```sh
npx money-tour serve --port 4312 --data-dir "$HOME/.local/share/my-admin/money-tour"
```

## Files in the data directory

| File | Purpose |
| --- | --- |
| `monitors.enc` | Encrypted configuration, latest results and logs |
| `storage.key` | Generated key when no explicit secret is supplied |
| `store.lock` | Temporary write lock |
| `run-<id>.lock` | Temporary execution lock |
| `monitors.enc.<random-id>.tmp` | Atomic-write staging file |

Writes are staged, synced and renamed. POSIX permissions are restrictive; configure Windows directory ACLs for the service account. The running process necessarily has the encryption key; a colocated key is not a substitute for OS access controls.

`encryptionKey` overrides `MONITOR_ENCRYPTION_KEY`; otherwise a random `storage.key` is generated. Preserve the exact secret. Changing the secret alone does not re-encrypt data and makes the old file unreadable. Automatic key rotation is not implemented.

## Back up or move

1. Stop scheduling and writes cleanly (`await handler.close()` or stop the host).
2. Back up `monitors.enc` and `storage.key` together, or keep the external encryption secret in your secret manager.
3. Restore to the new private directory; configure its path and the same key.
4. Start the host and verify saved monitors before normal use.

Do not restore active lock files. Do not commit stores/keys/`.env`/backups or place them under public/static routes. Version 0.4 retains store version 1 and adds optional logs; existing 0.3 data remains usable.

## Retention

`maxLogs`: default 2,000, range 100–100,000. `logRetentionDays`: default 7, range 1–3,650. The first limit reached removes the oldest entries. With one monitor running every 77 seconds, the default two events per scheduled check fill 2,000 slots in about 21 hours. Seven days at this interval require about 15,710 slots for scheduled checks alone. Manual runs, other monitors, settings updates and notifications share the same capacity.

Set `scheduledCheckLogs: 'completed'`, `--scheduled-logs completed` or `MONITOR_SCHEDULED_LOGS=completed` to store one result per scheduled check. This roughly doubles the same example to 43 hours. Manual and preview checks keep both events, and live start signals remain available. Use `'all'` (default) to retain scheduled starts. Size the count independently with `maxLogs` / `--max-logs` / `MONITOR_MAX_LOGS` and the age with `logRetentionDays` / `--retention-days` / `MONITOR_LOG_RETENTION_DAYS`.

 Log writes prune expired rows; reads immediately hide expired rows. With no writes, expired data may remain encrypted on disk until the next mutation. Deleted monitors keep their history until retention expires.

Logs include time, event, monitor ID/name, actor, status, latency and numeric metrics. They omit response bodies, headers, credentials, webhook secrets and custom-probe config. Use non-sensitive display names. The separate live feed retains 60 events in memory. Exports contain at most 1,000 filtered rows; use API cursors for larger reads. Logs are operational history, not a tamper-evident compliance ledger.

## Custom storage

Supply `storage` to replace the entire default file implementation. The custom adapter owns persistence, encryption, access controls, backups and consistency. No local data/key files are created in this mode.

```ts
import type {MonitorData} from 'money-tour';
interface MonitorStorage {
  read(): Promise<MonitorData | null>;
  write(data: MonitorData): Promise<void>;
  lock(name: string): Promise<() => void | Promise<void>>;
}
```

`null` means empty. Return independent snapshots from `read()`. `write()` atomically replaces the full snapshot and resolves after commit. `lock('store')` serializes read-modify-write; `lock('run-<id>')` serializes a monitor's checks. Locks must cover **every process** sharing storage, support different names and release through the returned callback. A shared database needs advisory/distributed locks, not a process-local boolean. Failures must reject instead of silently returning empty data.

Use your existing PostgreSQL/MySQL/Redis/other driver and its transaction/lock facilities. No universal database adapter is bundled. `MonitorData` contains sensitive plaintext configuration when passed to the adapter; custom storage does not automatically inherit file encryption.

For intentionally temporary tests/sessions:

```js
import {createMemoryStorage, createMonitorService} from 'money-tour';
const storage = createMemoryStorage();
const monitor = createMonitorService({storage});
```

Memory storage clones snapshots and serializes access within one process. Sharing the same instance shares its data. **All data disappears on process exit.**
