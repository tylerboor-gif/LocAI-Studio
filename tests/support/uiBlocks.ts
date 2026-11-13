// Drive the shared UI blocks (Select / Toggle) in react-test-renderer trees, the way a person would.
import type TestRenderer from "react-test-renderer";
type N = TestRenderer.ReactTestInstance;
/** The Toggle switch (role="switch") with this aria-label. */
export const switchByLabel = (root: N, label: string): N => {
  const hits = root.findAll(n => n.type === "button" && n.props.role === "switch" && n.props["aria-label"] === label);
  if (!hits.length) throw new Error(`no switch labelled "${label}"`);
  return hits[0];
};
/** The Select trigger button for this label (its aria-label is "<label>: <current>"). */
export const selectButton = (root: N, label: string): N => {
  const hits = root.findAll(n => n.type === "button" && n.props["aria-haspopup"] === "listbox" && String(n.props["aria-label"]).startsWith(`${label}: `));
  if (!hits.length) throw new Error(`no select labelled "${label}"`);
  return hits[0];
};
/** The current option label shown by a Select. */
export const selectedLabel = (root: N, label: string): string => String(selectButton(root, label).props["aria-label"]).slice(label.length + 2);
/** The values a Select offers: opens it, reads the options, then closes it. */
export const selectOptions = async (root: N, label: string, act: (f: () => Promise<void>) => Promise<void>): Promise<string[]> => {
  await act(async () => selectButton(root, label).props.onClick());
  const values = root.findAll(n => n.type === "li" && n.props.role === "option").map(n => String(n.props["data-value"]));
  await act(async () => selectButton(root, label).props.onClick());
  return values;
};
/** Open a Select and choose the option with this value. */
export const chooseOption = async (root: N, label: string, value: string, act: (f: () => Promise<void>) => Promise<void>) => {
  await act(async () => selectButton(root, label).props.onClick());
  const opt = root.findAll(n => n.type === "li" && n.props.role === "option" && n.props["data-value"] === value)[0];
  if (!opt) throw new Error(`no option "${value}" in "${label}"`);
  await act(async () => opt.props.onClick());
};
