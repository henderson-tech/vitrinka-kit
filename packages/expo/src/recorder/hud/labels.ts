/** Every string the recording HUD shows or speaks. */
import type { Spot } from '@vitrinka/link/dock';

export interface RecorderLabels {
  /** The states, announced when they change and part of `controls`. */
  recording: string;
  paused: string;
  offline: string;
  /** The server closed or refused the recording. */
  ended: string;
  /** Spoken for the capsule, e.g. "Recorder controls, recording, 01:24". */
  controls: (state: string, clock: string) => string;
  pause: string;
  resume: string;
  addNote: string;
  annotate: string;
  cancelAnnotation: string;
  more: string;
  /** Title of the ⋯ sheet. */
  menuTitle: string;
  stop: string;
  moveTo: string;
  /** Spoken for each spot of the Move to picker, e.g. "Move to top left". */
  moveToSpot: Record<Spot, string>;
  /** Spoken for the tab a tucked HUD leaves on a side edge. */
  showRecorder: string;
  noteTitle: string;
  notePlaceholder: string;
  sendNote: string;
  close: string;
  annotateHint: string;
  annotatePlaceholder: string;
  sendAnnotation: string;
}

/** The env-gated entry's HUD: tooling for testers, English only. */
export const ENGLISH: RecorderLabels = {
  recording: 'Recording',
  paused: 'Recording paused',
  offline: 'Recorder offline, retrying',
  ended: 'Recording ended on the server',
  controls: (state, clock) => `Recorder controls, ${state.toLowerCase()}, ${clock}`,
  pause: 'Pause recording',
  resume: 'Resume recording',
  addNote: 'Add note',
  annotate: 'Annotate a region',
  cancelAnnotation: 'Cancel annotation',
  more: 'More',
  menuTitle: 'Recorder',
  stop: 'Stop recording',
  moveTo: 'Move to',
  moveToSpot: {
    tl: 'Move to top left',
    tc: 'Move to top centre',
    tr: 'Move to top right',
    bl: 'Move to bottom left',
    bc: 'Move to bottom centre',
    br: 'Move to bottom right',
  },
  showRecorder: 'Show recorder',
  noteTitle: 'Note',
  notePlaceholder: "what's wrong / what to refine…",
  sendNote: 'Send note',
  close: 'Close',
  annotateHint: 'drag an area to annotate',
  annotatePlaceholder: "what's wrong / what to refine…",
  sendAnnotation: 'Send annotation',
};
