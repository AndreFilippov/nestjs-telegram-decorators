import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Logger,
  Post,
  Type,
  UnauthorizedException,
} from '@nestjs/common';

import { TELEGRAM_MODULE_OPTIONS } from '../constants/telegram.constants';
import type { TelegramUpdate } from '../interfaces/telegram-api.interfaces';
import type { TelegramModuleOptions } from '../interfaces/telegram-module-options.interface';
import { TelegramDispatcher } from '../core/telegram-dispatcher.service';

export function createTelegramWebhookController(path: string): Type<unknown> {
  @Controller()
  class TelegramWebhookController {
    private readonly logger = new Logger(TelegramWebhookController.name);

    constructor(
      @Inject(TELEGRAM_MODULE_OPTIONS) private readonly options: TelegramModuleOptions,
      private readonly dispatcher: TelegramDispatcher,
    ) {}

    @Post(path)
    @HttpCode(200)
    async handleUpdate(
      @Body() update: TelegramUpdate,
      @Headers('x-telegram-bot-api-secret-token') secretToken?: string,
    ): Promise<{ ok: true }> {
      const expectedSecret = this.options.webhook?.secretToken;

      if (expectedSecret && secretToken !== expectedSecret) {
        this.logger.warn('Rejected Telegram webhook request due to invalid secret token');
        throw new UnauthorizedException('Invalid Telegram secret token');
      }

      await this.dispatcher.dispatch(update);
      return { ok: true };
    }
  }

  return TelegramWebhookController;
}
