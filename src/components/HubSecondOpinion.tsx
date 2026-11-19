// ── HubSecondOpinion.tsx (v6.8.7.5 Gate 9, item 3) — THE SECOND-OPINION SEAT, IN THE CONVERSATION ──
//
// Shown under a plan that waits for Go. You pick one model (chips, no dropdown); the button carries the estimate before
// anything runs; its advice lands in the conversation as a line of its own. It never blocks Go and never edits the plan:
// this card has no Go, and nothing here is read by Go. Every action calls hubCommands.

import { useState } from 'react';
import type { HubJob } from '../utils/hub';
import type { HubCommands } from '../utils/hubCommands';
import { isSecondOpinionRunning, secondOpinionOffer, type OpinionChoice } from '../utils/hubSecondOpinion';
import { Button, ButtonRow } from './ui';

export function SecondOpinionCard({ job, commands, choices }: { job: HubJob; commands: HubCommands; choices: readonly OpinionChoice[] }) {
  const [picked, setPicked] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [asking, setAsking] = useState(false);
  const offer = secondOpinionOffer(job);
  const reading = isSecondOpinionRunning(job.id);
  if (!offer.enabled && !reading) return null;
  const choice = choices.find(c => `${c.provider}:${c.model}` === picked) ?? choices[0];
  const cost = choice ? commands.secondOpinionCost(job.id, choice) : null;
  const ask = () => {
    if (!choice) return;
    setAsking(true); setProblem(undefined);
    void commands.secondOpinion(job.id, choice).then(r => { setAsking(false); setProblem(r.ok ? undefined : r.reason); });
  };
  return (
    <li className="hub-thread-entry k-opinion" data-thread-entry="opinion" data-second-opinion-offer>
      <div className="hub-thread-line"><span className="hub-thread-who">LocAI</span><span className="hub-thread-title">Second opinion (optional)</span></div>
      <div className="hub-thread-answer">
        <p className="hub-fine">One model you pick reads the brief, the plan and the plan check, and replies with concerns as advice. It never changes the plan and never holds up Go.</p>
        {choices.length ? (
          <div className="hub-thread-to" role="group" aria-label="Who gives the second opinion" data-second-opinion-choices>
            {choices.map(c => {
              const key = `${c.provider}:${c.model}`; const on = key === `${choice?.provider}:${choice?.model}`;
              return <Button key={key} variant={on ? 'secondary' : 'quiet'} size="sm" aria-pressed={on} data-second-opinion-choice={key} onClick={() => setPicked(key)}>{c.label}</Button>;
            })}
          </div>
        ) : <p className="hub-thread-why">No connected model can give one. Connect a provider in Settings.</p>}
        <ButtonRow>
          <Button variant="secondary" size="sm" data-second-opinion-ask disabled={!choice || asking || reading || !offer.enabled} title={offer.reason ?? 'A paid turn on the model you picked. Its estimate is on the button.'} onClick={ask}>
            {asking || reading ? 'Reading the plan…' : `Ask for a second opinion · ${cost?.label ?? 'estimate pending'}`}
          </Button>
        </ButtonRow>
        {problem && <p className="hub-thread-problem" role="status" data-second-opinion-problem>{problem}</p>}
      </div>
    </li>
  );
}
