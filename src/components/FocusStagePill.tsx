// The pill on TIA's stage that brings the side list and the settings rail back, or puts them away (v6.9 session 4, Gate C2).
import { useSyncExternalStore } from 'react';
import { frontDoorFocus, setFrontDoorFocus, subscribeFrontDoor } from '../utils/frontDoor';
import { Button } from './ui';

export const PALETTE_KEYS = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '') ? '⌘K' : 'Ctrl+K';
export function FocusStagePill() {
  const focus = useSyncExternalStore(subscribeFrontDoor, frontDoorFocus, frontDoorFocus);
  return <Button variant="quiet" size="sm" className="focus-stage-pill" data-focus-stage={focus ? 'on' : 'off'}
    title={focus ? `Bring back the side list and the settings. ${PALETTE_KEYS} goes anywhere.` : 'Put the side list and the settings away'} onClick={() => setFrontDoorFocus(!focus)}>{focus ? 'Show sidebars' : 'Focus stage'}</Button>;
}
