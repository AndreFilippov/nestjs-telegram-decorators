import {
  DynamicModule,
  ForwardReference,
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleInit,
  Optional,
  Provider,
  Type,
} from '@nestjs/common';
import { HttpAdapterHost, ModulesContainer, Reflector } from '@nestjs/core';
import { MetadataScanner } from '@nestjs/core/metadata-scanner';

import { TelegramHttpAdapter } from '../adapters/telegram-http.adapter';
import { TELEGRAM_EVENT_MATCHERS, TELEGRAM_MODULE_OPTIONS } from '../constants/telegram.constants';
import type { TelegramUpdate } from '../interfaces/telegram-api.interfaces';
import type { TelegramEventMatcher } from '../interfaces/telegram-handler.interfaces';
import type {
  TelegramModuleAsyncOptions,
  TelegramModuleOptions,
} from '../interfaces/telegram-module-options.interface';
import { TelegramDispatcher } from '../core/telegram-dispatcher.service';
import { TelegramPollingService } from '../core/telegram-polling.service';
import { TelegramService } from '../services/telegram.service';

@Global()
@Module({})
export class TelegramModule {
  static forRoot(
    options: TelegramModuleOptions,
    extra: { eventMatchers?: Array<Type<TelegramEventMatcher> | TelegramEventMatcher> } = {},
  ): DynamicModule {
    return this.createDynamicModule(options, extra.eventMatchers ?? [], []);
  }

  static forRootAsync(options: TelegramModuleAsyncOptions): DynamicModule {
    const asyncOptionsProvider: Provider = {
      provide: TELEGRAM_MODULE_OPTIONS,
      inject: options.inject ?? [],
      useFactory: options.useFactory,
    };

    return this.createDynamicModule(
      undefined,
      options.eventMatchers ?? [],
      [asyncOptionsProvider, ...(options.extraProviders ?? [])],
      options.imports ?? [],
    );
  }

  private static createDynamicModule(
    staticOptions: TelegramModuleOptions | undefined,
    eventMatchers: Array<Type<TelegramEventMatcher> | TelegramEventMatcher>,
    extraProviders: Provider[] = [],
    imports: Array<Type<unknown> | DynamicModule | ForwardReference | Promise<DynamicModule>> = [],
  ): DynamicModule {
    const matcherProviders = createMatcherProviders(eventMatchers);

    return {
      module: TelegramModule,
      imports,
      providers: [
        ...(staticOptions ? [{ provide: TELEGRAM_MODULE_OPTIONS, useValue: staticOptions }] : []),
        ...extraProviders,
        ...matcherProviders,
        MetadataScanner,
        Reflector,
        TelegramHttpAdapter,
        TelegramService,
        TelegramDispatcher,
        TelegramPollingService,
        WebhookBootstrapService,
      ],
      exports: [TelegramService, TelegramDispatcher, TELEGRAM_MODULE_OPTIONS],
    };
  }
}

@Injectable()
class WebhookBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(WebhookBootstrapService.name);
  private registered = false;

  constructor(
    @Inject(TELEGRAM_MODULE_OPTIONS) private readonly options: TelegramModuleOptions,
    @Optional() private readonly httpAdapterHost: HttpAdapterHost | undefined,
    private readonly telegramService: TelegramService,
    private readonly dispatcher: TelegramDispatcher,
    @Optional() @Inject(TELEGRAM_EVENT_MATCHERS) private readonly matchers: TelegramEventMatcher[] = [],
  ) {}

  async onModuleInit(): Promise<void> {
    if ((this.options.mode ?? 'polling') !== 'webhook') {
      return;
    }

    const path = normalizeWebhookPath(this.options.webhook?.path);
    this.registerRoute(path);

    await this.telegramService.setWebhook({
      url: joinWebhookUrl(this.options.webhook?.url ?? '', path),
      secret_token: this.options.webhook?.secretToken,
      allowed_updates: this.matchers.length ? this.matchers.map((item) => item.type) : undefined,
    });

    this.logger.log(`Telegram webhook registered at ${path}`);
  }

  private registerRoute(path: string): void {
    if (this.registered) {
      return;
    }

    const app = this.httpAdapterHost?.httpAdapter?.getInstance();
    if (!app) {
      throw new Error('Webhook mode requires a Nest HTTP application context with HttpAdapterHost available');
    }

    app.post(path, async (req: { body: TelegramUpdate; headers: Record<string, string | undefined> }, res: any) => {
      try {
        const expectedSecret = this.options.webhook?.secretToken;
        const secret = req.headers['x-telegram-bot-api-secret-token'];

        if (expectedSecret && secret !== expectedSecret) {
          res.status(401).json({ message: 'Invalid Telegram secret token' });
          return;
        }

        await this.dispatcher.dispatch(req.body);
        res.status(200).json({ ok: true });
      } catch (error) {
        this.logger.error('Telegram webhook dispatch failed', error instanceof Error ? error.stack : String(error));
        res.status(500).json({ ok: false });
      }
    });

    this.registered = true;
  }
}

function createMatcherProviders(
  matchers: Array<Type<TelegramEventMatcher> | TelegramEventMatcher>,
): Provider[] {
  const providers: Provider[] = [];
  const inject: Array<Type<TelegramEventMatcher> | symbol> = [];

  for (const matcher of matchers) {
    if (typeof matcher === 'function') {
      providers.push(matcher);
      inject.push(matcher);
      continue;
    }

    const token = Symbol(`TELEGRAM_EVENT_MATCHER:${matcher.type}`);
    providers.push({ provide: token, useValue: matcher });
    inject.push(token);
  }

  providers.push({
    provide: TELEGRAM_EVENT_MATCHERS,
    useFactory: (...items: TelegramEventMatcher[]) => items.filter(Boolean),
    inject,
  });

  return providers;
}

function normalizeWebhookPath(path: string | undefined): string {
  return path?.startsWith('/') ? path : `/${path ?? 'telegram/webhook'}`;
}

function joinWebhookUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}${path}`;
}
