import User from '../models/User.js';
import Payment from '../models/Payment.js';
import Message from '../models/Message.js';
import Conversation from '../models/Conversation.js';
import { teacherStages } from './operator.js';

const FLAG_FILTER = { reviewedAt: null, $or: [{ 'reports.0': { $exists: true } }, { 'autoFlags.0': { $exists: true } }] };

/** Things only an admin can act on. Names only, so the operator can be given the counts safely. */
export async function needsYou() {
  const admins = await User.find({ role: 'admin' }).distinct('_id');
  const [stages, refundsProcessing, flags, support] = await Promise.all([
    teacherStages(),
    Payment.find({ status: 'refunded', 'refund.flwStatus': { $nin: ['completed', 'successful'] } }).select('amount currency refund.at').sort({ 'refund.at': -1 }).limit(50).lean(),
    Message.countDocuments(FLAG_FILTER),
    Conversation.find({ kind: 'support', lastSender: { $nin: admins, $ne: null } }).populate('participants', 'name role').sort({ lastMessageAt: 1 }).limit(50).lean(),
  ]);
  const ready = stages.filter((s) => s.stage === 'ready_for_review');
  const unpaidDocsPending = stages.filter((s) => s.stage === 'documents_missing');
  return {
    teachersReady: ready.map((s) => ({ _id: s.t._id, name: s.t.name, checksDone: s.checksDone, since: s.t.updatedAt })),
    teachersWaitingForDocuments: unpaidDocsPending.length,
    refundsProcessing: refundsProcessing.map((p) => ({ _id: p._id, amount: p.amount, currency: p.currency, at: p.refund?.at })),
    openFlags: flags,
    unansweredSupport: support.map((c) => {
      const who = c.participants.find((p) => p.role !== 'admin');
      return { _id: c._id, name: who?.name || 'Someone', role: who?.role, lastMessageAt: c.lastMessageAt };
    }),
  };
}
