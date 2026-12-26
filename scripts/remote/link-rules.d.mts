import type { ApprovalFields } from './tia-link-protocol.mjs';
/** What an approval shows, made from its fields alone (Home's words; the phone makes them again by itself). */
export declare function shownText(a: ApprovalFields): string;
export declare function approvalTier(capabilityId: string, effect?: string): 'ordinary' | 'send' | 'delete' | 'spend' | 'unknown';
export declare const PHONE_CAP_DEFAULT_USD: number;
