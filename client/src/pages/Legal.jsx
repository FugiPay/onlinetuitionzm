import { Link } from 'react-router-dom';

// Plain-language Terms of Use and Privacy Policy. Keep TERMS_DATE in step with config.termsVersion on the server.
const TERMS_DATE = '28 December 2026';
const COMPANY = 'FugiPay Technology Limited';
const EMAIL = 'hello@fugipay.com';
const PHONE = '+260 572 253 599';

function LegalPage({ title, children }) {
  return (
    <div className="page container legal">
      <p className="eyebrow">onlinetuitionzm</p>
      <h1>{title}</h1>
      <p className="muted">Last updated {TERMS_DATE}</p>
      {children}
      <h2>Contact us</h2>
      <p>{COMPANY}, Lusaka, Zambia · <a href={`mailto:${EMAIL}`}>{EMAIL}</a> · <a href={`tel:${PHONE.replace(/\s/g, '')}`}>{PHONE}</a></p>
    </div>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>onlinetuitionzm is run by <b>{COMPANY}</b> (“we”, “us”). This policy explains what information we collect when you use onlinetuitionzm, why we collect it, who we share it with, and the choices you have. Many of our users are children, so we have tried to keep it simple. Parents and guardians: please read it with your child.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> name, email address, phone number and password (stored scrambled, never in plain text).</li>
        <li><b>Students:</b> school grade, and a parent or guardian's name and phone number.</li>
        <li><b>Teachers:</b> subjects, a short bio, and payout details (bank or mobile money account) so you can be paid. We show only the last 4 digits of your account number on the site.</li>
        <li><b>Teacher checks:</b> a copy of your NRC and of a qualification or proof of teaching experience, and notes from a short call with you. These are stored encrypted, only the onlinetuitionzm team can see them, each time one is opened it is recorded, and they are deleted automatically 90 days after our check (or after upload, if you were already approved).</li>
        <li><b>Learning activity:</b> the tuitions you join, class attendance, test answers and marks, and reviews you write.</li>
        <li><b>Messages</b> you send and receive on onlinetuitionzm. A student's linked parent or guardian can read the student's conversations, and our team may read messages that are reported or flagged by our safety checks.</li>
        <li><b>Payments:</b> what was paid, when, and its status. Card and mobile money details are entered on Flutterwave's pages, not ours, and we do not see or store card numbers.</li>
        <li><b>Live classes:</b> classes take place by video. Teachers may record a class; recordings are available to the teacher and enrolled students.</li>
        <li><b>Technical information:</b> basic information your browser sends, such as your IP address, used to keep the service secure. Learning Lab stars are kept only on your own device.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To run your account and the tuitions you join, including class reminders by SMS when that service is switched on.</li>
        <li>To take payments, pay teachers their share, and handle refunds.</li>
        <li>To check that email addresses and phone numbers belong to the people using them, and to help you reset a forgotten password.</li>
        <li>To keep children safe and the service secure, for example by approving teachers before they can teach.</li>
        <li>To meet our legal, tax and accounting duties.</li>
      </ul>
      <p>We do not sell personal information, and we do not show advertising.</p>

      <h2>Children</h2>
      <p>Students under 18 may only use onlinetuitionzm with the agreement of a parent or guardian, which we ask for when a student signs up. A parent can link to their child's account with the child's family code to follow their classes and pay for tuitions. If you are a parent and believe your child has an account without your agreement, contact us and we will help.</p>

      <h2>Who we share it with</h2>
      <p>Only with the people and services needed to run onlinetuitionzm:</p>
      <ul>
        <li><b>Teachers</b> see the names and grades of students in their tuitions, and guardian contact details for their classes.</li>
        <li><b>Linked parents</b> see their child's classes, tests and payments.</li>
        <li><b>Service providers</b> that work for us: Flutterwave (payments and payouts), Daily (live video and recordings, when used), Africa's Talking (SMS), Resend (email), Google Firebase (website hosting), Render (our server) and MongoDB Atlas (our database). Some of these store information on servers outside Zambia.</li>
        <li><b>Authorities</b>, when the law requires it.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>We keep your information while your account is open. After that we keep only what we need for legal, tax and accounting reasons, such as payment records, and delete or anonymise the rest.</p>

      <h2>Your choices</h2>
      <ul>
        <li>You can see and update most of your details under <b>My space → Settings</b>, and switch off SMS class reminders there.</li>
        <li>You can ask us for a copy of your information, ask us to correct it, or ask us to delete your account, by emailing <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. A parent or guardian can ask on behalf of their child.</li>
      </ul>

      <h2>Keeping it safe</h2>
      <p>We use encrypted connections, store passwords scrambled, limit who can see what, and only let approved teachers run classes. No online service can be perfectly secure, so please keep your password private.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top, and tell you on the site or by email if the change is important.</p>
      <p className="muted small">See also our <Link to="/terms">Terms of Use</Link>.</p>
    </LegalPage>
  );
}

