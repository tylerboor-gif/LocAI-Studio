import { idbGet, idbPutStrict } from './idb';
import type { ArtifactCapability, InteractiveWebManifest } from './interactiveArtifact';
import { authorizeCapability, recordEnvelope, type ArtifactRuntimeEnvelope, type CapabilityClass, type DenialCode } from './artifactCapabilities';

export const ARTIFACT_BRIDGE_PROTOCOL = 'locai-artifact-v1' as const;
export const ARTIFACT_STATE_MAX_BYTES = 64 * 1024;

export interface ArtifactBridgeRequest {
  protocol: typeof ARTIFACT_BRIDGE_PROTOCOL;
  type: 'request';
  requestId: string;
  capability: ArtifactCapability;
  payload?: unknown;
}

export interface ArtifactBridgeResponse {
  protocol: typeof ARTIFACT_BRIDGE_PROTOCOL;
  type: 'response';
  requestId: string;
  ok: boolean;
  value?: unknown;
  error?: string;
  /** v6.6.6.6 Gate M — a structured reason whenever the host refuses a capability. */
  denial?: { code: DenialCode; capability: string; class: CapabilityClass };
}

const legalCapabilities = new Set<ArtifactCapability>(['state.read', 'state.write']);

export function artifactMessageSourceAuthorized(source: MessageEventSource | null, frameWindow: Window | null): boolean {
  return !!source && !!frameWindow && source === frameWindow;
}

export function parseArtifactBridgeRequest(data: unknown): ArtifactBridgeRequest | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.protocol !== ARTIFACT_BRIDGE_PROTOCOL || d.type !== 'request') return null;
  if (typeof d.requestId !== 'string' || !d.requestId || d.requestId.length > 160) return null;
  if (typeof d.capability !== 'string' || !legalCapabilities.has(d.capability as ArtifactCapability)) return null;
  return d as unknown as ArtifactBridgeRequest;
}

const stateKey = (artifactId: string, revision: number) => `artifact-runtime:${encodeURIComponent(artifactId)}:r${revision}`;

function serializedState(value: unknown): string {
  let json: string | undefined;
  try { json = JSON.stringify(value); } catch { throw new Error('State must be JSON-serializable.'); }
  if (json === undefined) throw new Error('State must be JSON-serializable.');
  if (new TextEncoder().encode(json).byteLength > ARTIFACT_STATE_MAX_BYTES) {
    throw new Error(`State exceeds the ${ARTIFACT_STATE_MAX_BYTES}-byte limit.`);
  }
  return json;
}

function failure(requestId: string, error: string): ArtifactBridgeResponse {
  return { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'response', requestId, ok: false, error };
}

/** Host-side authority. Identity is supplied only by the open viewer. */
export async function handleArtifactStateRequest(args: {
  request: ArtifactBridgeRequest;
  manifest: InteractiveWebManifest;
  artifactId: string;
  revision: number;
}): Promise<ArtifactBridgeResponse> {
  const { request, manifest, artifactId, revision } = args;
  /* v6.6.6.6 Gate M — the one authorization decision (enabled / reserved / unknown / undeclared). */
  const auth = authorizeCapability(request.capability, manifest.capabilities);
  if (!auth.ok) return { ...failure(request.requestId, auth.denial.reason), denial: { code: auth.denial.code, capability: auth.denial.capability, class: auth.denial.class } };
  if (manifest.revision !== revision) return {
    ...failure(request.requestId, 'Artifact revision is no longer authorized.'),
    denial: { code: 'revision-not-authorized', capability: request.capability, class: 'enabled' },
  };
  if (request.capability === 'state.read') {
    if (request.payload !== undefined && (typeof request.payload !== 'object' || request.payload === null || Object.keys(request.payload as object).length)) {
      return failure(request.requestId, 'state.read accepts no payload.');
    }
    const stored = await idbGet(stateKey(artifactId, revision));
    if (typeof stored !== 'string' || !stored) {
      return { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'response', requestId: request.requestId, ok: true, value: null };
    }
    try {
      return { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'response', requestId: request.requestId, ok: true, value: JSON.parse(stored) };
    } catch {
      return failure(request.requestId, 'Stored artifact state is invalid.');
    }
  }
  if (!request.payload || typeof request.payload !== 'object' || !Object.prototype.hasOwnProperty.call(request.payload, 'value')) {
    return failure(request.requestId, 'state.write requires a value payload.');
  }
  try {
    const json = serializedState((request.payload as { value: unknown }).value);
    await idbPutStrict(stateKey(artifactId, revision), json);
    return { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'response', requestId: request.requestId, ok: true, value: true };
  } catch (error) {
    return failure(request.requestId, error instanceof Error ? error.message : 'Artifact state write failed.');
  }
}

