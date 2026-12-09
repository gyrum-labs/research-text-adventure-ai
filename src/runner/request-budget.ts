import type { LlmRequest } from '../agents/llm/provider.js';
import { CUT_OFF_RETRIES } from '../agents/policy.js';
import { outputTokensForRequest } from './limits.js';
import { RunBudgetExceeded, type RunBudgets } from './run.js';

interface RequestBudget {
  budgets: Pick<RunBudgets, 'maxOutputTokensPerTurn' | 'maxTotalTokens'>;
  tokensUsed: number;
  maxPromptBytes?: number;
}

/** Fit a provider request into the tokens left in the run before dispatch. */
export function budgetModelRequest(request: LlmRequest, limit: RequestBudget) {
  const bytes = new TextEncoder().encode(JSON.stringify({ system: request.system, messages: request.messages })).length;
  if (limit.maxPromptBytes !== undefined && bytes > limit.maxPromptBytes) {
    throw new RunBudgetExceeded('The AI prompt exceeded the request-size limit.');
  }
  // UTF-8 bytes conservatively bound text tokens. Allow for chat framing once.
  const inputAllowance = bytes + 1024;
  const retry = request.cutOffRetry ?? 0;
  const retriesBefore = Number.isInteger(retry) ? Math.min(Math.max(retry, 0), CUT_OFF_RETRIES) : 0;
  const due = outputTokensForRequest(limit.budgets.maxOutputTokensPerTurn, retriesBefore);
  const maxOutputTokens = Math.min(request.maxOutputTokens ?? due, due,
    limit.budgets.maxTotalTokens - limit.tokensUsed - inputAllowance);
  if (maxOutputTokens < 1) throw new RunBudgetExceeded('The next model request would exceed the token budget.');
  return { inputAllowance, maxOutputTokens };
}
