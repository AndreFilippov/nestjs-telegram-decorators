export const TELEGRAM_MODULE_OPTIONS = Symbol('TELEGRAM_MODULE_OPTIONS');
export const TELEGRAM_EVENT_MATCHERS = Symbol('TELEGRAM_EVENT_MATCHERS');
export const TELEGRAM_HANDLER_METADATA = 'telegram:handler';
export const TELEGRAM_PARAM_METADATA = 'telegram:param';
export const TELEGRAM_CONTEXT_TYPE = 'telegram';

export const DEFAULT_POLLING_INTERVAL_MS = 1_000;
export const DEFAULT_POLLING_LIMIT = 100;
export const DEFAULT_POLLING_TIMEOUT_SEC = 30;
export const DEFAULT_API_TIMEOUT_MS = 10_000;
export const DEFAULT_API_RETRIES = 2;
