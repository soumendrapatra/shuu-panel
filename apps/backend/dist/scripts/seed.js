"use strict";
/**
 * Interactive admin seeder — creates the first admin account.
 * Run with: npm run db:seed
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const readline_1 = __importDefault(require("readline"));
const client_1 = require("@prisma/client");
const authService_1 = require("../auth/authService");
const prisma = new client_1.PrismaClient();
function prompt(question, isPassword = false) {
    const rl = readline_1.default.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        if (isPassword) {
            // Hide password input
            process.stdout.write(question);
            process.stdin.setRawMode?.(true);
            let input = '';
            process.stdin.resume();
            process.stdin.setEncoding('utf8');
            const listener = (char) => {
                if (char === '\n' || char === '\r' || char === '\u0003') {
                    process.stdin.setRawMode?.(false);
                    process.stdin.pause();
                    process.stdin.removeListener('data', listener);
                    process.stdout.write('\n');
                    resolve(input);
                }
                else if (char === '\u007f') {
                    input = input.slice(0, -1);
                }
                else {
                    input += char;
                    process.stdout.write('*');
                }
            };
            process.stdin.on('data', listener);
            rl.close();
        }
        else {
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
    const username = await prompt('Admin username: ');
    if (!username || username.length < 3) {
        console.error('Username must be at least 3 characters.');
        process.exit(1);
    }
    const email = await prompt('Admin email: ');
    if (!email.includes('@')) {
        console.error('Invalid email address.');
        process.exit(1);
    }
    const password = await prompt('Admin password: ', true);
    if (password.length < 8) {
        console.error('Password must be at least 8 characters.');
        process.exit(1);
    }
    const passwordHash = await (0, authService_1.hashPassword)(password);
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
//# sourceMappingURL=seed.js.map