export function Terms() {
  return (
    <LegalPage title="Terms of Use">
      <p>These terms are an agreement between you and <b>{COMPANY}</b>, which runs onlinetuitionzm. By creating an account you agree to them. If you are under 18, your parent or guardian must agree to them too.</p>

      <h2>What onlinetuitionzm is, and is not</h2>
      <ul>
        <li><b>onlinetuitionzm is an online platform.</b> It lets independent teachers offer tuition, and lets students and parents find, join and pay for it.</li>
        <li><b>It is not a school, college, training institution, examining body or awarding body.</b> It is not accredited, registered, recognised or endorsed by any government, education, examinations, training or qualifications authority, and it is not affiliated with any of them.</li>
        <li><b>It does not award certificates, qualifications or credits, and it does not run official examinations.</b> Tests, quizzes, marks and progress shown on onlinetuitionzm, including in Exam-Hub, are for practice only. They are not official results and are not recognised for school, exam or job purposes.</li>
        <li><b>Teachers are independent.</b> They are not our employees. Before a teacher's tuitions are visible to families we check their NRC and have a short call with them; we also ask for a qualification or proof of teaching experience, which may follow later. Teachers who joined before these checks began are being asked to complete them. Approval means a teacher passed our own checks to teach here. It does not confirm their qualifications or registration with any authority.</li>
        <li><b>Tuition supports learning; it does not replace school.</b> We do not promise any particular marks, exam results, grade or school place.</li>
      </ul>

      <h2>1. Accounts</h2>
      <ul>
        <li>Give true details, keep your password private, and tell us if you think someone else is using your account.</li>
        <li>Students under 18 need a parent or guardian's agreement to have an account.</li>
        <li>We may suspend or close an account that breaks these terms or puts others at risk.</li>
      </ul>

      <h2>2. Tuitions and payments</h2>
      <ul>
        <li>Each tuition shows its price and how it is billed: <b>per month</b>, or <b>once for a fixed-term course</b> with set start and end dates.</li>
        <li>Payments are made through Flutterwave, by card or mobile money. A monthly place lasts until the date shown on your account; renew it to keep your seat.</li>
        <li>If a teacher cancels a tuition, or we cannot provide a tuition you paid for, contact us and we will arrange a refund. Other refund requests are considered case by case.</li>
        <li>Free tuitions and the Learning Lab games are free to use.</li>
      </ul>

      <h2>3. Teachers</h2>
      <ul>
        <li>Teachers can set up tuitions as soon as they sign up. A tuition is only visible to students and parents, and a teacher can only message them, after our team has seen the teacher's NRC, had a short call with them and approved them. We also ask for a qualification or proof of teaching experience, which may follow later.</li>
        <li>A one-off onboarding fee (shown on the <Link to="/pricing">Fees</Link> page) is due once a teacher's first student pays. If it is still unpaid 30 days later, the teacher's tuitions stop taking new students until it is paid. Students who have already paid keep the classes they paid for.</li>
        <li>Teachers who paid the fee under our earlier process and are not approved get it refunded in full to the account they paid from.</li>
        <li>onlinetuitionzm keeps a commission on each student payment (shown on the Fees page). The rest is settled to the teacher's payout account by Flutterwave, less Flutterwave's own fees.</li>
        <li>Teachers are responsible for the accuracy and quality of their tuitions, for turning up to scheduled classes, and for the materials they share.</li>
        <li>Teachers must not say or suggest that onlinetuitionzm, or their tuition on it, is accredited, officially recognised, or leads to a certificate or qualification. They must not present their tests as official examinations, and may only share past papers or other materials they have the right to share.</li>
      </ul>

      <h2>4. Live classes and safety</h2>
      <ul>
        <li>Be respectful. No bullying, harassment, hateful content, or anything unsuitable for children.</li>
        <li>Teachers must keep contact with students to onlinetuitionzm classes and channels the student's parent or guardian knows about.</li>
        <li>Messages on onlinetuitionzm are only between people linked by a class, and the onlinetuitionzm team. A student's parent or guardian can read the student's conversations. Teachers must not ask students for personal contact details, move conversations to other apps, or arrange to meet in person. We check messages to and from students for safety and may remove messages or suspend accounts.</li>
        <li>Do not record, copy or share classes, recordings or other people's work outside onlinetuitionzm without permission.</li>
        <li>Report anything that worries you to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</li>
      </ul>

      <h2>5. Content</h2>
      <p>Teachers keep ownership of their tuitions and materials, and allow us to show them to enrolled students. Students and parents may use them for their own learning only.</p>

      <h2>6. The service</h2>
      <p>We work hard to keep onlinetuitionzm running, but it may sometimes be unavailable, for example during maintenance or when an internet or payment provider has problems. We are not responsible for losses we could not reasonably have prevented. Nothing in these terms takes away rights you have by law.</p>

      <h2>7. Changes and law</h2>
      <p>We may update these terms. We will change the date at the top and tell you if the change is important. These terms are governed by the laws of the Republic of Zambia.</p>
      <p className="muted small">See also our <Link to="/privacy">Privacy Policy</Link>.</p>
    </LegalPage>
  );
}
