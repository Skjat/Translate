// Клиент Claude для браузера на базе официального SDK (vendor/anthropic-sdk.js).
import Anthropic from '../vendor/anthropic-sdk.js';
import { settings } from './store.js';
import { buildRequest, streamWithRecovery, webTools, estimateCost } from './claude-core.js';

let cached = null;

export class NoKeyError extends Error {
  constructor() {
    super('Добавьте API-ключ Claude в настройках, чтобы пользоваться этой функцией.');
    this.code = 'NO_KEY';
  }
}

export const hasKey = () => !!settings.apiKey.trim();

/** Клиент SDK. Ключ хранится только на этом устройстве и уходит напрямую в api.anthropic.com. */
export function getClient() {
  const apiKey = settings.apiKey.trim();
  if (!apiKey) throw new NoKeyError();
  const baseURL = settings.apiBase.trim() || undefined;
  const sig = apiKey + '|' + (baseURL || '');
  if (!cached || cached.sig !== sig) {
    cached = {
      sig,
      client: new Anthropic({ apiKey, baseURL, dangerouslyAllowBrowser: true, maxRetries: 2 }),
    };
  }
  return cached.client;
}

/**
 * Проверка ключа настоящим коротким запросом с теми же параметрами, что у чата. Одного списка
 * моделей мало: он отвечает и тогда, когда на счёте нет денег или модель недоступна.
 */
export async function testKey() {
  const base = { max_tokens: 2000, messages: [{ role: 'user', content: 'Это проверка связи. Ответь одним словом: готово.' }] };
  if (settings.chatWebSearch) base.tools = webTools(settings.model, { search: { max_uses: 1 } });
  const req = buildRequest(base, { model: settings.model, effort: 'low', display: 'updates' });
  const { message } = await streamWithRecovery(getClient(), req);
  return { model: settings.model, cost: estimateCost(settings.model, message.usage) };
}
