import { Module } from '@nestjs/common';
import { EmailCodes } from './email-codes.js';
import { Mailer } from './mailer.js';

/** Email: sending (Brevo) and the codes that confirm an address. */
@Module({
  providers: [Mailer, EmailCodes],
  exports: [EmailCodes],
})
export class MailModule {}
