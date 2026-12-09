import type { Observation } from '../kernel/types.js';
import type { AgentPolicy, PolicyContext } from './policy.js';

/** The conservator's public report to the registrar. */
export interface ArchiveHandoff {
  turn: number;
  from: 'conservator';
  to: 'registrar';
  mountCheck: string;
  accessionTag: string;
}

function inspectMount(observation: Observation): string {
  if (!observation.inventory.some((item) => item.id === 'condition-sheet')) {
    return 'take condition sheet';
  }
  if (observation.room.id !== 'workshop') return 'go workshop';
  if (!observation.inventory.some((item) => item.id === 'accession-tag')) {
    return 'take accession tag';
  }
  return 'check mount';
}

function reportInspection(observation: Observation, turn: number): ArchiveHandoff | undefined {
  const check = observation.goals.find((goal) => goal.id === 'mount' && goal.status === 'complete');
  const tag = observation.inventory.find((item) => item.id === 'accession-tag');
  if (check === undefined || tag === undefined) return undefined;
  return {
    turn,
    from: 'conservator',
    to: 'registrar',
    mountCheck: check.text,
    accessionTag: tag.name,
  };
}

function fileClearance(handoff: ArchiveHandoff): string[] {
  return [
    'go foyer',
    'go records',
    `certify ${handoff.accessionTag}`,
    'take certified copy',
    'go foyer',
    'go gallery',
    'submit certified copy',
    'open exhibit',
  ];
}

/** Two scripted policies take turns controlling the same archive game. */
export class ArchiveTeam implements AgentPolicy {
  readonly id = 'cooperative';
  private clearance?: string[];

  constructor(private readonly onHandoff: (handoff: ArchiveHandoff) => void) {}

  /** The role responsible for the most recent command. */
  get actor(): ArchiveHandoff['from'] | ArchiveHandoff['to'] {
    return this.clearance === undefined ? 'conservator' : 'registrar';
  }

  /** Pass control only after the conservator can report the public result. */
  async next({ observation, turn }: Pick<PolicyContext, 'observation' | 'turn'>): Promise<string | null> {
    if (this.clearance === undefined) {
      const handoff = reportInspection(observation, turn);
      if (handoff === undefined) return inspectMount(observation);
      this.clearance = fileClearance(handoff);
      this.onHandoff(handoff);
    }
    return this.clearance.shift() ?? null;
  }
}
