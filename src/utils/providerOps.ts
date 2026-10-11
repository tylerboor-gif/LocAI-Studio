import type { ProviderConnection } from './providerConnections';
import { connectionGeneration } from './connectionAvailability';

export interface ProviderOpsSnapshot {
  connectionId: string;
  provider: string;
  name: string;
  connected: boolean;
  region?: string;
  workspace?: string;
  generation: number;
  health: 'connected' | 'disconnected' | 'incomplete';
  lastError?: string;
}

export function providerOpsSnapshot(connection: ProviderConnection): ProviderOpsSnapshot {
  const region = connection.configValues?.region;
  const workspace = connection.configValues?.workspace ?? connection.configValues?.deployment;
  const connected = !!connection.connected;
  return {
    connectionId: connection.id,
    provider: connection.id,
    name: connection.name,
    connected,
    region,
    workspace,
    generation: connectionGeneration(connection.id) ?? 0,
    health: !connected ? 'disconnected' : connection.configComplete ? 'connected' : 'incomplete',
    lastError: connection.error,
  };
}
