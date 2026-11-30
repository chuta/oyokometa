import { Resend } from "resend";
import type { BankDetails } from "./bank.js";
import { publicAppOrigin } from "./origin.js";
import { renderHtml, renderText, type MailBody } from "./email-template.js";

export class EmailDeliveryError extends Error {
  constructor(message = "Could not send email") {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

export type { MailBody };

function fromAddress() {
  return process.env.EMAIL_FROM ?? "Oyokometa <noreply@localhost>";
}

export async function sendTransactional(mail: MailBody): Promise<{ sent: boolean; id?: string }> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      throw new EmailDeliveryError("Email is not configured");
    }
    console.log(JSON.stringify({ msg: "email_dev", subject: mail.subject, to: mail.to, url: mail.ctaUrl ?? null }));
    return { sent: false };
  }
  const resend = new Resend(key);
  const result = await resend.emails.send({
    from: fromAddress(),
    to: mail.to,
    subject: mail.subject,
    html: renderHtml(mail),
    text: renderText(mail),
  });
  const error = result?.error;
  const data = result?.data;
  if (error) {
    console.error(JSON.stringify({ msg: "resend_failed", message: error.message }));
    throw new EmailDeliveryError("Could not send email");
  }
  return { sent: true, id: data?.id };
}

export async function sendVerifyEmail(email: string, url: string) {
  const out = await sendTransactional({
    to: email,
    subject: "Confirm your Oyokometa email",
    kicker: "Account",
    heading: "Confirm this email",
    preheader: "Confirm your email to buy credits and register files.",
    paragraphs: [
      "Confirm this address to finish creating your account. You can sign in now; credits, reports and registration wait until the address is confirmed.",
    ],
    ctaLabel: "Confirm email",
    ctaUrl: url,
  });
  return { sent: out.sent, url };
}

export async function sendPasswordReset(email: string, url: string) {
  const out = await sendTransactional({
    to: email,
    subject: "Reset your Oyokometa password",
    kicker: "Account",
    heading: "Choose a new password",
    preheader: "This reset link expires in 30 minutes.",
    paragraphs: [
      "Use the button below to choose a new password. The link expires in 30 minutes and can be used once.",
      "If you did not ask to reset a password, you can ignore this message.",
    ],
    ctaLabel: "Reset password",
    ctaUrl: url,
  });
  return { sent: out.sent, url };
}

export async function sendAccountDeletionLink(email: string, url: string) {
  const out = await sendTransactional({
    to: email,
    subject: "Confirm deleting your Oyokometa account",
    kicker: "Account",
    heading: "Confirm account deletion",
    preheader: "This confirmation link expires in 30 minutes.",
    paragraphs: [
      "Someone signed in to your account asked to delete it. Use the button below to continue. The link expires in 30 minutes and can be used once.",
      "Deleting removes your images, analyses and reports, withdraws your provenance records, and forfeits unused credits. It cannot be undone.",
      "If you did not ask for this, sign in and choose “Sign out everywhere”, then change your password.",
    ],
    ctaLabel: "Continue to delete",
    ctaUrl: url,
  });
  return { sent: out.sent, url };
}

export async function sendMagicLink(email: string, url: string) {
  const out = await sendTransactional({
    to: email,
    subject: "Sign in to Oyokometa",
    kicker: "Account",
    heading: "Sign in to continue",
    preheader: "Your sign-in link expires in 15 minutes. No password is used.",
    paragraphs: [
      "Use the button below to sign in. The link expires in 15 minutes. No password is used.",
      "If you did not request this, you can ignore the message.",
    ],
    ctaLabel: "Sign in",
    ctaUrl: url,
  });
  return { sent: out.sent, url };
}

export async function sendDisputeLink(email: string, url: string) {
  const out = await sendTransactional({
    to: email,
    subject: "Confirm your Oyokometa dispute",
    kicker: "Public record",
    heading: "Confirm this complaint",
    preheader: "Confirm a complaint about a public registration. This does not prove authorship.",
    paragraphs: [
      "Confirm this complaint about a public registration. It does not prove authorship or ownership.",
      "The link can be used once.",
    ],
    ctaLabel: "Confirm complaint",
    ctaUrl: url,
  });
  return { sent: out.sent, url };
}

export async function sendReportLink(email: string, url: string) {
  await sendTransactional({
    to: email,
    subject: "Your Oyokometa report is ready",
    kicker: "Deep analysis",
    heading: "Your report is ready",
    preheader: "Open the signed-in report. The PDF is not attached.",
    paragraphs: [
      "The report is available while you are signed in. The PDF is not attached, because reports can contain personal data.",
      "Open Account → Reports to download the issued PDF and JSON.",
    ],
    ctaLabel: "Open reports",
    ctaUrl: url,
  });
}

