import type { DynamicModule, ForwardReference, Provider, Type } from '@nestjs/common';

import type { TelegramEventMatcher } from './telegram-handler.interfaces';

export interface TelegramPollingOptions {
  interval?: number;
  limit?: number;
  timeout?: number;
}

export interface TelegramWebhookOptions {
  url: string;
  path?: string;
  secretToken?: string;
}

export interface TelegramApiOptions {
  baseUrl?: string;
  timeoutMs?: number;
  retries?: number;
}

export interface TelegramModuleOptions {
  token: string;
  mode?: 'polling' | 'webhook';
  polling?: TelegramPollingOptions;
  webhook?: TelegramWebhookOptions;
  api?: TelegramApiOptions;
}

export interface TelegramModuleAsyncOptions {
  imports?: Array<Type<unknown> | DynamicModule | ForwardReference | Promise<DynamicModule>>;
  inject?: any[];
  useFactory: (...args: any[]) => Promise<TelegramModuleOptions> | TelegramModuleOptions;
  extraProviders?: Provider[];
  eventMatchers?: Array<Type<TelegramEventMatcher> | TelegramEventMatcher>;
}
