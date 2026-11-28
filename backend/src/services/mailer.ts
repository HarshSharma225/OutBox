import nodemailer from 'nodemailer';
import { config } from '../config';

let transporter: nodemailer.Transporter | null = null;
let etherealUser: string = '';

export async function initMailer(): Promise<void> {
  // If user provided custom SMTP in config, use it
  if (config.smtp.host && config.smtp.user && config.smtp.pass) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
    etherealUser = config.smtp.user;
    console.log('[Mailer] Using configured SMTP user:', etherealUser);
    return;
  }

  // Otherwise, automatically generate a test account from Ethereal
  try {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    etherealUser = testAccount.user;
    console.log('[Mailer] Created Ethereal test account:', testAccount.user);
    console.log('[Mailer] Ethereal web login available at: https://ethereal.email/login');
  } catch (err: any) {
    console.error('[Mailer] Failed to create Ethereal test account:', err.message);
  }
}

export function getDefaultSenderEmail(): string {
  return etherealUser || 'sender@reachinbox.test';
}

export interface SendEmailResult {
  messageId: string;
  previewUrl: string | null;
}

export async function sendEmail(params: {
  from: string;
  to: string;
  subject: string;
  body: string;
}): Promise<SendEmailResult> {
  if (!transporter) {
    await initMailer();
  }

  if (!transporter) {
    throw new Error('SMTP transporter is not initialized');
  }

  const info = await transporter.sendMail({
    from: params.from || getDefaultSenderEmail(),
    to: params.to,
    subject: params.subject,
    text: params.body,
    html: `<div style="font-family: Arial, sans-serif; line-height: 1.6;">${params.body.replace(/\n/g, '<br/>')}</div>`,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  const cleanUrl = typeof previewUrl === 'string' ? previewUrl : null;

  console.log('[Mailer] Sent email to ' + params.to + ' | Preview: ' + cleanUrl);

  return {
    messageId: info.messageId,
    previewUrl: cleanUrl,
  };
}
