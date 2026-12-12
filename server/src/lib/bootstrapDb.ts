import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import prisma from './prisma.js';
import { config } from '../config/index.js';

function resolveServerRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'prisma', 'schema.prisma'))) {
    return cwd;
  }
  const nestedServer = path.join(cwd, 'server');
  if (fs.existsSync(path.join(nestedServer, 'prisma', 'schema.prisma'))) {
    return nestedServer;
  }
  return path.resolve(__dirname, '../..');
}

function runNodeScript(serverRoot: string, relScriptPath: string, args: string[]): void {
  const scriptPath = path.join(serverRoot, relScriptPath);
  execFileSync(process.execPath, [scriptPath, ...args], {
    cwd: serverRoot,
    stdio: ['ignore', 'inherit', 'inherit'],
    env: {
      ...process.env,
      CHECKPOINT_DISABLE: '1',
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
  });
}

function resolveSqliteFilePath(serverRoot: string): string | null {
  if (!config.databaseUrl.startsWith('file:')) return null;
  const rel = config.databaseUrl.slice('file:'.length).split('?')[0];
  if (!rel || rel === ':memory:') return null;
  if (path.isAbsolute(rel)) return rel;
  return path.resolve(serverRoot, 'prisma', rel);
}

export async function ensureDatabaseReady(): Promise<void> {
  const serverRoot = resolveServerRoot();
  const dbPath = resolveSqliteFilePath(serverRoot);

  // Push schema before PrismaClient opens the SQLite file when missing or 0 bytes
  if (dbPath && (!fs.existsSync(dbPath) || fs.statSync(dbPath).size === 0)) {
    console.log('[Bootstrap] Creating embedded SQLite database and pushing schema...');
    runNodeScript(serverRoot, path.join('node_modules', 'prisma', 'build', 'index.js'), [
      'db',
      'push',
      '--skip-generate',
      '--accept-data-loss',
    ]);
  }

  let companyCount = 0;
  try {
    companyCount = await prisma.company.count();
  } catch {
    await prisma.$disconnect().catch(() => {});
    console.log('[Bootstrap] Synchronizing SQLite schema (prisma db push)...');
    runNodeScript(serverRoot, path.join('node_modules', 'prisma', 'build', 'index.js'), [
      'db',
      'push',
      '--skip-generate',
      '--accept-data-loss',
    ]);
    companyCount = await prisma.company.count();
  }

  if (companyCount === 0) {
    console.log('[Bootstrap] Empty SQLite database detected — seeding companies, plans & sandbox users...');
    runNodeScript(serverRoot, path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), ['prisma/seed.ts']);
  }
}
