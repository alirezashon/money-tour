import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { LiveSnapshot, MonitorActivity, MonitorView } from '../types';
import { appPath } from './paths';

export type LiveConnection = 'connecting' | 'live' | 'reconnecting';
export function useLiveMonitors(setMonitors: Dispatch<SetStateAction<MonitorView[]>>) {
  const [connection, setConnection] = useState<LiveConnection>('connecting');
  const [activities, setActivities] = useState<MonitorActivity[]>([]);
  const [activeChecks, setActiveChecks] = useState<MonitorActivity[]>([]);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let source: EventSource | null = null;
    const disconnect = () => { source?.close(); source = null; setConnection('reconnecting'); };
    const connect = () => {
      if (!navigator.onLine) { disconnect(); return; }
      source?.close();
      const current = new EventSource(appPath('/api/monitor/live'));
      source = current;
      current.addEventListener('snapshot', event => {
        if (source !== current) return;
        try {
          const snapshot = JSON.parse((event as MessageEvent<string>).data) as LiveSnapshot;
          setMonitors(snapshot.monitors);
          setActivities(snapshot.activities);
          setActiveChecks(snapshot.activeChecks);
          setLastSync(Date.now());
          setConnection('live');
        } catch { setConnection('reconnecting'); }
      });
      current.onerror = () => { if (source === current) setConnection('reconnecting'); };
    };
    connect();
    window.addEventListener('offline', disconnect);
    window.addEventListener('online', connect);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { source?.close(); source = null; window.clearInterval(clock); window.removeEventListener('offline', disconnect); window.removeEventListener('online', connect); };
  }, [setMonitors]);
  const state = lastSync !== null && now - lastSync > 35_000 ? 'reconnecting' : connection;
  return { connection: state as LiveConnection, activities, activeChecks: state === 'live' ? activeChecks : [], lastSync, now };
}
