/* ── components/CrashGuard.tsx (v5.1.9) ──────────────────────────────────────
 *
 * A white screen is the absence of information. This boundary catches a render
 * throw, keeps the chrome, and shows what failed.
 *
 * v5.1.7.2 keyed the App.tsx boundary on `page`. That cleared a previous page's
 * error on navigation — and ALSO remounted every keep-alive child, wiping
 * drafts, sources, results and in-flight work. The class of bug: an error
 * boundary must reset its STATE on navigation, not its CHILDREN.
 *
 * `resetKey` does that. Per-page `KeepAlive` wrappers isolate a throw so a
 * hidden tab cannot take down the one you are looking at (C2.1: display:none
 * still renders).
 */

import { useState, memo, Component, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import { SurfaceContext } from './SurfaceContext';

interface Props {
  children: ReactNode;
  /** Shown above the error, so the report says which surface failed. */
  where?: string;
  /**
   * When this value changes, the caught error is cleared WITHOUT remounting
   * children. Pass the current page id from App.tsx. Do not use React `key`
   * for this — `key` remounts the whole keep-alive tree.
   */
  resetKey?: string | number;
}

interface State {
  error: Error | null;
  stack: string;
  resetKey?: string | number;
}

export class CrashGuard extends Component<Props, State> {
  state: State = { error: null, stack: '', resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) {
      return { error: null, stack: '', resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ stack: info.componentStack ?? '' });
    console.error('[CrashGuard]', this.props.where ?? '', error, info.componentStack);
  }

  render() {
    const { error, stack } = this.state;
    if (!error) return this.props.children;

    const report = [
      `LocAI crash report`,
      this.props.where ? `Surface: ${this.props.where}` : '',
      `Error: ${error.message}`,
      '',
      error.stack ?? '',
      '',
      'Component stack:',
      stack.trim(),
    ].filter(Boolean).join('\n');

    return (
      <div style={{ padding: 28, maxWidth: 760 }}>
        <div className="card">
          <div className="card-title">Something in this view failed to render</div>
          <div className="card-subtitle">
            The rest of the app is still running. This panel exists so a failure shows you what
            broke instead of a blank page.
          </div>

          <div style={{
            marginTop: 16, padding: '12px 14px', borderRadius: 10,
            background: 'var(--bg3)', border: '1px solid var(--border)',
            fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.55,
            color: 'var(--text)', wordBreak: 'break-word',
          }}>
            {this.props.where && (
              <div style={{ color: 'var(--text-dimmer)', marginBottom: 6 }}>{this.props.where}</div>
            )}
            {error.message || String(error)}
          </div>

          {stack.trim() && (
            <details style={{ marginTop: 12 }}>
              <summary style={{ fontSize: 12, color: 'var(--text-dim)', cursor: 'pointer' }}>
                Where it happened
              </summary>
              <pre style={{
                marginTop: 8, padding: '10px 12px', borderRadius: 10,
                background: 'var(--bg3)', border: '1px solid var(--border)',
                fontSize: 11, lineHeight: 1.5, color: 'var(--text-dim)',
                whiteSpace: 'pre-wrap', maxHeight: 260, overflow: 'auto',
              }}>{stack.trim()}</pre>
            </details>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button
              className="btn"
              onClick={() => { void navigator.clipboard?.writeText(report); }}
            >Copy report</button>
            <button
              className="btn btn-ghost"
              onClick={() => this.setState({ error: null, stack: '' })}
            >Try again</button>
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 12, lineHeight: 1.5 }}>
            Your archive, keys and saved work are untouched — this is a rendering fault, not a data
            one. If &ldquo;Try again&rdquo; lands back here, the fault is deterministic; copy the
            report before reloading. Chat and Code recover their latest checkpoint; other unsaved views may still lose work.
          </div>
        </div>
      </div>
    );
  }
}

/**
 * Keep-alive page mount. Children stay in the tree behind `display:none` so
 * drafts, sources, results and in-flight work survive navigation. An inner
 * CrashGuard stops a throw on a hidden tab from taking down the visible one.
 *
 * v5.2.1 — THIS DIV IS A LINK IN EVERY PAGE'S HEIGHT CHAIN.
 * Before 5.1.9 a page's root element was a direct flex child of
 * `.main-content`, so `height: 100%` on it resolved against the bounded grid
 * row. This wrapper now sits in between. In the default (block) shape it has
 * NO height of its own, so a percentage height inside it resolves to `auto`
 * and any inner scroller grows to its content instead of scrolling.
 *
 * That is harmless on the routes where `.main-content` scrolls, and fatal on
 * the routes that turn page scrolling off (Gallery, Compare projects): there
 * is then no bounded ancestor anywhere and nothing can scroll. Those routes
 * pass `fill`, and the route stylesheet pins the mount as well — see
 * 05-canvas-notes.css, "THE PAGE MOUNT IS A LINK IN THE FLEX CHAIN".
 */
function KeepAliveMount({
  show,
  where,
  children,
  asFlex,
  fill,
}: {
  show: boolean;
  where: string;
  children: ReactNode;
  asFlex?: boolean;
  /** Roundtable / Compare-projects: fill leftover height of the main column. */
  fill?: boolean;
}) {
  const [visited,setVisited] = useState(show);
  if(show&&!visited)setVisited(true);
  if(!visited&&!show)return null;
  const style: CSSProperties = fill
    ? {
        display: show ? 'flex' : 'none',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        width: '100%',
      }
    : asFlex
      ? {
          display: show ? 'flex' : 'none',
          flexDirection: 'column',
          gap: 20,
          width: '100%',
        }
      : { display: show ? 'block' : 'none', width: '100%' };

  return (
    <div style={style} data-page-mount={where} aria-hidden={!show}>
      <SurfaceContext.Provider value={{ key: where, active: show }}>
        <CrashGuard where={where}>{children}</CrashGuard>
      </SurfaceContext.Provider>
    </div>
  );
}

// Hidden pages retain local state and running work, but do not receive every
// unrelated parent keystroke. Latest props arrive immediately on activation.
export const KeepAlive = memo(KeepAliveMount, (a, b) => !a.show && !b.show && a.where === b.where);
