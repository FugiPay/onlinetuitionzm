import Conversation from '../models/Conversation.js';
import Enrollment from '../models/Enrollment.js';
import User from '../models/User.js';
import { config } from '../config.js';
import { sendEmail, simpleEmail } from './email.js';

const id = (x) => String(x?._id ?? x);

/** Who should hear about a new message in this conversation (not the sender, not parents looking in). */
async function recipients(conv, sender) {
  let ids = [];
  if (conv.kind === 'class') {
    const enr = await Enrollment.find({ tutorial: conv.tutorial, status: 'active' }).select('student');
    const students = enr.map((e) => e.student);
    const parents = await User.find({ role: 'parent', children: { $in: students } }).select('_id');
    ids = [...students, ...parents.map((p) => p._id)];
  } else if (conv.kind === 'support') {
    // The person writes to the team: tell the admins. The team writes back: tell the person.
    ids = sender.role === 'admin' ? conv.participants : (await User.find({ role: 'admin', disabled: { $ne: true } }).select('_id')).map((a) => a._id);
  } else {
    ids = conv.participants;
  }
  ids = [...new Set(ids.map(id))].filter((x) => x !== id(sender));
  return User.find({ _id: { $in: ids }, disabled: { $ne: true }, deletedAt: null, emailOnMessage: { $ne: false } }).select('name email role');
}

/**
 * Emails people about a new message: at most one email per conversation until they have read it,
 * so a busy chat doesn't flood their inbox. Messages to or from students are never quoted in the email.
 */
export async function notifyNewMessage(convId, sender, body) {
  const conv = await Conversation.findById(convId).populate('tutorial', 'title');
  if (!conv) return;
  const people = await recipients(conv, sender);
  const quote = !conv.student && conv.kind !== 'class';
  const from = sender.role === 'admin' ? 'The onlinetuitionzm team' : sender.name;
  for (const p of people) {
    const lastEmail = conv.emailed.find((e) => id(e.user) === id(p))?.at;
    const lastRead = conv.reads.find((r) => id(r.user) === id(p))?.at;
    if (lastEmail && (!lastRead || lastRead < lastEmail)) continue; // already told, not read yet
    const what = conv.kind === 'class' ? `posted a class notice for ${conv.tutorial?.title || 'your class'}` : 'sent you a message';
    const mail = simpleEmail({
      name: p.role === 'admin' ? 'team' : p.name.split(' ')[0],
      intro: `${from} ${what} on onlinetuitionzm.${quote ? ` They wrote: "${body.length > 300 ? `${body.slice(0, 300)}…` : body}"` : ''}`,
      buttonText: 'Read and reply',
      url: `${config.clientUrl}/messages/${conv._id}`,
      outro: "You can switch these emails off in My space → Settings. We'll only email you again about this conversation once you've read it.",
    });
    try {
      await sendEmail({ to: p.email, subject: conv.kind === 'class' ? `New class notice: ${conv.tutorial?.title || 'your class'}` : `${from} sent you a message`, ...mail });
      await Conversation.updateOne({ _id: conv._id }, { $pull: { emailed: { user: p._id } } });
      await Conversation.updateOne({ _id: conv._id }, { $push: { emailed: { user: p._id, at: new Date() } } });
    } catch (err) {
      console.error('Message email failed:', p.email, err.message);
    }
  }
}
