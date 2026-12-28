import { config } from '../config.js';
import { sendEmail, simpleEmail } from './email.js';

const first = (u) => u.name.split(' ')[0];

/** "You're approved" email with the next steps. Records when it was sent. */
export async function sendTeacherApproved(teacher) {
  const fee = `${config.currency} ${config.teacherOnboardingFee}`;
  const settled = teacher.teacherFeePaidAt || teacher.teacherFeeWaivedAt;
  const mail = simpleEmail({
    name: first(teacher),
    intro: "Great news: we've checked your details and you're approved to teach on onlinetuitionzm. Any class you've marked as ready is now visible to families. Here's how to get going:",
    steps: [
      'Add your payout account (mobile money or bank) under My space → Payouts & earnings, so student payments reach you.',
      'Create or finish your tuition: subject and grade, weekly class times, price, and your Zoom, Google Meet or Teams link. Then press Publish.',
      'Share your tuition page with parents and students, and post class notices to your students from Messages.',
      ...(settled ? [] : [`Once your first student pays, the one-off onboarding fee of ${fee} is due. Nothing to pay before then.`]),
    ],
    buttonText: 'Open my teacher space',
    url: `${config.clientUrl}/dashboard`,
    outro: `Questions? Just reply to this email or write to ${config.contact.email}. Welcome to onlinetuitionzm!`,
  });
  await sendEmail({ to: teacher.email, subject: "You're approved to teach on onlinetuitionzm", ...mail });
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
