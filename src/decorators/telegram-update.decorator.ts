import { TELEGRAM_PARAM_METADATA } from '../constants/telegram.constants';
import type { TelegramParamMetadata } from '../interfaces/telegram-handler.interfaces';

export function TelegramUpdate(): ParameterDecorator {
  return (target, propertyKey, parameterIndex) => {
    const method = target[propertyKey as keyof typeof target] as (...args: unknown[]) => unknown;
    const current = Reflect.getMetadata(TELEGRAM_PARAM_METADATA, method) as TelegramParamMetadata[] | undefined;

    Reflect.defineMetadata(
      TELEGRAM_PARAM_METADATA,
      [...(current ?? []), { index: parameterIndex, type: 'update' }],
      method,
    );
  };
}
