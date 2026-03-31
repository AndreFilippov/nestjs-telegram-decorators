import 'reflect-metadata';

import { ModulesContainer } from '@nestjs/core';
import { UseGuards, UseInterceptors } from '@nestjs/common';

import { Command, Message } from '../src/decorators/handlers.decorators';
import { TelegramUpdate } from '../src/decorators/telegram-update.decorator';
import { TelegramUser } from '../src/decorators/telegram-user.decorator';
import { TelegramDispatcher } from '../src/core/telegram-dispatcher.service';
import type { TelegramUpdate as TelegramUpdateType } from '../src/interfaces/telegram-api.interfaces';
import { extractTelegramUser } from '../src/utils/telegram-update.utils';

class AllowGuard {
  canActivate(): boolean {
    return true;
  }
}

class TestInterceptor {
  intercept(_context: unknown, next: { handle(): any }) {
    return next.handle();
  }
}

class TestHandler {
  public commands: string[] = [];
  public users: Array<number | null> = [];

  @UseGuards(AllowGuard)
  @UseInterceptors(TestInterceptor)
  @Command('/start')
  @Message(/hello/i)
  onMessage(@TelegramUpdate() update: TelegramUpdateType, @TelegramUser() user: { id: number } | null): void {
    this.commands.push(update.message?.text ?? '');
    this.users.push(user?.id ?? null);
  }
}

function createModulesContainer(instance: TestHandler): ModulesContainer {
  const container = new ModulesContainer();
  container.set('test-module', {
    providers: new Map([['handler', { instance, metatype: TestHandler }]]),
    controllers: new Map(),
  } as any);
  return container;
}

describe('TelegramDispatcher', () => {
  it('extracts user from callback query updates', () => {
    const user = extractTelegramUser({
      update_id: 1,
      callback_query: {
        id: 'cbq',
        chat_instance: 'chat',
        from: { id: 10, is_bot: false, first_name: 'Test' },
        data: 'payload',
      },
    });

    expect(user?.id).toBe(10);
  });

  it('dispatches matching handlers and resolves decorated params', async () => {
    const instance = new TestHandler();
    const dispatcher = new TelegramDispatcher(
      createModulesContainer(instance),
      {
        getAllMethodNames: () => ['onMessage'],
      } as any,
      {
        get: (item: unknown) => new (item as new () => unknown)(),
      } as any,
      {
        getAllAndOverride: (key: string) => {
          if (key === '__guards__') {
            return [AllowGuard];
          }

          if (key === '__interceptors__') {
            return [TestInterceptor];
          }

          return [];
        },
      } as any,
      [],
    );

    dispatcher.onModuleInit();

    await dispatcher.dispatch({
      update_id: 1,
      message: {
        message_id: 1,
        date: 1,
        chat: { id: 1, type: 'private' },
        from: { id: 77, is_bot: false, first_name: 'Nest' },
        text: '/start hello',
        entities: [{ type: 'bot_command', offset: 0, length: 6 }],
      },
    });

    expect(instance.commands).toEqual(['/start hello', '/start hello']);
    expect(instance.users).toEqual([77, 77]);
  });

  it('works without ModuleRef', async () => {
    const instance = new TestHandler();
    const dispatcher = new TelegramDispatcher(
      createModulesContainer(instance),
      {
        getAllMethodNames: () => ['onMessage'],
      } as any,
      undefined,
      {
        getAllAndOverride: (key: string) => {
          if (key === '__guards__') {
            return [AllowGuard];
          }

          if (key === '__interceptors__') {
            return [TestInterceptor];
          }

          return [];
        },
      } as any,
      [],
    );

    dispatcher.onModuleInit();

    await dispatcher.dispatch({
      update_id: 2,
      message: {
        message_id: 2,
        date: 1,
        chat: { id: 1, type: 'private' },
        from: { id: 88, is_bot: false, first_name: 'Nest' },
        text: '/start fallback',
        entities: [{ type: 'bot_command', offset: 0, length: 6 }],
      },
    });

    expect(instance.commands).toEqual(['/start fallback']);
    expect(instance.users).toEqual([88]);
  });
});
