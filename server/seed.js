import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from './models.js';

const { MONGO_URI, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

await mongoose.connect(MONGO_URI);

await User.findOneAndUpdate({ email: ADMIN_EMAIL }, { name: 'Admin', phone: '9800000000', role: 'admin', status: 'active',
  password: await bcrypt.hash(ADMIN_PASSWORD, 10) }, { upsert: true });

console.log('Admin ready:', ADMIN_EMAIL);

await mongoose.disconnect();
