// Demo data for local development: `npm run seed`
import mongoose from 'mongoose';
import { config } from './config.js';
import User from './models/User.js';
import Tutorial from './models/Tutorial.js';

if (process.env.NODE_ENV === 'production') {
  console.error('The demo seed adds demo accounts with the password "password". It is refused when NODE_ENV=production.');
  process.exit(1);
}

await mongoose.connect(config.mongoUri);

async function upsertUser(data) {
  let u = await User.findOne({ email: data.email });
  if (!u) u = await User.create(data);
  return u;
}

const teacher = await upsertUser({
  name: 'Mrs. Grace Banda', email: 'teacher@demo.onlinetuitionzm', password: 'password',
  role: 'teacher', teacherStatus: 'active', subjects: ['Mathematics', 'Science'],
  bio: 'Primary and junior secondary teacher with 10 years in the classroom.',
});
await upsertUser({
  name: 'Chanda Mwale', email: 'student@demo.onlinetuitionzm', password: 'password',
  role: 'student', gradeLevel: 'Grade 7', guardianName: 'Mr. Mwale',
});

// In mock mode give the demo teacher a fake payout account so paid enrollments work.
// With real Flutterwave keys, sign in as the teacher and add a real payout account instead.
if (config.paymentsMock && !teacher.payout?.subaccountId) {
  teacher.payout = { country: 'ZM', bankCode: 'MOCK01', bankName: 'Demo Bank', accountLast4: '0001', accountName: teacher.name, subaccountId: 'RS_MOCK0001', flwSubaccountNumericId: 1, updatedAt: new Date() };
  await teacher.save();
}

// Demo fixed-term course: 12 weeks starting next Monday
const termStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
termStart.setUTCDate(termStart.getUTCDate() + ((8 - termStart.getUTCDay()) % 7 || 7));
const termEnd = new Date(termStart.getTime() + (12 * 7 - 3) * 86400000);

if (!(await Tutorial.exists({ teacher: teacher._id }))) {
  await Tutorial.insertMany([
    {
      teacher: teacher._id, title: 'Grade 7 Maths Exam Prep', subject: 'Mathematics', gradeLevel: 'Grade 7',
      description: 'Fractions, ratios, geometry and past-paper practice ahead of the Grade 7 exams.',
      price: 150, currency: config.currency, capacity: 25,
      schedule: [{ day: 2, startTime: '16:00', durationMins: 60 }, { day: 4, startTime: '16:00', durationMins: 60 }],
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      videos: [{ title: 'Adding fractions', url: 'https://www.youtube.com/watch?v=5juto2ze8Lg' }],
    },
    {
      teacher: teacher._id, title: 'Fun with Science', subject: 'Science', gradeLevel: 'Grade 5',
      description: 'A 12-week course of hands-on experiments you can do at home: plants, magnets and the water cycle. One payment covers the whole course.',
      price: 300, billing: 'term', currency: config.currency, capacity: 20,
      startDate: termStart, endDate: termEnd,
      schedule: [{ day: 6, startTime: '10:00', durationMins: 90 }],
      meetingLink: 'https://meet.google.com/xyz-abcd-efg',
    },
    {
      teacher: teacher._id, title: 'Reading Club (free taster)', subject: 'English', gradeLevel: 'Grade 3',
      description: 'A friendly weekly reading circle. Free to join.', price: 0, currency: config.currency,
      schedule: [{ day: 3, startTime: '15:00', durationMins: 45 }],
      meetingLink: 'https://meet.google.com/rea-ding-clb',
    },
  ]);
}
console.log('Seeded. Logins: teacher@demo.onlinetuitionzm / student@demo.onlinetuitionzm, password "password"');
await mongoose.disconnect();
