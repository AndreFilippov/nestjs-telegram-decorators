import { TELEGRAM_PARAM_METADATA } from '../constants/telegram.constants';
import type { TelegramParamMetadata } from '../interfaces/telegram-handler.interfaces';

export interface TelegramUserDecoratorOptions {
  nullable?: boolean;
}

export function TelegramUser(options: TelegramUserDecoratorOptions = {}): ParameterDecorator {
  return (target, propertyKey, parameterIndex) => {
    const method = target[propertyKey as keyof typeof target] as (...args: unknown[]) => unknown;
    const current = Reflect.getMetadata(TELEGRAM_PARAM_METADATA, method) as TelegramParamMetadata[] | undefined;

    Reflect.defineMetadata(
      TELEGRAM_PARAM_METADATA,
      [...(current ?? []), { index: parameterIndex, type: 'user', options }],
      method,
    );
  };
}
