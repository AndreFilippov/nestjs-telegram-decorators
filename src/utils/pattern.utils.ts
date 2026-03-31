import type { TelegramPattern } from '../interfaces/telegram-handler.interfaces';

export function matchesPattern(pattern: TelegramPattern | undefined, value: string | undefined): boolean {
  if (pattern === undefined) {
    return true;
  }

  if (value === undefined) {
    return false;
  }

  if (typeof pattern === 'string') {
    return value === pattern;
  }

  pattern.lastIndex = 0;
  return pattern.test(value);
}
