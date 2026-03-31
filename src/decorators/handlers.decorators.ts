import { TELEGRAM_HANDLER_METADATA } from '../constants/telegram.constants';
import type {
  TelegramHandlerMetadata,
  TelegramHandlerType,
  TelegramPattern,
} from '../interfaces/telegram-handler.interfaces';

function appendHandlerMetadata(metadata: TelegramHandlerMetadata): MethodDecorator {
  return (_target, _propertyKey, descriptor) => {
    const current = Reflect.getMetadata(TELEGRAM_HANDLER_METADATA, descriptor.value!) as
      | TelegramHandlerMetadata[]
      | undefined;

    Reflect.defineMetadata(TELEGRAM_HANDLER_METADATA, [...(current ?? []), metadata], descriptor.value!);
    return descriptor;
  };
}

export function createTelegramHandlerDecorator(type: TelegramHandlerType) {
  return (pattern?: TelegramPattern): MethodDecorator => appendHandlerMetadata({ type, pattern });
}

export const Command = createTelegramHandlerDecorator('command');
export const Message = createTelegramHandlerDecorator('message');
export const Callback = createTelegramHandlerDecorator('callback');
export const EditMessage = createTelegramHandlerDecorator('edited_message');
export const Photo = createTelegramHandlerDecorator('photo');
export const Video = createTelegramHandlerDecorator('video');
