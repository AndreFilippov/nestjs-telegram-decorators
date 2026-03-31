import type { ArgumentsHost, ExecutionContext, Type } from '@nestjs/common';

import { TELEGRAM_CONTEXT_TYPE } from '../constants/telegram.constants';
import type { TelegramDispatchContext } from '../interfaces/telegram-handler.interfaces';

export class TelegramExecutionContextHost implements ExecutionContext {
  constructor(
    private readonly args: unknown[],
    private readonly classRef: Type<unknown>,
    private readonly handler: (...args: unknown[]) => unknown,
    private readonly dispatchContext: TelegramDispatchContext,
  ) {}

  getClass<T = Type<unknown>>(): T {
    return this.classRef as T;
  }

  getHandler(): Function {
    return this.handler;
  }

  getArgs<T extends Array<unknown> = unknown[]>(): T {
    return this.args as T;
  }

  getArgByIndex<T = unknown>(index: number): T {
    return this.args[index] as T;
  }

  switchToRpc(): any {
    return {
      getContext: () => this.dispatchContext,
      getData: () => this.dispatchContext.update,
    };
  }

  switchToHttp(): any {
    return {
      getRequest: () => undefined,
      getResponse: () => undefined,
      getNext: () => undefined,
    };
  }

  switchToWs(): any {
    return {
      getClient: () => undefined,
      getData: () => this.dispatchContext.update,
      getPattern: () => this.dispatchContext.event.type,
    };
  }

  getType<TContext extends string = string>(): TContext {
    return TELEGRAM_CONTEXT_TYPE as TContext;
  }

  switchToTelegram(): TelegramDispatchContext {
    return this.dispatchContext;
  }
}

export interface TelegramArgumentsHost extends ArgumentsHost {
  switchToTelegram(): TelegramDispatchContext;
}
