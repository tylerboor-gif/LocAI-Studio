import type {HubJob} from '../utils/hub';
import {getTickets} from '../utils/tickets';
/** Fail-closed owner notice: fixture publisher must not become live authority. */
export function IssueJobPublishing({job}:{job:HubJob}) {
 const issues=getTickets().filter(t=>job.ticketIds?.includes(t.id)&&t.github);
 if(!issues.length||!job.codeJob?.staged)return null;
 return <section className="github-job-publisher hub-field" aria-label="Issue job publishing"><strong>Branch publishing · BLOCKED</strong><p role="status">This candidate keeps live publishing disabled. The contained Node verification guard is not an OS sandbox. Protecting frozen authorization and credentials from untrusted verification requires an isolated execution boundary and owner-approved follow-up.</p><p className="hub-fine">Your contained candidate, diff and verification receipts remain available. No branch, PR, merge or issue closure is performed by this job. The fixture publisher has passed scratch-Git recovery tests; live Mac acceptance remains pending.</p><a href="https://github.com/tylerboor-gif/LocAI-Studio/issues/27" target="_blank" rel="noreferrer">Publishing readiness · issue #27</a></section>;
}
