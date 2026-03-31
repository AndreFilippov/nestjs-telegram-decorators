import { Inject, Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';

import {
  DEFAULT_POLLING_INTERVAL_MS,
  DEFAULT_POLLING_LIMIT,
  DEFAULT_POLLING_TIMEOUT_SEC,
  TELEGRAM_MODULE_OPTIONS,
} from '../constants/telegram.constants';
import type { TelegramModuleOptions } from '../interfaces/telegram-module-options.interface';
import { TelegramService } from '../services/telegram.service';
import { TelegramDispatcher } from './telegram-dispatcher.service';

@Injectable()
export class TelegramPollingService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(TelegramPollingService.name);
  private active = false;
  private offset = 0;
  private worker?: Promise<void>;

  constructor(
    @Inject(TELEGRAM_MODULE_OPTIONS) private readonly options: TelegramModuleOptions,
    private readonly telegramService: TelegramService,
    private readonly dispatcher: TelegramDispatcher,
  ) {}

  async onModuleInit(): Promise<void> {
    if ((this.options.mode ?? 'polling') !== 'polling') {
      return;
    }

    this.active = true;
    await this.telegramService.deleteWebhook({ drop_pending_updates: false });
    this.worker = this.pollLoop();
  }

  async onApplicationShutdown(): Promise<void> {
    this.active = false;
    await this.worker;
  }

  private async pollLoop(): Promise<void> {
    const polling = this.options.polling ?? {};

    while (this.active) {
      try {
        const updates = await this.telegramService.getUpdates({
          offset: this.offset,
          limit: polling.limit ?? DEFAULT_POLLING_LIMIT,
          timeout: polling.timeout ?? DEFAULT_POLLING_TIMEOUT_SEC,
        });

        for (const update of updates) {
          this.offset = update.update_id + 1;
          await this.dispatcher.dispatch(update);
        }
      } catch (error) {
        this.logger.error(
          'Polling iteration failed',
          error instanceof Error ? error.stack : String(error),
        );
        await delay(polling.interval ?? DEFAULT_POLLING_INTERVAL_MS);
      }
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
