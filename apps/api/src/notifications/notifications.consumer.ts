import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { MailerService } from '@nestjs-modules/mailer';
import { PrismaService } from '../infra/prisma/prisma.service';
import { ackMessage, nackMessage } from '../infra/messaging/rmq-ack.util';

@Controller()
export class NotificationsConsumer {
  private readonly logger = new Logger(NotificationsConsumer.name);

  constructor(
    private readonly mailerService: MailerService,
    private readonly prisma: PrismaService,
  ) {}

  @EventPattern('application_created')
  async handleApplicationCreated(
    @Payload() data: any,
    @Ctx() context?: RmqContext,
  ) {
    try {
      let candidateEmail = data.candidateEmail;
      let companyEmail = data.companyEmail;
      let jobTitle = data.jobTitle || `ID: ${data.jobId}`;

      if ((!candidateEmail || !companyEmail) && data.jobId && data.userId) {
        const [user, job] = await Promise.all([
          !candidateEmail
            ? this.prisma.user?.findUnique({
                where: { id: data.userId },
                include: { account: { select: { email: true } } },
              })
            : null,
          !companyEmail
            ? this.prisma.job?.findUnique({
                where: { id: data.jobId },
                include: {
                  company: {
                    include: { account: { select: { email: true } } },
                  },
                },
              })
            : null,
        ]);

        candidateEmail = candidateEmail || user?.account?.email;
        companyEmail = companyEmail || job?.company?.account?.email;
        if (job?.title) jobTitle = job.title;
      }

      if (candidateEmail) {
        await this.mailerService.sendMail({
          to: candidateEmail,
          subject: 'Candidatura Recebida - Hubb Vagas',
          text: `Olá! Sua candidatura para a vaga "${jobTitle}" foi recebida com sucesso.`,
        });
        this.logger.log(
          `Confirmation email sent to candidate ${candidateEmail} for application ${data.applicationId}`,
        );
      }

      if (companyEmail) {
        await this.mailerService.sendMail({
          to: companyEmail,
          subject: `Nova Candidatura: ${jobTitle} - Hubb Vagas`,
          text: `Você recebeu uma nova candidatura para a vaga "${jobTitle}". Acesse o painel da empresa para avaliar.`,
        });
        this.logger.log(
          `New application email sent to company ${companyEmail} for job ${data.jobId}`,
        );
      }
      ackMessage(context);
    } catch (e) {
      this.logger.error(
        `Failed to send email for application ${data.applicationId}`,
        (e as Error)?.stack,
      );
      nackMessage(context, false);
    }
  }

  @EventPattern('job_closed')
  async handleJobClosed(@Payload() data: any, @Ctx() context?: RmqContext) {
    try {
      let companyEmail = data.companyEmail;
      let jobTitle = data.jobTitle || `ID: ${data.jobId}`;

      if (!companyEmail && data.jobId) {
        const job = await this.prisma.job?.findUnique({
          where: { id: data.jobId },
          include: {
            company: { include: { account: { select: { email: true } } } },
          },
        });
        companyEmail = job?.company?.account?.email;
        if (job?.title) jobTitle = job.title;
      }

      const isExpired = data.reason === 'EXPIRED';
      if (companyEmail) {
        await this.mailerService.sendMail({
          to: companyEmail,
          subject: isExpired
            ? `Vaga Expirada: ${jobTitle} - Hubb Vagas`
            : `Vaga Fechada: ${jobTitle} - Hubb Vagas`,
          text: isExpired
            ? `Sua vaga "${jobTitle}" atingiu a data de expiração e foi fechada automaticamente.`
            : `A vaga "${jobTitle}" foi fechada por contratação (Candidatura: ${data.hiredAppId}).`,
        });
        this.logger.log(
          `Closure email sent to company ${companyEmail} for job ${data.jobId}`,
        );
      }

      if (!isExpired && data.hiredCandidateEmail) {
        await this.mailerService.sendMail({
          to: data.hiredCandidateEmail,
          subject: `Parabéns! Você foi selecionado: ${jobTitle}`,
          text: `Sua candidatura para a vaga "${jobTitle}" foi aprovada! Acesse o Hubb Vagas para conferir os detalhes.`,
        });
      }
      ackMessage(context);
    } catch (e) {
      this.logger.error(
        `Failed to send closure email for job ${data.jobId}`,
        (e as Error)?.stack,
      );
      nackMessage(context, false);
    }
  }

