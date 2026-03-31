import type {
  TelegramCallbackQuery,
  TelegramMessage,
  TelegramUpdate,
  TelegramUser,
} from '../interfaces/telegram-api.interfaces';
import type { TelegramMatchedEvent } from '../interfaces/telegram-handler.interfaces';

export function extractTelegramUser(update: TelegramUpdate): TelegramUser | null {
  return (
    update.message?.from ??
    update.edited_message?.from ??
    update.channel_post?.from ??
    update.edited_channel_post?.from ??
    update.business_message?.from ??
    update.edited_business_message?.from ??
    update.callback_query?.from ??
    update.inline_query?.from ??
    update.chosen_inline_result?.from ??
    null
  );
}

export function getMessageLike(update: TelegramUpdate): TelegramMessage | null {
  return (
    update.message ??
    update.edited_message ??
    update.channel_post ??
    update.edited_channel_post ??
    update.business_message ??
    update.edited_business_message ??
    update.callback_query?.message ??
    null
  );
}

export function extractCommand(message: TelegramMessage | undefined): string | undefined {
  if (!message?.text?.startsWith('/')) {
    return undefined;
  }

  const entity = message.entities?.find((item) => item.offset === 0 && item.type === 'bot_command');
  const rawCommand = entity ? message.text.slice(0, entity.length) : message.text.split(/\s+/, 1)[0];

  if (!rawCommand) {
    return undefined;
  }

  return rawCommand.split('@', 1)[0];
}

export function createDefaultMatchedEvents(update: TelegramUpdate): TelegramMatchedEvent[] {
  const events: TelegramMatchedEvent[] = [];
  const message = getMessageLike(update) ?? undefined;
  const editedMessage = update.edited_message ?? update.edited_channel_post ?? update.edited_business_message;
  const callbackQuery = update.callback_query;

  const command = extractCommand(message);
  if (command) {
    events.push({ type: 'command', value: command, payload: message });
  }

  if (message?.text) {
    events.push({ type: 'message', value: message.text, payload: message });
  }

  if (callbackQuery?.data !== undefined) {
    events.push({ type: 'callback', value: callbackQuery.data, payload: callbackQuery });
  }

  if (editedMessage) {
    events.push({ type: 'edited_message', value: editedMessage.text ?? editedMessage.caption, payload: editedMessage });
  }

  if (message?.photo?.length) {
    events.push({ type: 'photo', payload: message });
  }

  if (message?.video) {
    events.push({ type: 'video', payload: message });
  }

  return events;
}

export function extractCallbackQuery(update: TelegramUpdate): TelegramCallbackQuery | undefined {
  return update.callback_query;
}
