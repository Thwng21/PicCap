import { Module } from '@nestjs/common';
import { EmailLinks } from './email-links.js';
import { Mailer } from './mailer.js';

/** Email: sending (Gmail) and the links that confirm an address. */
@Module({
  providers: [Mailer, EmailLinks],
  exports: [EmailLinks],
})
export class MailModule {}
