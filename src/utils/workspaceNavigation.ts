import {useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
/** Ephemeral presentation bridge. Existing workspaces alone mutate their stores. */
export type WorkspaceNavigation = {kind:'projects'|'roundtable';parentTitle:string;headerActions?:ReactNode;headerMeta?:ReactNode;content:ReactNode};
const views:Partial<Record<WorkspaceNavigation['kind'],WorkspaceNavigation>>={};
const listeners=new Set<()=>void>();
export function publishWorkspaceNavigation(view:WorkspaceNavigation) {views[view.kind]=view;listeners.forEach(fn=>fn());}
export function useWorkspaceNavigation(kind?:WorkspaceNavigation['kind']) {return useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn);};},()=>kind?views[kind]:undefined,()=>undefined);}
