/*
 * The command line.
 *
 * `play` is a person at the terminal. `agent` is a policy, headless. `replay`
 * checks that a recorded run still reproduces. `exp` runs an experiment.
 */

import { Command } from 'commander';
import { adventureById, ADVENTURES, findGoldPath } from '../adventures/index.js';
import { GOLD_PATH } from '../adventures/mission-impossible/gold-path.js';
import type { ContextStrategy } from '../agents/context.js';
import { play } from './play.js';
import {
  buildInterviewPrompt, createStaffSession, fetchStaffSummary, staffMove, runRoster, submitInterview,
} from './staff.js';
import { renderObservation } from '../kernel/render.js';
import { runAgent, type PolicyName } from './agent.js';
import { runExp02 } from './exp-02.js';
import { runExp03 } from './exp-03.js';
import { runExp04 } from './exp-04.js';
import { runExp05 } from './exp-05.js';
import { runExp06 } from './exp-06.js';
import { runComparison, renderComparison, providersFor } from './exp-08.js';
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { MatrixConfig } from '../runner/matrix.js';
import { createProvider, type ProviderName } from './provider.js';
import {
  BATCH_MODEL, writePlan, describeBatch, describeLedger, startBatch, publishReport, booksFor, pricesFor,
  type BatchOptions,
} from './batch.js';
import { replayTranscript } from '../runner/replay.js';

const program = new Command();

program
  .name('research-text-adventure-ai')
  .description('A text adventure you can play, and a laboratory for AI agents that try.')
  .version('0.1.0');

program
  .command('play')
  .description('Play the adventure at the terminal')
  .option('-s, --scenario <id>', 'which adventure', 'mission-impossible')
  .action(async (options: { scenario: string }) => {
    await play(adventureById(options.scenario));
  });

const staff = program
  .command('staff')
  .description('Play through the staff door (warp#23492): one move per call, the server holds the world');

staff
  .command('new')
  .description('Open a staff shift and draw the office into the folder')
  .requiredOption('--folder <dir>', 'the staff folder')
  .option('-s, --scenario <id>', 'which adventure', 'mission-impossible')
  .option('--url <base>', 'the session server', 'http://127.0.0.1:8787')
  .action(async (options: { folder: string; scenario: string; url: string }) => {
    try {
      const view = await createStaffSession({
        url: options.url,
        adventureId: options.scenario,
        folder: options.folder,
      });
      if (view.brief !== undefined) console.log(view.brief);
      if (view.help !== undefined) console.log(`\n${view.help}`);
      console.log(`\n${renderObservation(view.observation)}`);
      console.log(`\nMoves left: ${view.movesLeft}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'could not open a staff shift');
      process.exitCode = 1;
    }
  });

staff
  .command('move')
  .description('Make exactly one move in the folder\u2019s open shift')
  .argument('<command...>', 'the world command, e.g. take keycard')
  .requiredOption('--folder <dir>', 'the staff folder')
  .option('--url <base>', 'override the server recorded at staff new')
  .action(async (commandParts: string[], options: { folder: string; url?: string }) => {
    try {
      const view = await staffMove({
        folder: options.folder,
        command: commandParts.join(' '),
        url: options.url,
      });
      console.log(renderObservation(view.observation));
      console.log(`Moves left: ${view.movesLeft}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'the move failed');
      process.exitCode = 1;
    }
  });

staff
  .command('roster')
  .description('Run several staff over several shifts as one command')
  .requiredOption('--folder <dir>', 'the roster root folder')
  .requiredOption('--names <list>', 'staff names, comma-separated')
  .option('-s, --scenario <id>', 'which adventure every staff member plays', 'mission-impossible')
  .option('--shifts <n>', 'shifts per staff member', '1')
  .option('--url <base>', 'the session server', 'http://127.0.0.1:8787')
  .option('--blank-notebook', 'start every shift from a blank notebook', false)
  .action(async (options: {
    folder: string; names: string; scenario: string; shifts: string; url: string; blankNotebook: boolean;
  }) => {
    try {
      const commands = findGoldPath(options.scenario);
      if (commands === undefined) {
        console.error(`no scripted route for ${options.scenario}`);
        process.exitCode = 1;
        return;
      }
      const results = await runRoster({
        url: options.url,
        rootFolder: options.folder,
        staff: options.names.split(',').map((name) => name.trim())
          .filter((name) => name.length > 0)
          .map((name) => ({ name, adventureId: options.scenario })),
        shifts: Number(options.shifts),
        commandsFor: () => commands,
        blankNotebook: options.blankNotebook,
      });
      for (const one of results) {
        const played = one.shifts
          .map((shift) => `${shift.status} in ${shift.movesUsed} (replay ${shift.replayOk ? 'ok' : 'MISMATCH'})`)
          .join('; ');
        console.log(`${one.name}: ${played} — ${one.keptNotes ? 'kept notes' : 'left no notes'}`);
      }
      console.log(`result written to ${options.folder}/roster-result.json`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'the roster failed');
      process.exitCode = 1;
    }
  });

