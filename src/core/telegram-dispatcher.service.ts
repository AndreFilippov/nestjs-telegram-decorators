import {
  CallHandler,
  CanActivate,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
  OnModuleInit,
  Optional,
  Type,
} from '@nestjs/common';
import { GUARDS_METADATA, INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { ModuleRef, ModulesContainer, Reflector } from '@nestjs/core';
import { MetadataScanner } from '@nestjs/core/metadata-scanner';
import { from, lastValueFrom } from 'rxjs';

import {
  TELEGRAM_EVENT_MATCHERS,
  TELEGRAM_HANDLER_METADATA,
  TELEGRAM_PARAM_METADATA,
} from '../constants/telegram.constants';
import type { TelegramUpdate, TelegramUser } from '../interfaces/telegram-api.interfaces';
import type {
  TelegramDispatchContext,
  TelegramEventMatcher,
  TelegramHandlerMetadata,
  TelegramMatchedEvent,
  TelegramParamMetadata,
} from '../interfaces/telegram-handler.interfaces';
import { matchesPattern } from '../utils/pattern.utils';
import { createDefaultMatchedEvents, extractTelegramUser } from '../utils/telegram-update.utils';
import { TelegramExecutionContextHost } from './telegram-context';

interface RegisteredTelegramHandler {
  instance: Record<string, (...args: unknown[]) => unknown>;
  methodName: string;
  callback: (...args: unknown[]) => unknown;
  metadata: TelegramHandlerMetadata;
  classRef: Type<unknown>;
}

@Injectable()
export class TelegramDispatcher implements OnModuleInit {
  private readonly logger = new Logger(TelegramDispatcher.name);
  private readonly handlers: RegisteredTelegramHandler[] = [];
  private readonly matchers = new Map<string, TelegramEventMatcher>();

  constructor(
    private readonly modulesContainer: ModulesContainer,
    private readonly metadataScanner: MetadataScanner,
    @Optional() private readonly moduleRef: ModuleRef | undefined,
    private readonly reflector: Reflector,
    @Optional() @Inject(TELEGRAM_EVENT_MATCHERS) customMatchers: TelegramEventMatcher[] = [],
  ) {
    for (const matcher of customMatchers) {
      this.matchers.set(matcher.type, matcher);
    }
  }

  onModuleInit(): void {
    for (const moduleRef of this.modulesContainer.values()) {
      const wrappers = [
        ...moduleRef.providers.values(),
        ...moduleRef.controllers.values(),
      ];

      for (const wrapper of wrappers) {
        const { instance, metatype } = wrapper as {
          instance?: Record<string, (...args: unknown[]) => unknown>;
          metatype?: Type<unknown>;
        };

        if (!instance || !metatype) {
          continue;
        }

        this.metadataScanner.getAllMethodNames(Object.getPrototypeOf(instance)).forEach((methodName) => {
          const callback = instance[methodName];
          const metadata = Reflect.getMetadata(TELEGRAM_HANDLER_METADATA, callback) as
            | TelegramHandlerMetadata[]
            | undefined;

          if (!metadata?.length) {
            return;
          }

          for (const item of metadata) {
            this.handlers.push({
              instance,
              methodName,
              callback,
              metadata: item,
              classRef: metatype,
            });
          }
        });
      }
    }

    this.logger.log(`Registered ${this.handlers.length} Telegram handler(s)`);
  }

  async dispatch(update: TelegramUpdate): Promise<void> {
    const events = this.resolveEvents(update);

    for (const handler of this.handlers) {
      const event = events.find(
        (candidate) =>
          candidate.type === handler.metadata.type && matchesPattern(handler.metadata.pattern, candidate.value),
      );

      if (!event) {
        continue;
      }

      await this.invokeHandler(handler, update, event);
    }
  }

  private resolveEvents(update: TelegramUpdate): TelegramMatchedEvent[] {
    const events = createDefaultMatchedEvents(update);

    for (const [type, matcher] of this.matchers.entries()) {
      if (events.some((event) => event.type === type)) {
        continue;
      }

      const match = matcher.match(update);
      if (match) {
        events.push(match);
      }
    }

    return events;
  }

  private async invokeHandler(
    handler: RegisteredTelegramHandler,
    update: TelegramUpdate,
    event: TelegramMatchedEvent,
  ): Promise<void> {
    const args = this.resolveArguments(handler.callback, update);
    const dispatchContext = {} as TelegramDispatchContext;
    const context = new TelegramExecutionContextHost(args, handler.classRef, handler.callback, dispatchContext);

    dispatchContext.update = update;
    dispatchContext.event = event;
    dispatchContext.handler = handler.metadata;
    dispatchContext.executionContext = context;

    if (!(await this.runGuards(handler, context))) {
      return;
    }

    const call = () => Promise.resolve(handler.callback.apply(handler.instance, args));

    try {
      await this.runInterceptors(handler, context, call);
    } catch (error) {
      this.logger.error(
        `Telegram handler ${handler.classRef.name}.${handler.methodName} failed`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  private resolveArguments(callback: (...args: unknown[]) => unknown, update: TelegramUpdate): unknown[] {
    const paramMetadata =
      (Reflect.getMetadata(TELEGRAM_PARAM_METADATA, callback) as TelegramParamMetadata[] | undefined) ?? [];
    const expectedLength = Math.max(callback.length, ...paramMetadata.map((item) => item.index + 1), 0);
    const args = new Array<unknown>(expectedLength).fill(undefined);

    if (expectedLength > 0 && !paramMetadata.some((item) => item.index === 0)) {
      args[0] = update;
    }

    if (expectedLength > 1 && !paramMetadata.some((item) => item.index === 1)) {
      args[1] = extractTelegramUser(update);
    }

    for (const metadata of paramMetadata) {
      args[metadata.index] = this.resolveParameter(metadata, update);
    }

    return args;
  }

  private resolveParameter(metadata: TelegramParamMetadata, update: TelegramUpdate): TelegramUpdate | TelegramUser | null {
    if (metadata.type === 'update') {
      return update;
    }

    const user = extractTelegramUser(update);
    const nullable = metadata.options?.nullable !== false;

    if (!user && !nullable) {
      throw new Error('Telegram user not found in update');
    }

    return user;
  }

  private async runGuards(
    handler: RegisteredTelegramHandler,
    context: TelegramExecutionContextHost,
  ): Promise<boolean> {
    const guards = this.resolveEnhancers<CanActivate>(handler, GUARDS_METADATA);

    for (const guard of guards) {
      const allowed = await Promise.resolve(guard.canActivate(context));
      if (!allowed) {
        return false;
      }
    }

    return true;
  }

  private async runInterceptors(
    handler: RegisteredTelegramHandler,
    context: TelegramExecutionContextHost,
    next: () => Promise<unknown>,
  ): Promise<unknown> {
    const interceptors = this.resolveEnhancers<NestInterceptor>(handler, INTERCEPTORS_METADATA);

    let current: CallHandler<unknown> = {
      handle: () => from(next()),
    };

    for (const interceptor of [...interceptors].reverse()) {
      const downstream = current;
      current = {
        handle: () => from(Promise.resolve(interceptor.intercept(context, downstream))),
      };
    }

    return lastValueFrom(current.handle());
  }

  private resolveEnhancers<T extends object>(handler: RegisteredTelegramHandler, metadataKey: string): T[] {
    const scoped = this.reflector.getAllAndOverride<Array<Type<T> | T>>(metadataKey, [
      handler.callback,
      handler.classRef,
    ]);

    return (scoped ?? []).map((item) => this.instantiateEnhancer(item));
  }

  private instantiateEnhancer<T>(enhancer: Type<T> | T): T {
    if (typeof enhancer !== 'function') {
      return enhancer;
    }

    if (this.moduleRef) {
      try {
        return this.moduleRef.get(enhancer, { strict: false });
      } catch {
        this.logger.warn(`Falling back to local instantiation for enhancer ${enhancer.name}`);
      }
    }

    return new (enhancer as Type<T>)();
  }
}
