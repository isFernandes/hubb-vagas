import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { ProfileStrategyRegistry } from './strategies/profile-strategy.registry';
import { ackMessage, nackMessage } from '../infra/messaging/rmq-ack.util';

@Controller()
export class AccountsConsumer {
  private readonly logger = new Logger(AccountsConsumer.name);

  constructor(private readonly strategyRegistry: ProfileStrategyRegistry) {}

  @EventPattern('account_created')
  async handleAccountCreated(
    @Payload() data: any,
    @Ctx() context?: RmqContext,
  ) {
    const { role, account_id, profileData } = data;

    this.logger.log(
      `Processing profile creation for account ${account_id} with role ${role}`,
    );

    const strategy = this.strategyRegistry.getStrategy(role);

    if (!strategy) {
      this.logger.warn(`No profile creation strategy found for role: ${role}`);
      ackMessage(context);
      return;
    }

    try {
      await strategy.create(account_id, profileData);
      ackMessage(context);
    } catch (error) {
      this.logger.error(
        `Failed to create profile for account ${account_id} using ${strategy.constructor.name}`,
        (error as Error)?.stack,
      );
      nackMessage(context, false);
    }
  }
}
