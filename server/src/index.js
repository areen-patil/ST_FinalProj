import fs from 'fs';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

// minimal .env loader (no extra dependency); runs before app modules read env
const envUrl = new URL('../.env', import.meta.url);
if (fs.existsSync(envUrl)) {
  for (const l of fs.readFileSync(envUrl, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
const { createApp } = await import('./app.js');
const { User } = await import('./models.js');
const { seedProducts } = await import('./seed.js');

const PORT = process.env.PORT || 5001;
await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shopease');

const adminEmail = process.env.ADMIN_EMAIL || 'admin@shopease.com';
if (!(await User.findOne({ email: adminEmail }))) {
  await User.create({
    name: 'Admin', email: adminEmail, role: 'admin',
    password: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@123', 10),
  });
  console.log('Seeded admin', adminEmail);
}
if (await seedProducts()) console.log('Seeded products');
createApp().listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