export async function sendTransferInstructions(input: {
  email: string;
  amountLabel: string;
  credits: number;
  reference: string;
  bank: BankDetails;
  payUrl: string;
}) {
  await sendTransactional({
    to: input.email,
    subject: `Direct bank transfer for Oyokometa credits (${input.reference})`,
    kicker: "Credits",
    heading: "Direct bank transfer",
    preheader: `Send ${input.amountLabel} with narration ${input.reference}. There is no fee.`,
    paragraphs: [
      `Send ${input.amountLabel} for ${input.credits} credits. There is no fee on this direct transfer. Put the reference in the narration or payment description so the deposit can be matched.`,
      "Credits are added after we confirm the deposit. Keep this email until that happens.",
    ],
    details: [
      { label: "Reference", value: input.reference },
      { label: "Amount", value: input.amountLabel },
      { label: "Credits", value: String(input.credits) },
      { label: "Bank", value: input.bank.bank_name },
      { label: "Account name", value: input.bank.account_name },
      { label: "Account number", value: input.bank.account_number },
    ],
    ctaLabel: "Open payment",
    ctaUrl: input.payUrl,
  });
}

export async function sendCreditsReceipt(input: {
  email: string;
  credits: number;
  reference: string;
  balance: number;
}) {
  const origin = publicAppOrigin();
  await sendTransactional({
    to: input.email,
    subject: "Credits added to your Oyokometa account",
    kicker: "Credits",
    heading: "Credits are on your account",
    preheader: `${input.credits} credits added. Balance ${input.balance}.`,
    paragraphs: ["These credits can be spent on Deep Analysis, reports, and registration."],
    details: [
      { label: "Reference", value: input.reference },
      { label: "Added", value: `${input.credits} credits` },
      { label: "Balance", value: `${input.balance} credits` },
    ],
    ctaLabel: "View account",
    ctaUrl: `${origin}/account`,
  });
}

export async function sendPaymentNotMatched(input: { email: string; reference: string; reason: string }) {
  const origin = publicAppOrigin();
  await sendTransactional({
    to: input.email,
    subject: `We could not match your transfer (${input.reference})`,
    kicker: "Credits",
    heading: "Transfer not matched",
    preheader: `No deposit was matched to ${input.reference}.`,
    paragraphs: [
      "We could not find a deposit matching this reference, so no credits were added.",
      `Reason: ${input.reason}`,
      `If you did send the money, reply to this email with your bank receipt and the reference ${input.reference}.`,
    ],
    details: [{ label: "Reference", value: input.reference }],
    ctaLabel: "View credits",
    ctaUrl: `${origin}/credits`,
  });
}

export async function sendSolutionReceipt(input: { email: string; reference: string }) {
  const origin = publicAppOrigin();
  const out = await sendTransactional({
    to: input.email,
    subject: `We received your Oyokometa request (${input.reference})`,
    kicker: "Solutions",
    heading: "We've received your request",
    preheader: `Reference ${input.reference}. This is not a commitment to deliver a service.`,
    paragraphs: [
      "Your requirements are with Oyokometa for review. A next step may be a clarification, a discovery call, a technical assessment, a proposed pilot, or a scoped engagement.",
      "This message confirms receipt only. No price or timeline is confirmed until it is agreed.",
    ],
    details: [{ label: "Reference", value: input.reference }],
    ctaLabel: "Explore the platform",
    ctaUrl: `${origin}/analyze`,
  });
  return out.sent;
}

export async function sendFeedbackReceipt(input: { email: string; reference: string }) {
  const origin = publicAppOrigin();
  const out = await sendTransactional({
    to: input.email,
    subject: `We received your message (${input.reference})`,
    kicker: "Contact",
    heading: "We've received your message",
    preheader: `Reference ${input.reference}.`,
    paragraphs: ["Thank you for writing to Oyokometa. We read every note and reply when a reply is needed."],
    details: [{ label: "Reference", value: input.reference }],
    ctaLabel: "Back to Oyokometa",
    ctaUrl: origin,
  });
  return out.sent;
}

export async function sendBulkCreditReceipt(input: { email: string; reference: string }) {
  const origin = publicAppOrigin();
  const out = await sendTransactional({
    to: input.email,
    subject: `We received your bulk credit request (${input.reference})`,
    kicker: "Credits",
    heading: "We've received your request",
    preheader: `Reference ${input.reference}. Credits are added after review.`,
    paragraphs: [
      "Your bulk credit request is with Oyokometa for review. This message confirms receipt only. Credits are not added until the request is reviewed.",
    ],
    details: [{ label: "Reference", value: input.reference }],
    ctaLabel: "View pricing",
    ctaUrl: `${origin}/pricing`,
  });
  return out.sent;
}

export async function sendAdminNotice(subject: string, paragraphs: string[]) {
  const to = process.env.ADMIN_EMAIL?.trim();
  if (!to) return;
  try {
    await sendTransactional({
      to,
      subject,
      kicker: "Operations",
      heading: subject,
      paragraphs,
    });
  } catch (err) {
    console.error(JSON.stringify({ msg: "admin_email_failed", message: (err as Error).message }));
  }
}
