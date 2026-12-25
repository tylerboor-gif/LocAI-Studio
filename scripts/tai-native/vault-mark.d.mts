export type VaultProviderId = 'xai' | 'xai-mgmt' | 'openai' | 'gemini' | 'anthropic' | 'kimi' | 'deepseek' | 'zai' | 'alibaba';
export declare const VAULT_MARK_PREFIX: string;
export declare const VAULT_MAX_BODY_BYTES: number;
export declare function vaultMark(provider: VaultProviderId): string;
export declare function vaultMarkOf(value: unknown): VaultProviderId | null;
export declare function markedProvider(get: (name: string) => string | null | undefined): VaultProviderId | null;
