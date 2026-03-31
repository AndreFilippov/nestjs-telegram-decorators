import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  DEFAULT_API_RETRIES,
  DEFAULT_API_TIMEOUT_MS,
  TELEGRAM_MODULE_OPTIONS,
} from '../constants/telegram.constants';
import type {
  TelegramResponse,
  TelegramResponseParameters,
} from '../interfaces/telegram-api.interfaces';
import type { TelegramModuleOptions } from '../interfaces/telegram-module-options.interface';

export interface TelegramHttpCallOptions {
  timeoutMs?: number;
}

export class TelegramApiError extends Error {
  constructor(
    message: string,
    public readonly errorCode?: number,
    public readonly parameters?: TelegramResponseParameters,
  ) {
    super(message);
  }
}

@Injectable()
export class TelegramHttpAdapter {
  private readonly logger = new Logger(TelegramHttpAdapter.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly retries: number;

  constructor(@Inject(TELEGRAM_MODULE_OPTIONS) private readonly options: TelegramModuleOptions) {
    this.baseUrl = `${options.api?.baseUrl ?? 'https://api.telegram.org'}/bot${options.token}`;
    this.timeoutMs = options.api?.timeoutMs ?? DEFAULT_API_TIMEOUT_MS;
    this.retries = options.api?.retries ?? DEFAULT_API_RETRIES;
  }

  async call<TResponse>(method: string, payload?: object, callOptions: TelegramHttpCallOptions = {}): Promise<TResponse> {
    let attempt = 0;
    let lastError: unknown;

    while (attempt <= this.retries) {
      attempt += 1;

      try {
        return await this.execute<TResponse>(method, payload, callOptions);
      } catch (error) {
        lastError = error;

        if (error instanceof TelegramApiError && error.errorCode && error.errorCode < 500) {
          throw error;
        }

        if (attempt > this.retries) {
          throw error;
        }

        this.logger.warn(`Telegram API call failed for ${method}, retry ${attempt}/${this.retries}`);
        await delay(Math.min(250 * attempt, 1000));
      }
    }

    throw lastError;
  }

  private async execute<TResponse>(
    method: string,
    payload?: object,
    callOptions: TelegramHttpCallOptions = {},
  ): Promise<TResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), callOptions.timeoutMs ?? this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/${method}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify(payload ?? {}),
        signal: controller.signal,
      });

      const body = (await response.json()) as TelegramResponse<TResponse>;

      if (!response.ok || !body.ok) {
        throw new TelegramApiError(
          body.description ?? `Telegram API request failed with status ${response.status}`,
          body.error_code ?? response.status,
          body.parameters,
        );
      }

      return body.result;
    } catch (error) {
      if (error instanceof TelegramApiError) {
        throw error;
      }

      if (error instanceof Error && error.name === 'AbortError') {
        throw new TelegramApiError(`Telegram API request timeout for ${method}`);
      }

      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
