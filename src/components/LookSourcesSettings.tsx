// ── LookSourcesSettings.tsx (v6.8.6.6, after Owner Checkpoint A) ─────────────────────────────────────────────────────
// Where TIA looks: the camera for "look at my desk", the camera and display for an ordinary look. Ty: the picker was
// buried in Diagnostics, then stood at the foot of System & Remote. Its one home is TIA › Abilities › Permissions & Sources
// (v6.8.8.11 Gate Z.0), built from the shared Select and SettingRow blocks. Diagnostics keeps a read-only line pointing here.
// Choosing a source is a default, never a permission: macOS access and each look's own capture grant still apply.
// Listing cameras and displays captures nothing. A chosen device that is not connected is never silently replaced.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, Select, SettingRow, Button, Toggle } from './ui';
import { DESK_SEE_LABEL, deskSeeAllowed, setDeskSeeAllowed, subscribeDeskSee } from '../utils/tai/senses/deskSense';
import { cameraKindWords, cameraListState, refreshCameraList, subscribeCameraList, type CameraInfo } from '../utils/tai/senses/cameraList';
import { screenTargets } from '../utils/tai/senses/vision';
import { lookPreferredTarget, setLookPreferredTarget, subscribeLookPreferred, type LookPreferenceKind, type LookPreferredTarget } from '../utils/tai/senses/lookDirect';

const usePreferred = (kind: LookPreferenceKind) => useSyncExternalStore(subscribeLookPreferred, () => lookPreferredTarget(kind), () => null);

/** The desk look's order in plain words, from what is connected now. */
export function deskOrderWords(chosen: LookPreferredTarget | null, cameras: CameraInfo[] | null): string {
  const deskView = cameras?.find(c => c.kind === 'desk-view');
  const first = deskView ? `${deskView.label}, which is offered now` : 'Desk View from your iPhone, when it is offered';
  if (!chosen) return `TIA uses ${first}. Otherwise TIA tells you and captures nothing; it never switches to your webcam on its own.`;
  if (deskView && chosen.id === deskView.id) return `TIA uses ${deskView.label}. Otherwise TIA tells you and captures nothing.`;
  const missing = !!cameras && !cameras.some(c => c.id === chosen.id);
  return `TIA uses ${first}; when it isn't, ${chosen.label}${missing ? ' (not connected now)' : ''}. If neither is there, TIA tells you and captures nothing.`;
}

export function LookSourcesSettings() {
  const desk = usePreferred('desk'), camera = usePreferred('camera'), display = usePreferred('screen');
  const cams = useSyncExternalStore(subscribeCameraList, cameraListState, cameraListState);
  const [displays, setDisplays] = useState<LookPreferredTarget[] | null>(null), [displayError, setDisplayError] = useState<string | null>(null);
  const listDisplays = async () => {
    try { const t = await screenTargets(); setDisplays(t.targets.filter(x => x.kind === 'display').map(x => ({ id: x.id, label: x.label }))); setDisplayError(null); }
    catch (e) { setDisplayError((e as Error).message); }
  };
  const list = () => { void refreshCameraList(); void listDisplays(); };
  useEffect(() => { const t = setTimeout(list, 0); return () => clearTimeout(t); }, []);   // listing captures nothing

  const cameraOptions = (none: string) => [{ value: '', label: none }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label, hint: cameraKindWords(c.kind) }))];
  const missing = (t: LookPreferredTarget | null, from: Array<{ id: string }> | null) => !!t && !!from && !from.some(x => x.id === t.id);
  const pick = (kind: LookPreferenceKind, from: Array<{ id: string; label: string }> | null) => (v: string) => { const t = from?.find(x => x.id === v); setLookPreferredTarget(kind, t ? { id: t.id, label: t.label } : null); };
  const control = (kind: LookPreferenceKind, current: LookPreferredTarget | null, from: Array<{ id: string; label: string }> | null, options: Array<{ value: string; label: string; hint?: string }>, label: string) =>
    from ? <Select label={label} width="lg" value={current && !missing(current, from) ? current.id : ''} options={options} onChange={pick(kind, from)} data-look-source-select={kind} />
      : <span className="ui-note">{current ? current.label : options[0].label}</span>;

  const deskSee = useSyncExternalStore(subscribeDeskSee, deskSeeAllowed, deskSeeAllowed);
  return (
    <Surface level={2} as="article" data-look-sources aria-labelledby="look-sources-h">
      <SurfaceHead id="look-sources-h" level={4} title="Where TIA looks"
        help="Which camera or display TIA uses when you ask her to look without naming one. Listing devices captures nothing."
        actions={<Button size="sm" variant="quiet" disabled={cams.loading} onClick={list}>{cams.loading ? 'Listing…' : 'List again'}</Button>} />
      {/* v6.8.8.3 Gate C (D8): the one home of this switch (it was also on "may do without asking"; the Desk Lab keeps its own working copy). */}
      <SettingRow label="Looking at the desk" data-look-source-row="desk-see" help="TIA may look at your desk while the Desk Lab is on. Nothing is saved."
        control={<Toggle label={DESK_SEE_LABEL} checked={deskSee} onChange={on => setDeskSeeAllowed(on)} data-tai-allowed-toggle="desk" />} />
      <SettingRow label="Desk look camera" data-look-source-row="desk"
        help={<span data-look-desk-order>{deskOrderWords(desk, cams.cameras)}</span>}
        control={control('desk', desk, cams.cameras, cameraOptions('Desk View only'), 'Desk look camera')} />
      <SettingRow label="Camera for other looks" data-look-source-row="camera"
        help={camera ? `Uses ${camera.label}${missing(camera, cams.cameras) ? ', which isn\'t connected now: TIA will ask, not switch' : ''}.` : 'TIA asks which camera when there is more than one.'}
        control={control('camera', camera, cams.cameras, cameraOptions('Ask each time'), 'Camera for other looks')} />
      <SettingRow label="Display" data-look-source-row="screen"
        help={display ? `Uses ${display.label}${missing(display, displays) ? ', which isn\'t connected now: TIA will ask, not switch' : ''}.` : 'TIA asks which display when there is more than one.'}
        control={control('screen', display, displays, [{ value: '', label: 'Ask each time' }, ...(displays ?? []).map(d => ({ value: d.id, label: d.label }))], 'Display')} />
      {cams.cameras && <p className="ui-note" data-look-camera-count>{cams.cameras.length ? `${cams.cameras.length} camera${cams.cameras.length === 1 ? '' : 's'} connected: ${cams.cameras.map(c => c.label).join(', ')}.` : 'This Mac reported no camera.'}</p>}
      {(cams.error || displayError) && <p role="alert" className="ui-alert">{cams.error ?? displayError}</p>}
    </Surface>
  );
}
