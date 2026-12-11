import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from './models.js';

const { MONGO_URI, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

try {
    await mongoose.connect(MONGO_URI);

    console.log('Connected to:', mongoose.connection.name);

    const admin = await User.findOneAndUpdate(
        { email: ADMIN_EMAIL },
        {
            name: 'Admin',
            phone: '9800000000',
            role: 'admin',
            status: 'active',
            password: await bcrypt.hash(ADMIN_PASSWORD, 10)
        },
        { upsert: true, new: true, runValidators: true }
    );

    console.log('Admin created:', admin);
    console.log('Total users:', await User.countDocuments());

} catch (error) {
    console.error('Seed error:', error);
} finally {
    await mongoose.disconnect();
}