  @EventPattern('application_rejected')
  async handleApplicationRejected(
    @Payload()
    data: {
      email?: string;
      jobTitle: string;
      companyName: string;
      reason?: 'FILLED' | 'CONFLICT';
    },
    @Ctx() context?: RmqContext,
  ) {
    if (!data.email) {
      ackMessage(context);
      return;
    }

    const text =
      data.reason === 'CONFLICT'
        ? `Olá! Sua candidatura para a vaga "${data.jobTitle}" da empresa ${data.companyName} foi cancelada automaticamente porque você foi aprovado em outra vaga no mesmo horário.`
        : `Olá! Infelizmente a vaga "${data.jobTitle}" da empresa ${data.companyName} foi preenchida por outro candidato. Não desanime, novas vagas surgem todos os dias!`;

    try {
      await this.mailerService.sendMail({
        to: data.email,
        subject: `Atualização sobre sua candidatura: ${data.jobTitle}`,
        text,
      });
      this.logger.log(`Rejection email sent to ${data.email}`);
      ackMessage(context);
    } catch (e) {
      this.logger.error(
        `Failed to send rejection email to ${data.email}`,
        (e as Error)?.stack,
      );
      nackMessage(context, false);
    }
  }

  @EventPattern('standby_candidate_promoted_to_screening')
  async handleStandbyPromoted(
    @Payload()
    data: {
      companyEmail?: string;
      candidateEmail?: string;
      jobId: string;
      jobTitle: string;
      applicationId: string;
    },
    @Ctx() context?: RmqContext,
  ) {
    try {
      if (data.companyEmail) {
        await this.mailerService.sendMail({
          to: data.companyEmail,
          subject: `Candidato da fila de espera promovido: ${data.jobTitle}`,
          text: `Um candidato em Standby foi promovido para análise (SCREENING) na vaga "${data.jobTitle}".`,
        });
      }
      if (data.candidateEmail) {
        await this.mailerService.sendMail({
          to: data.candidateEmail,
          subject: `Boa notícia sobre a vaga: ${data.jobTitle}`,
          text: `Uma posição abriu na vaga "${data.jobTitle}" e sua candidatura saiu da fila de espera para análise!`,
        });
      }
      ackMessage(context);
    } catch (e) {
      this.logger.error(
        `Failed to send standby promotion email for job ${data.jobId}`,
        (e as Error)?.stack,
      );
      nackMessage(context, false);
    }
  }

  @EventPattern('application_cancelled')
  async handleApplicationCancelled(
    @Payload()
    data: {
      companyEmail?: string;
      jobId: string;
      jobTitle?: string;
      applicationId: string;
    },
    @Ctx() context?: RmqContext,
  ) {
    if (!data.companyEmail) {
      ackMessage(context);
      return;
    }
    const jobTitle = data.jobTitle || `ID: ${data.jobId}`;
    try {
      await this.mailerService.sendMail({
        to: data.companyEmail,
        subject: `Candidatura cancelada: ${jobTitle}`,
        text: `A candidatura (${data.applicationId}) para a vaga "${jobTitle}" foi cancelada pelo candidato.`,
      });
      ackMessage(context);
    } catch (e) {
      this.logger.error(
        `Failed to send cancellation email for application ${data.applicationId}`,
        (e as Error)?.stack,
      );
      nackMessage(context, false);
    }
  }
}
