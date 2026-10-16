import type {GitHubIssue} from '../utils/githubClient';
export interface GitHubPreview {previewId:string;operation:Record<string,unknown>;remote:GitHubIssue|null;warning:string;expiresAt:number}
export function GitHubReview({preview,onApprove,onCancel,busy=false}:{preview:GitHubPreview;onApprove:()=>void;onCancel:()=>void;busy?:boolean}) {
 return <section className="hub-recovery github-review" aria-label="Review GitHub change" data-github-preview>
  <p className="hub-fine">Only this frozen preview is approved. Cancel the preview to prepare different content.</p>
  <strong>Review change to tylerboor-gif/LocAI-Studio</strong>
  {preview.remote&&<a href={preview.remote.url} target="_blank" rel="noreferrer">Current issue #{preview.remote.number}</a>}
  <pre className="hub-pre">{JSON.stringify(preview.operation,null,2)}</pre><p className="hub-fine">{preview.warning}</p>
  <div className="wq-actions"><button className="btn btn-ghost" disabled={busy} onClick={onCancel}>Cancel change</button><button className="btn btn-primary" disabled={busy} data-github-approve onClick={onApprove}>{busy?'Publishing…':'Approve GitHub change'}</button></div>
 </section>;
}
