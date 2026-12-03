// ── integrationGrandfather.ts (v6.8.8.4 Gate D1) — MODELS THAT WERE IN LOCAI BEFORE "WIRED IN" MEANT ZERO GAPS ──
//
// Each model LocAI already offered on 2026-11-30, with the gaps src/utils/modelIntegration.ts found for it that day. The
// completeness test (tests/exact-models/v6884-integration-gaps.ts) fails on a gap not listed here, and on a new model with
// any gap; never on a listed one. SHRINK-ONLY: when a gap is closed, its entry is removed (the test says which); nothing
// is ever added to make a model pass. 44 models.

import type { IntegrationGap } from '../utils/modelIntegration';

export const INTEGRATION_GRANDFATHER: Readonly<Record<string, readonly IntegrationGap[]>> = {
  'xai:grok-4.7': ['control-on-fallthrough:temperature', 'price-restated-mismatch:cached-input', 'price-restated-mismatch:output', 'no-request-shape-test'],
  'xai:grok-4.6': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'xai:grok-4.5': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'xai:grok-4.3': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'xai:grok-4.20': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'xai:grok-build-0.1': ['no-exact-contract', 'control-on-fallthrough:temperature', 'control-on-fallthrough:effort', 'no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-6-astra': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-6.1-sol': ['no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-6-sol': ['no-request-shape-test'],
  'openai:gpt-6-luna': ['no-request-shape-test'],
  'openai:gpt-5.6-terra': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-5.6-sol': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-5.6-luna': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-5.5': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'openai:gpt-5.4-mini': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'openai:o4-mini': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-3.8-flash': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-4-carbon': ['contract-profile-disagree:functionCalling', 'contract-profile-disagree:hostedWebSearch'],
  'gemini:gemini-4-hydrogen': ['contract-profile-disagree:functionCalling', 'contract-profile-disagree:hostedWebSearch'],
  'gemini:gemini-4-argon': ['no-price-log-row'],
  'gemini:gemini-3.7-flash': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-3.6-flash': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-3.5-flash': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-3.5-flash-lite': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-3.1-flash-lite': ['no-exact-contract', 'control-on-family-rule:temperature', 'control-on-fallthrough:effort', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-3.1-pro-preview': ['no-exact-contract', 'control-on-family-rule:temperature', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-flash-latest': ['no-exact-contract', 'price-unresolved', 'no-price-log-row', 'no-request-shape-test'],
  'gemini:gemini-flash-lite-latest': ['no-exact-contract', 'price-unresolved', 'no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-opus-4-8': ['no-exact-contract', 'control-on-family-rule:effort', 'control-on-family-rule:thinking', 'no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-opus-5-5': ['price-restated-mismatch:input', 'price-restated-mismatch:output', 'no-request-shape-test'],
  'anthropic:claude-opus-5': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-sonnet-5-5': ['control-on-fallthrough:temperature', 'no-request-shape-test'],
  'anthropic:claude-sonnet-5': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-haiku-4-5-20251001': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-haiku-5-5': ['no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-fable-5-1': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'anthropic:claude-fable-5': ['no-exact-contract', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'kimi:kimi-k3': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'kimi:kimi-k2.7-code-highspeed': ['no-exact-contract', 'control-on-fallthrough:temperature', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'kimi:kimi-k2.7-code': ['no-exact-contract', 'control-on-fallthrough:temperature', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'kimi:kimi-k2.6': ['no-exact-contract', 'control-on-fallthrough:temperature', 'control-on-family-rule:effort', 'no-price-log-row', 'no-request-shape-test'],
  'deepseek:deepseek-flash': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'deepseek:deepseek-v4-pro': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
  'zai:glm-5.3-flash': ['no-exact-contract', 'no-price-log-row', 'no-request-shape-test'],
};