/** Tiny guest library; it exposes no host objects, credentials, identity or origin authority. */
export const ARTIFACT_GUEST_BRIDGE = `<script data-locai-bridge>(function(){var p='${ARTIFACT_BRIDGE_PROTOCOL}',n=0,pending=new Map();function request(capability,payload){return new Promise(function(resolve,reject){var requestId=Date.now().toString(36)+'-'+(++n).toString(36);pending.set(requestId,{resolve:resolve,reject:reject});parent.postMessage({protocol:p,type:'request',requestId:requestId,capability:capability,payload:payload},'*');});}addEventListener('message',function(e){var d=e.data;if(e.source!==parent||!d||d.protocol!==p||d.type!=='response'||typeof d.requestId!=='string')return;var q=pending.get(d.requestId);if(!q)return;pending.delete(d.requestId);if(d.ok)q.resolve(d.value);else q.reject(new Error(typeof d.error==='string'?d.error:'Artifact request failed.'));});Object.defineProperty(window,'locaiArtifact',{value:Object.freeze({request:request}),writable:false,configurable:false});})();</script>`;

/**
 * v6.6.6.6 Gate M2 — the neutral bridge entry point. Parses ANY well-formed
 * request (so a reserved or unknown capability gets a structured denial rather
 * than silence), authorizes it, delegates enabled state capabilities to the
 * unchanged `handleArtifactStateRequest`, and returns a receipt envelope.
 * Returns null only when the message is not an addressable request.
 */
export async function handleArtifactBridgeRequest(args: {
  data: unknown; manifest: InteractiveWebManifest; artifactId: string; revision: number; now?: () => number;
}): Promise<{ response: ArtifactBridgeResponse; envelope: ArtifactRuntimeEnvelope } | null> {
  const now = args.now ?? Date.now;
  const requestedAt = now();
  const d = args.data as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || d.protocol !== ARTIFACT_BRIDGE_PROTOCOL || d.type !== 'request' || typeof d.requestId !== 'string' || !d.requestId || d.requestId.length > 160) return null;
  const capability = typeof d.capability === 'string' ? d.capability : '';
  const auth = authorizeCapability(capability, args.manifest.capabilities);
  let response: ArtifactBridgeResponse;
  if (!auth.ok) response = { ...failure(d.requestId, auth.denial.reason), denial: { code: auth.denial.code, capability: auth.denial.capability, class: auth.denial.class } };
  else response = await handleArtifactStateRequest({ request: d as unknown as ArtifactBridgeRequest, manifest: args.manifest, artifactId: args.artifactId, revision: args.revision });
  const envelope: ArtifactRuntimeEnvelope = {
    requestId: d.requestId, artifactId: args.artifactId, revision: args.revision, capability, payload: d.payload,
    status: response.ok ? 'ok' : response.denial ? 'denied' : 'error',
    ...(response.ok ? { result: response.value } : { error: response.error }),
    ...(response.denial ? { denial: { ...response.denial, reason: response.error ?? 'Capability denied.' } } : {}),
    requestedAt, settledAt: now(),
  };
  recordEnvelope(envelope);
  return { response, envelope };
}
