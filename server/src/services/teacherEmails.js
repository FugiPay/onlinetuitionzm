import { config } from '../config.js';
import { sendEmail, simpleEmail } from './email.js';

const first = (u) => u.name.split(' ')[0];

/** "You're approved" email with the next steps. Records when it was sent. */
export async function sendTeacherApproved(teacher) {
  const mail = teacher.teacherStatus === 'awaiting_fee' ? simpleEmail({
    name: first(teacher),
    intro: `Great news: your application to teach on onlinetuitionzm is approved. There's one last step: pay the one-off onboarding fee of ${config.currency} ${config.teacherOnboardingFee}. As soon as it's paid, your teacher account is active.`,
    steps: [
      `Open your teacher space and press "Pay onboarding fee" (${config.currency} ${config.teacherOnboardingFee}, mobile money or card).`,
      'Add your payout account (mobile money or bank) under My space → Payouts & earnings, so student payments reach you.',
      'Create your first tuition: subject and grade, weekly class times, price, and your Zoom, Google Meet or Teams link.',
    ],
    buttonText: 'Pay the fee and get started',
    url: `${config.clientUrl}/dashboard`,
    outro: `Questions? Just reply to this email or write to ${config.contact.email}. Welcome to onlinetuitionzm!`,
  }) : simpleEmail({
    name: first(teacher),
    intro: "Great news: your onlinetuitionzm teacher account is approved, and you can start teaching. Here's how to get your first class going:",
    steps: [
      'Add your payout account (mobile money or bank) under My space → Payouts & earnings, so student payments reach you.',
      'Create your first tuition: choose the subject and grade, your weekly class times, your price, and your Zoom, Google Meet or Teams link.',
      'Share your tuition page with parents and students, and post class notices to your students from Messages.',
    ],
    buttonText: 'Open my teacher space',
    url: `${config.clientUrl}/dashboard`,
    outro: `Questions? Just reply to this email or write to ${config.contact.email}. Welcome to onlinetuitionzm!`,
  });
  await sendEmail({ to: teacher.email, subject: teacher.teacherStatus === 'awaiting_fee' ? "You're approved: one last step to teach on onlinetuitionzm" : "You're approved to teach on onlinetuitionzm", ...mail });
  teacher.teacherApprovalEmailAt = new Date();
  await teacher.save();
}

/** Lets a teacher know their application was not approved, or their account was suspended, with the reason. */
export async function sendTeacherDecision(teacher, status, note, refunded = null) {
  const rejected = status === 'rejected';
  const mail = simpleEmail({
    name: first(teacher),
    intro: rejected
      ? `Thank you for applying to teach on onlinetuitionzm. We're sorry, but we can't approve your application at the moment.${note ? ` The reason: ${note}${/[.!?]$/.test(note) ? '' : '.'}` : ''}${refunded ? ` We have refunded your onboarding fee of ${refunded.currency} ${refunded.amount}; it should reach you within a few days (mobile money) or up to two weeks (card).` : ''}`
      : `Your onlinetuitionzm teacher account has been suspended, and your tuitions are hidden from students for now.${note ? ` The reason: ${note}` : ''}`,
    buttonText: 'Open my teacher space',
    url: `${config.clientUrl}/dashboard`,
    outro: `If you have questions or think this is a mistake, reply to this email or write to ${config.contact.email}.`,
  });
  await sendEmail({ to: teacher.email, subject: rejected ? 'Your onlinetuitionzm teacher application' : 'Your onlinetuitionzm teacher account is suspended', ...mail });
}
