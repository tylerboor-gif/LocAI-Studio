export declare const ALIBABA_MEDIATION_PREFIX: string;
export declare const PROVIDER_ASSET_PREFIX: string;
export declare function providerResultUrls(payload: unknown): string[];
export declare function resolveAlibabaUpstream(requestPath: string): { ok: true; region: string; workspace: string; url: string } | { ok: false; status: number; error: string };
