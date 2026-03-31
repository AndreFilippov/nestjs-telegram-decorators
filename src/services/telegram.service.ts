import { Injectable } from '@nestjs/common';

import type { TelegramHttpCallOptions } from '../adapters/telegram-http.adapter';
import { TelegramHttpAdapter } from '../adapters/telegram-http.adapter';
import type {
  TelegramAnswerCallbackQueryPayload,
  TelegramEditMessageTextPayload,
  TelegramMessage,
  TelegramSendMessagePayload,
  TelegramSendPhotoPayload,
  TelegramSendVideoPayload,
  TelegramUpdate,
} from '../interfaces/telegram-api.interfaces';

@Injectable()
export class TelegramService {
  constructor(private readonly adapter: TelegramHttpAdapter) {}

  call<TResponse>(method: string, payload?: object, callOptions?: TelegramHttpCallOptions): Promise<TResponse> {
    return this.adapter.call<TResponse>(method, payload, callOptions);
  }

  sendMessage(payload: TelegramSendMessagePayload): Promise<TelegramMessage> {
    return this.call<TelegramMessage>('sendMessage', payload);
  }

  editMessageText(payload: TelegramEditMessageTextPayload): Promise<TelegramMessage | true> {
    return this.call<TelegramMessage | true>('editMessageText', payload);
  }

  answerCallbackQuery(payload: TelegramAnswerCallbackQueryPayload): Promise<true> {
    return this.call<true>('answerCallbackQuery', payload);
  }

  sendPhoto(payload: TelegramSendPhotoPayload): Promise<TelegramMessage> {
    return this.call<TelegramMessage>('sendPhoto', payload);
  }

  sendVideo(payload: TelegramSendVideoPayload): Promise<TelegramMessage> {
    return this.call<TelegramMessage>('sendVideo', payload);
  }

  getUpdates(payload: {
    offset?: number;
    limit?: number;
    timeout?: number;
    allowed_updates?: string[];
  }): Promise<TelegramUpdate[]> {
    const pollingTimeoutSec = payload.timeout ?? 0;
    const transportTimeoutMs = Math.max(pollingTimeoutSec * 1000 + 5000, 30000);

    return this.call<TelegramUpdate[]>('getUpdates', payload, {
      timeoutMs: transportTimeoutMs,
    });
  }

  setWebhook(payload: {
    url: string;
    secret_token?: string;
    allowed_updates?: string[];
  }): Promise<true> {
    return this.call<true>('setWebhook', payload);
  }

  deleteWebhook(payload: { drop_pending_updates?: boolean } = {}): Promise<true> {
    return this.call<true>('deleteWebhook', payload);
  }
}