staff
  .command('interview')
  .description('Print the exit-interview prompt, or record an answer from a file')
  .requiredOption('--folder <dir>', 'the staff folder')
  .option('--answer-file <path>', 'record the interview answer held in this file')
  .option('--url <base>', 'override the server recorded at staff new')
  .action(async (options: { folder: string; answerFile?: string; url?: string }) => {
    try {
      if (options.answerFile !== undefined) {
        await submitInterview({
          folder: options.folder,
          text: readFileSync(options.answerFile, 'utf8'),
          url: options.url,
        });
        console.log('interview recorded');
        return;
      }
      const summary = await fetchStaffSummary({ folder: options.folder, url: options.url });
      console.log(buildInterviewPrompt(summary));
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'the interview failed');
      process.exitCode = 1;
    }
  });

program
  .command('agent')
  .description('Run a policy against the adventure, headless')
  .option('-s, --scenario <id>', 'which adventure', 'mission-impossible')
  .option('-p, --policy <name>', 'scripted, random or cooperative (archive exhibit)', 'scripted')
  .option('--seed <n>', 'seed for the random policy', '1')
  .option('--max-turns <n>', 'override the policy’s turn budget')
  .option('--seeds <n>', 'how many random-policy seeds to include', '20')
  .option('--matrix <path>', 'the matrix configuration', 'configs/matrix.default.json')
  .option('-o, --out <path>', 'where to write the transcript')
  .option('-q, --quiet', 'print only the summary', false)
  .action(async (options: Record<string, string | boolean>) => {
    await runAgent({
      adventure: adventureById(options.scenario as string),
      policy: options.policy as PolicyName,
      seed: Number(options.seed),
      maxTurns: options.maxTurns === undefined ? undefined : Number(options.maxTurns),
      transcriptPath: options.out as string | undefined,
      quiet: options.quiet as boolean,
    });
  });

program
  .command('replay')
  .description('Re-apply a transcript and check the hash chain')
  .argument('<file>', 'the transcript to replay')
  .option('-s, --scenario <id>', 'which adventure', 'mission-impossible')
  .action((file: string, options: { scenario: string }) => {
    const result = replayTranscript(file, adventureById(options.scenario));
    if (result.ok) {
      console.log(`replay: ${result.steps} command(s) reproduced exactly`);
      return;
    }
    console.error(
      `replay: MISMATCH at step ${result.mismatch?.step}\n` +
        `  expected ${result.mismatch?.expected}\n` +
        `  actual   ${result.mismatch?.actual}`,
    );
    process.exitCode = 1;
  });

