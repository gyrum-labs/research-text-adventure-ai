/*
 * The page's entry point.
 *
 * Reads the runtime configuration, opens the session on the configured
 * side, and wires the terminal to the document. Nothing else: the entry
 * point is where the browser and the tests part ways, so it stays thin.
 */

import { openSession, type SessionMode } from './client.js';
import { mountAdventureMedia } from './media/view.js';
import type { Session } from '../session/types.js';
import { createTerminal } from './ui.js';
import { mountWatchView } from './watch-view.js';
import {
  createScenarioSwitcher,
  defaultScenarioId,
  isScenario,
  scenarioChoices,
} from './scenario.js';

/** The configuration the page may set before the bundle runs. */
export interface RuntimeConfig {
  mode?: SessionMode;
  baseUrl?: string;
  adventureId?: string;
}

declare global {
  interface Window {
    TEXT_ADVENTURE_CONFIG?: RuntimeConfig;
  }
}

/** Boot the client into a root element. Exported for the tests. */
export async function boot(
  root: HTMLElement,
  config: RuntimeConfig = {},
  documentImpl: Document = document,
): Promise<void> {
  const requested = config.adventureId ?? defaultScenarioId();
  if (!isScenario(requested)) {
    const known = scenarioChoices().map(choice => choice.id).join(', ');
    throw new Error(`there is no scenario called "${requested}". Known scenarios: ${known}`);
  }
  const mode = config.mode ?? 'memory';
  const session = await openSession({ mode, baseUrl: config.baseUrl, adventureId: requested });
  const media = mountAdventureMedia(documentImpl);
  const showTerminal = (current: Session) => {
    documentImpl.title = current.adventure.title;
    return createTerminal({
      document: documentImpl,
      root,
      session: current,
      media: media?.bind(current.adventure.id),
    });
  };
  await showTerminal(session);

  // The watched panel is optional. A static host serves the game without the
  // demo server, so the choice of world cannot depend on it.
  const watchRoot = documentImpl.querySelector<HTMLElement>('#watch');
  const watch = watchRoot === null ? undefined : mountWatchView(watchRoot, {
    baseUrl: config.baseUrl ?? globalThis.location?.origin ?? '',
    adventureId: session.adventure.id,
    // The panel builds its option elements on the same document as the page,
    // so a stand-in document in the tests sees every element it should.
    createElement: (tagName: string) => documentImpl.createElement(tagName),
  });
  const playButton = documentImpl.querySelector<HTMLButtonElement>('#play-mode');
  const watchButton = documentImpl.querySelector<HTMLButtonElement>('#watch-mode');
  const show = (watching: boolean): void => {
    if (!watching) watch?.stop('Stopped the run.');
    root.hidden = watching;
    media?.show(!watching);
    if (watchRoot !== null) watchRoot.hidden = !watching;
    playButton?.setAttribute('aria-pressed', String(!watching));
    watchButton?.setAttribute('aria-pressed', String(watching));
  };
  // The toggle needs somewhere to go. A page without the watched panel has no
  // second view to switch to, so the buttons stay inert rather than blanking
  // the game the reader was playing.
  if (watchRoot !== null) {
    playButton?.addEventListener('click', () => show(false));
    watchButton?.addEventListener('click', () => show(true));
  }

  const note = documentImpl.querySelector<HTMLElement>('.scenario-note');
  const select = documentImpl.querySelector<HTMLSelectElement>('.scenario-select');
  const switcher = createScenarioSwitcher(requested, {
    initial: session,
    openSession: adventureId => openSession({ mode, baseUrl: config.baseUrl, adventureId }),
    showSession: async next => {
      root.textContent = '';
      await showTerminal(next);
    },
    watchScenario: adventureId => watch?.setScenario(adventureId),
    reportError: message => {
      media?.resume();
      if (note !== null) note.textContent = message;
      if (select !== null) select.value = switcher.scenarioId;
    },
  });
  if (select !== null) {
    for (const choice of scenarioChoices()) {
      const option = documentImpl.createElement('option');
      option.value = choice.id;
      option.textContent = choice.title;
      select.appendChild(option);
    }
    select.value = requested;
    select.addEventListener('change', () => {
      media?.suspend();
      void switcher.select(select.value);
    });
  }

  // A tab nobody is looking at should not hold a model request open.
  documentImpl.addEventListener('visibilitychange', () => {
    if (documentImpl.hidden) {
      watch?.stop('Stopped the run because the tab was hidden.');
      media?.stop();
    }
  });
  documentImpl.addEventListener('pagehide', () => {
    watch?.stop();
    media?.stop();
  });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const root = document.querySelector<HTMLElement>('#terminal');
  if (root !== null) {
    void boot(root, window.TEXT_ADVENTURE_CONFIG ?? {}).catch(error => {
      root.textContent = `Could not open the game: ${error instanceof Error ? error.message : String(error)}`;
    });
  }
}
