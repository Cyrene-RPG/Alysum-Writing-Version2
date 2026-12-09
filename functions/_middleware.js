import {enforceModerationNetwork} from '../core/server/http-handlers/moderation-network.mjs';
import {enforceAiPolicy} from '../core/server/http-handlers/ai-protection.mjs';
export const onRequest=context=>enforceAiPolicy(context,enforceModerationNetwork);
