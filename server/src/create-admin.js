// Create or promote an admin account:
//   npm run create-admin -- admin@example.com "A strong password" "Admin Name"
import mongoose from 'mongoose';
import { config } from './config.js';
import User from './models/User.js';

const [email, password, name = 'onlinetuitionzm Admin'] = process.argv.slice(2);
if (!email || !password || password.length < 10) {
  console.error('Usage: npm run create-admin -- <email> <password (10+ chars)> [name]');
  process.exit(1);
}
await mongoose.connect(config.mongoUri);
let user = await User.findOne({ email: email.toLowerCase() });
if (user) {
  user.role = 'admin';
  user.password = password;
  user.disabled = false;
} else {
  user = new User({ email, password, name, role: 'admin' });
}
await user.save();
console.log(`Admin ready: ${user.email}`);
await mongoose.disconnect();
