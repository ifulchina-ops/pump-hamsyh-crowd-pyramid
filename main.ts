// Crowd Pyramid — a pump.fun paper-trading bot for the agent-fun/replay/v2 harness.
// The grader runs `node /bot/main.ts`; all trading logic lives in strategy.ts and the wire
// protocol is handled by the kit's SDK shim, vendored byte for byte under vendor/.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
