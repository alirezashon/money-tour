import { createContext, useContext } from 'react';
import type { ProbeType } from '../types';
export interface RuntimeConfig {
  defaultSpecUrl:string; authenticated:boolean; permissions:('read'|'run'|'manage')[];
  capabilities:{probeTypes:ProbeType[];customProbes:{id:string;title:string}[];scheduledCheckLogs?:'all'|'completed';maxLogs:number;logRetentionDays:number};
  branding?:{name?:string;tagline?:string};
}
export const RuntimeContext=createContext<RuntimeConfig|null>(null);
export function useRuntime(){const config=useContext(RuntimeContext);return {config,canRun:config?.permissions.includes('run')??false,canManage:config?.permissions.includes('manage')??false};}
