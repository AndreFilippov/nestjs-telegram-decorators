import type { ExecutionContext } from '@nestjs/common';

import type { TelegramUpdate } from './telegram-api.interfaces';

export type TelegramPattern = string | RegExp;

export type TelegramHandlerType =
  | 'command'
  | 'message'
  | 'callback'
  | 'edited_message'
  | 'photo'
  | 'video'
  | string;

export interface TelegramHandlerMetadata {
  type: TelegramHandlerType;
  pattern?: TelegramPattern;
}

export interface TelegramParamMetadata {
  index: number;
  type: 'user' | 'update';
  options?: Record<string, unknown>;
}

export interface TelegramMatchedEvent {
  type: TelegramHandlerType;
  value?: string;
  payload?: unknown;
}

export interface TelegramEventMatcher {
  readonly type: TelegramHandlerType;
  match(update: TelegramUpdate): TelegramMatchedEvent | null;
}

export interface TelegramDispatchContext {
  update: TelegramUpdate;
  event: TelegramMatchedEvent;
  handler: TelegramHandlerMetadata;
  executionContext: ExecutionContext;
}
