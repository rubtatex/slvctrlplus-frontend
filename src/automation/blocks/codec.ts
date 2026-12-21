import * as Blockly from 'blockly/core';
import { javascriptGenerator } from 'blockly/javascript';

/**
 * A block automation is saved as a normal script: the generated code, followed by one comment
 * line holding the blocks themselves. The server only ever sees and runs plain code.
 */
const MARKER = '// @slvctrl-blocks:v1:';

const HEADER = [
  '// Built with the SlvCtrl+ block editor.',
  '// Edit the blocks rather than this code: it is rewritten each time the blocks change.',
  'var eventDevice = null;',
  'var notification = null;',
  '',
].join('\n');

export type WorkspaceState = { [key: string]: unknown };

const encode = (state: WorkspaceState): string => {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));

  return btoa(binary);
};

const decode = (payload: string): WorkspaceState => {
  const binary = atob(payload);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

  return JSON.parse(new TextDecoder().decode(bytes));
};

export function hasBlocks(script: string): boolean {
  return script.includes(MARKER);
}

/** Returns the blocks saved in a script, or null if the script was written by hand. */
export function extractBlocks(script: string): WorkspaceState | null {
  const index = script.lastIndexOf(MARKER);
  if (index === -1) {
    return null;
  }

  try {
    return decode(script.slice(index + MARKER.length).split('\n')[0]!.trim());
  } catch {
    return null;
  }
}

/** Removes the saved blocks, leaving a script that is edited as code from then on. */
export function stripBlocks(script: string): string {
  const index = script.lastIndexOf(MARKER);
  const code = index === -1 ? script : script.slice(0, index);

  return `${code.replace(HEADER, 'var eventDevice = null;\nvar notification = null;\n').trimEnd()}\n`;
}

export function workspaceToScript(workspace: Blockly.Workspace): string {
  const code = javascriptGenerator.workspaceToCode(workspace).trim();
  const state = Blockly.serialization.workspaces.save(workspace) as WorkspaceState;

  return `${HEADER}\n${code}\n\n${MARKER}${encode(state)}\n`;
}

/** What a new automation starts with. */
export const starterWorkspace: WorkspaceState = {
  blocks: {
    languageVersion: 0,
    blocks: [
      { type: 'slv_on_start', x: 40, y: 40 },
      { type: 'slv_on_device_event', x: 40, y: 200 },
    ],
  },
};