program
  .command('exp')
  .description('Run one of the experiments')
  .argument('<number>', 'the experiment number, 01 to 06')
  .option('--provider <name>', 'mock, anthropic, openai or ollama', 'mock')
  .option('--model <name>', 'the model to ask for')
  .option('--base-url <url>', 'the endpoint of an OpenAI-compatible provider')
  .option('--api-key-env <name>', 'the environment variable the key is read from')
  .option('--strategy <name>', 'none, full, window or structured', 'structured')
  .option('--max-turns <n>', 'turn budget', '30')
  .option('--seeds <n>', 'how many random-policy seeds to include', '20')
  .option('--matrix <path>', 'the matrix configuration', 'configs/matrix.default.json')
  .option('--adventure <id>', 'which world the exp 05 matrix plays', 'mission-impossible')
  .option('--summarise-only', 'report the transcripts on disk without calling a provider', false)
  .action(async (number: string, options: Record<string, string | boolean>) => {
    switch (number) {
      case '01':
        await runAgent({
          adventure: adventureById('mission-impossible'),
          policy: 'scripted',
          transcriptPath: 'runs/exp-01/scripted.jsonl',
        });
        console.log('');
        console.log('The gold path:');
        console.log(`  ${GOLD_PATH.join(' · ')}`);
        break;
      case '02':
        console.log(runExp02(adventureById('mission-impossible')));
        break;
      case '03':
        console.log(
          await runExp03(adventureById('mission-impossible'), {
            provider: createProvider(options['provider'] as ProviderName, options['model'] as string | undefined, {
              ...(options['baseUrl'] === undefined
                ? {}
                : { baseUrl: String(options['baseUrl']) }),
              ...(options['apiKeyEnv'] === undefined
                ? {}
                : { apiKeyEnv: String(options['apiKeyEnv']) }),
            }),
            strategy: options['strategy'] as ContextStrategy,
            budgets: { maxTurns: Number(options['maxTurns']) },
          }),
        );
        break;
      case '04':
        console.log(
          await runExp04(adventureById('mission-impossible'), {
            seeds: Number(options['seeds'] ?? 20),
          }),
        );
        break;
      case '06':
        console.log(await runExp06());
        break;
      case '08': {
        const path = String(options['matrix'] ?? 'configs/matrix.live-questjs.json');
        const config = JSON.parse(readFileSync(path, 'utf8')) as {
          models: Array<{
            id: string;
            provider: string;
            model: string;
            baseUrl?: string;
            apiKeyEnv?: string;
          }>;
          conditions?: string[];
          seeds?: number;
          maxTurns?: number;
        };
        const cells = await runComparison({
          models: providersFor(config.models),
          conditions: config.conditions,
          seeds: config.seeds,
          maxTurns: config.maxTurns,
          root: 'runs/exp-08',
          resultsDir: 'results/exp-08',
        });
        console.log('Experiment 08: the engine comparison.');
        console.log('');
        console.log(renderComparison(cells));
        const solved = cells.filter((cell) => cell.outcome === 'success').length;
        console.log('');
        console.log(`solved ${solved} of ${cells.length} runs on the QuestKit engine`);
        break;
      }
      case '05': {
        const path = String(options['matrix'] ?? 'configs/matrix.default.json');
        const config = JSON.parse(readFileSync(path, 'utf8')) as MatrixConfig;
        const adventure = adventureById((options['adventure'] as string) ?? 'mission-impossible');
        console.log(
          await runExp05(adventure, {
            config,
            ...(options['summariseOnly'] === true ? { summariseOnly: true } : {}),
          }),
        );
        break;
      }
      default:
        console.error(`experiment ${number} is not implemented yet`);
        process.exitCode = 1;
    }
  });

program
  .command('adventures')
  .description('List the adventures')
  .action(() => {
    for (const adventure of Object.values(ADVENTURES)) {
      console.log(`${adventure.id}  ${adventure.title}  (${adventure.version})`);
    }
  });

program
  .command('batch')
  .description('The repeatability experiment: ten runs per world. Only `start` calls a model.')
  .option('--root <dir>', 'where the plan, books and runs live', 'runs/batch')
  .option('--runs <n>', 'runs per world', '10')
  .option('--model <name>', 'the model to plan or confirm against the saved plan')
  .option('--max-total-usd <usd>', 'the most this experiment may spend', '0.40')
  .option('--max-per-run-usd <usd>', 'the most one run may be reserved for', '0.02')
  .option('--world <id>', 'one world only. The default compares the mission and hotfix worlds')
  .option('--strategy <name>', 'the context strategy the agent reads: none, full, window, structured or map', 'structured')
  .action(async (options: Record<string, string>, command: { args: string[] }) => {
    const parsed: BatchOptions = {
      root: options.root!,
      runs: Number(options.runs),
      model: options.model ?? BATCH_MODEL.model,
      maxTotalUsd: Number(options.maxTotalUsd),
      maxPerRunUsd: Number(options.maxPerRunUsd),
      world: options.world,
      strategy: options.strategy,
    };
    const verb = command.args[0] ?? 'help';
    try {
      switch (verb) {
        case 'plan': {
          const prices = await pricesFor(parsed.model);
          await writePlan(parsed, prices);
          console.log(await describeBatch(parsed, prices));
          console.log(`plan written to ${parsed.root}/plan.json`);
          return;
        }
        case 'dry-run': {
          const prices = await pricesFor(parsed.model);
          console.log(await describeBatch(parsed, prices));
          console.log('dry run: no model was called.');
          return;
        }
        case 'status': {
          if (!existsSync(join(parsed.root, 'plan.json'))) {
            console.log('no plan on disk. Run `batch plan` first.');
            return;
          }
          const { ledger } = booksFor(parsed);
          console.log(describeLedger(ledger));
          return;
        }
        case 'start': {
          console.log(await startBatch({ root: parsed.root, model: options.model }));
          return;
        }
        case 'report': {
          console.log(`findings written to ${publishReport(parsed)}`);
          const { ledger } = booksFor(parsed);
          console.log(describeLedger(ledger));
          return;
        }
        default:
          console.log('usage: batch <plan|dry-run|status|start|report> [--root dir] [--runs n]');
          return;
      }
    } catch (error) {
      console.log(`batch ${verb} failed: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  });

await program.parseAsync(process.argv);
