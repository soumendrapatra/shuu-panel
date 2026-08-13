/**
 * Interactive admin seeder — creates the first admin account.
 * Run with: npm run db:seed
 */

import 'dotenv/config';
import readline from 'readline';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../auth/authService';

const prisma = new PrismaClient();

function prompt(question: string, isPassword = false): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  return new Promise((resolve) => {
    if (isPassword) {
      // Hide password input
      process.stdout.write(question);
      process.stdin.setRawMode?.(true);
      let input = '';
      process.stdin.resume();
      process.stdin.setEncoding('utf8');

      const listener = (char: string) => {
        if (char === '\n' || char === '\r' || char === '\u0003') {
          process.stdin.setRawMode?.(false);
          process.stdin.pause();
          process.stdin.removeListener('data', listener);
          process.stdout.write('\n');
          resolve(input);
        } else if (char === '\u007f') {
          input = input.slice(0, -1);
        } else {
          input += char;
          process.stdout.write('*');
        }
      };
      process.stdin.on('data', listener);
      rl.close();
    } else {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    }
  });
}

async function main() {
  console.log('\n=== Hosting Panel — Admin Setup ===\n');

  // Check if admin already exists
  const existingAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (existingAdmin) {
    console.log(`✓ Admin already exists: ${existingAdmin.username}`);
    console.log('  To create another admin, use the web UI or modify this script.');
    await prisma.$disconnect();
    return;
  }

  const username = process.env.ADMIN_USER || await prompt('Admin username: ');
  if (!username || username.length < 3) {
    console.error('Username must be at least 3 characters.');
    process.exit(1);
  }

  const email = process.env.ADMIN_EMAIL || await prompt('Admin email: ');
  if (!email.includes('@')) {
    console.error('Invalid email address.');
    process.exit(1);
  }

  const password = process.env.ADMIN_PASS || await prompt('Admin password: ', true);
  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);

  const admin = await prisma.user.create({
    data: {
      username,
      email,
      passwordHash,
      role: 'ADMIN',
      active: true,
    },
  });

  console.log(`\n✓ Admin created: ${admin.username} (${admin.email})`);
  console.log('  Log in at the panel URL to get started.\n');

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
