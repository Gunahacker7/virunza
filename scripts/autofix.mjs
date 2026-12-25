#!/usr/bin/env node
/**
 * Virunza Workflow Autofix & Diagnostic CLI
 *
 * Checks (and with --fix, safely repairs deterministic issues across):
 *  1. Repo config, ignore files, and stray legacy files
 *  2. Firestore rules hygiene (read-only safety checks — never auto-edits rules)
 *  3. UPI VPA / payment config validation (local + live store endpoint)
 *  4. TypeScript typecheck, server.js syntax, and dist/ freshness (auto-rebuilds on --fix)
 *  5. Live Cloud Run endpoints health & payload verification
 *  6. Lead CRM (sales-kit/INTERNATIONAL_LEADS.md) validation & safe cleanup/dedup
 *  7. Optional Gmail draft hygiene (--gmail, strictly read-only — never sends or deletes)
 *
 * Usage:
 *   node scripts/autofix.mjs [--check | --fix] [--json] [--offline] [--gmail] [--skip-build-checks]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

export const PLACEHOLDER_VPAS = new Set([
  'yourname@upi',
  'anbumess@okhdfcbank',
  'krishnamess@okhdfcbank',
  'example@upi',
  'test@upi',
]);

const UPI_VPA_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const EMAIL_RE = /^[^\s@`"'<>]+@[^\s@`"'<>]+\.[^\s@`"'<>]{2,}$/;

const DEFAULT_ENDPOINTS = [
  { name: 'v-order health', url: 'https://v-order.cloud.run/api/health', kind: 'health' },
  { name: 'v-order store', url: 'https://v-order.cloud.run/api/public/store', kind: 'store' },
  { name: 'v-order hotel-demo', url: 'https://v-order.cloud.run/hotel-demo', kind: 'page' },
  { name: 'v-order pricing', url: 'https://v-order.cloud.run/for-restaurants', kind: 'page' },
  { name: 'krishna-mess health', url: 'https://krishna-mess.cloud.run/api/health', kind: 'health' },
];

export function isValidUpiVpa(vpa) {
  const clean = String(vpa || '').trim();
  if (!clean) return { ok: false, reason: 'UPI VPA is empty' };
  if (!UPI_VPA_RE.test(clean)) return { ok: false, reason: `Malformed UPI VPA: "${clean}"` };
  if (PLACEHOLDER_VPAS.has(clean.toLowerCase())) {
    return { ok: false, reason: `Placeholder UPI VPA detected: "${clean}"` };
  }
  return { ok: true, vpa: clean };
}

export function checkFirestoreRulesText(text) {
  const issues = [];
  const src = String(text || '');
  const versionMatches = src.match(/rules_version\s*=\s*['"]2['"]\s*;/g) || [];
  if (versionMatches.length !== 1) {
    issues.push({
      level: 'error',
      message: `Expected exactly one rules_version = '2'; declaration, found ${versionMatches.length}.`,
    });
  }
  let balance = 0;
  for (const ch of src) {
    if (ch === '{') balance++;
    else if (ch === '}') balance--;
    if (balance < 0) break;
  }
  if (balance !== 0) {
    issues.push({ level: 'error', message: `Unbalanced braces in firestore.rules (balance=${balance}).` });
  }
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  if (/allow\s+(?:read|write|create|update|delete|list|get)(?:\s*,\s*(?:read|write|create|update|delete|list|get))*\s*:\s*if\s+true\b/i.test(stripped)) {
    issues.push({
      level: 'error',
      message: 'Unsafe wildcard "if true" rule detected in firestore.rules.',
    });
  }
  if (/match\s+\/\{document=\*\*\}\s*\{[\s\S]*?allow\s+write\s*:\s*if\s+true/i.test(stripped)) {
    issues.push({
      level: 'error',
      message: 'Unsafe global write rule detected in firestore.rules.',
    });
  }
  return issues;
}

export function checkIgnoreFiles({ gitignore = '', gcloudignore = '' }) {
  const issues = [];
  const gitLines = gitignore.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const cloudLines = gcloudignore.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

  if (!gitLines.some((l) => l === 'node_modules' || l === 'node_modules/')) {
    issues.push({ level: 'error', message: '.gitignore should exclude node_modules/.', fixKey: 'gitignore-node-modules' });
  }
  if (!gitLines.some((l) => l === 'dist' || l === 'dist/')) {
    issues.push({ level: 'warn', message: '.gitignore should exclude dist/.', fixKey: 'gitignore-dist' });
  }
  if (!gitLines.some((l) => l.startsWith('.env'))) {
    issues.push({ level: 'error', message: '.gitignore should exclude .env* secrets.', fixKey: 'gitignore-env' });
  }
  if (cloudLines.some((l) => l === 'node_modules' || l === 'node_modules/')) {
    issues.push({ level: 'error', message: '.gcloudignore must NOT exclude node_modules/ for --no-build deploys.' });
  }
  if (cloudLines.some((l) => l === 'dist' || l === 'dist/')) {
    issues.push({ level: 'error', message: '.gcloudignore must NOT exclude dist/ for --no-build deploys.' });
  }
  return issues;
}

function extractEmailFromCell(cell) {
  const cleaned = cell.replace(/`/g, '').trim();
  const match = cleaned.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return match ? match[0] : '';
}

export function checkAndFixLeadsMarkdown(content, { fix = false } = {}) {
  const lines = String(content || '').split(/\r?\n/);
  const seenEmails = new Set();
  const seenDomains = new Map();
  const issues = [];
  const fixedLines = [];
  let inTable = false;
  let emailColIdx = -1;
  let changes = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNo = i + 1;
    const trimmed = rawLine.trimEnd();
    if (trimmed !== rawLine) {
      changes++;
      issues.push({ level: 'warn', message: `Leads line ${lineNo}: trailing whitespace.`, fixable: true });
    }

    if (!trimmed.trim().startsWith('|')) {
      inTable = false;
      emailColIdx = -1;
      fixedLines.push(fix ? trimmed : rawLine);
      continue;
    }

    const parts = trimmed.split('|');
    if (parts.length < 4) {
      fixedLines.push(fix ? trimmed : rawLine);
      continue;
    }
    const cells = parts.slice(1, -1);

    // Header row
    if (!inTable) {
      const idx = cells.findIndex((c) => c.trim().toLowerCase() === 'email');
      if (idx !== -1) {
        inTable = true;
        emailColIdx = idx;
      }
      fixedLines.push(fix ? `| ${cells.map((c) => c.trim()).join(' | ')} |` : rawLine);
      continue;
    }

    // Separator row (| :--- | :--- |)
    if (cells.every((c) => /^:?-+:?$/.test(c.trim()))) {
      fixedLines.push(fix ? `| ${cells.map((c) => c.trim()).join(' | ')} |` : rawLine);
      continue;
    }

    if (emailColIdx === -1 || emailColIdx >= cells.length) {
      fixedLines.push(fix ? trimmed : rawLine);
      continue;
    }

    const normCells = cells.map((c) => c.trim());
    const rawEmailCell = normCells[emailColIdx];
    const extracted = extractEmailFromCell(rawEmailCell);

    if (!extracted || !EMAIL_RE.test(extracted)) {
      issues.push({
        level: 'error',
        message: `Leads line ${lineNo}: invalid or missing email "${rawEmailCell}".`,
      });
      fixedLines.push(fix ? `| ${normCells.join(' | ')} |` : rawLine);
      continue;
    }

    const lower = extracted.toLowerCase();
    if (seenEmails.has(lower)) {
      issues.push({
        level: 'warn',
        message: `Leads line ${lineNo}: duplicate lead email "${lower}".`,
        fixable: true,
      });
      changes++;
      if (fix) continue; // drop exact duplicate row
    } else {
      seenEmails.add(lower);
      const domain = lower.split('@')[1];
      if (seenDomains.has(domain)) {
        issues.push({
          level: 'info',
          message: `Leads line ${lineNo}: same domain "${domain}" also used by "${seenDomains.get(domain)}".`,
        });
      } else {
        seenDomains.set(domain, lower);
      }
    }

    if (extracted !== lower) {
      issues.push({
        level: 'warn',
        message: `Leads line ${lineNo}: email "${extracted}" normalized to lowercase "${lower}".`,
        fixable: true,
      });
      normCells[emailColIdx] = rawEmailCell.replace(extracted, lower);
      changes++;
    }

    const formatted = `| ${normCells.join(' | ')} |`;
    if (formatted !== rawLine) {
      if (!rawEmailCell.includes(extracted) || formatted.trim() !== trimmed.trim()) {
        changes++;
      }
    }
    fixedLines.push(fix ? formatted : rawLine);
  }

  // Collapse 3+ consecutive blank lines down to 2 (1 empty line)
  let output = fixedLines.join('\n');
  if (fix) {
    const collapsed = output.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
    if (collapsed !== content) {
      output = collapsed;
      if (changes === 0) changes = 1;
    } else {
      output = content;
    }
  } else {
    output = content;
  }

  return {
    totalLeads: seenEmails.size,
    issues,
    changed: fix && output !== content,
    changes,
    output,
  };
}

export function inspectGmailDrafts(drafts) {
  const issues = [];
  const recipients = new Map();
  for (const draft of drafts) {
    const id = draft.id || 'unknown';
    const to = (draft.to || '').trim();
    const subject = (draft.subject || '').trim();
    if (!to && !subject) {
      issues.push({
        level: 'warn',
        message: `Blank Gmail draft detected: ${id} (empty To & Subject — review before deleting).`,
      });
      continue;
    }
    if (!to) {
      issues.push({ level: 'warn', message: `Gmail draft ${id} has no recipient ("${subject}").` });
      continue;
    }
    const lowerTo = to.toLowerCase();
    if (recipients.has(lowerTo)) {
      issues.push({
        level: 'warn',
        message: `Duplicate Gmail draft recipient "${lowerTo}": ${recipients.get(lowerTo)} and ${id}.`,
      });
    } else {
      recipients.set(lowerTo, id);
    }
  }
  return issues;
}

function latestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const child = latestMtimeMs(path.join(targetPath, entry.name));
    if (child > newest) newest = child;
  }
  return newest;
}

function extractDefaultUpi(demoDataSrc) {
  const m = String(demoDataSrc).match(/upiId\s*:\s*['"]([^'"]*)['"]/);
  return m ? m[1] : '';
}

function runCmd(bin, args, cwd) {
  try {
    execFileSync(bin, args, { cwd, stdio: 'pipe', encoding: 'utf8', timeout: 60000 });
    return { ok: true, output: '' };
  } catch (err) {
    return {
      ok: false,
      output: ((err.stdout || '') + '\n' + (err.stderr || '') || err.message).trim().slice(0, 800),
    };
  }
}

export function checkBrandDrift(entries) {
  const issues = [];
  for (const { file, content } of entries) {
    const src = String(content || '');
    if (/\bvpay\b/i.test(src)) {
      issues.push({ level: 'warn', message: `Stale brand "Vpay" found in ${file} (expected "Virunza").` });
    }
    if (/\banbu\s+mess\b/i.test(src)) {
      issues.push({ level: 'warn', message: `Stale demo name "Anbu Mess" found in ${file} (expected "Krishna Mess").` });
    }
    if (file.startsWith('sales-kit/') && /menu-qr-pay-463628851609\.asia-south1\.run\.app/i.test(src)) {
      issues.push({
        level: 'warn',
        message: `Raw Cloud Run URL found in ${file}; prefer v-order.cloud.run / krishna-mess.cloud.run.`,
      });
    }
  }
  return issues;
}

async function checkEndpoints() {
  const results = [];
  for (const ep of DEFAULT_ENDPOINTS) {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(ep.url, { signal: controller.signal });
      clearTimeout(timer);
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        results.push({ name: ep.name, ok: false, status: res.status, latencyMs, message: `HTTP ${res.status}` });
        continue;
      }
      if (ep.kind === 'health') {
        const json = await res.json();
        const ok = Boolean(json && json.ok === true);
        results.push({
          name: ep.name,
          ok,
          status: res.status,
          latencyMs,
          message: ok ? 'ok:true' : `Unexpected health body: ${JSON.stringify(json)}`,
        });
      } else if (ep.kind === 'store') {
        const json = await res.json();
        const rest = json?.restaurant || {};
        const menuCount = Array.isArray(json?.menuItems) ? json.menuItems.length : 0;
        const vpaCheck = isValidUpiVpa(rest.upiId);
        const ok = vpaCheck.ok && menuCount > 0 && Boolean(rest.name);
        results.push({
          name: ep.name,
          ok,
          status: res.status,
          latencyMs,
          message: ok
            ? `${rest.name} · ${menuCount} items · UPI ${rest.upiId} · open=${Boolean(rest.isOpen)}`
            : `Store issue: name=${rest.name || 'missing'}, items=${menuCount}, upi=${vpaCheck.ok ? rest.upiId : vpaCheck.reason}`,
        });
      } else {
        const html = await res.text();
        const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : '';
        const hasVirunza = /virunza/i.test(title);
        results.push({
          name: ep.name,
          ok: hasVirunza,
          status: res.status,
          latencyMs,
          message: hasVirunza ? `HTTP ${res.status} · "${title}"` : `HTTP ${res.status} · unexpected title "${title}"`,
        });
      }
    } catch (err) {
      results.push({
        name: ep.name,
        ok: false,
        status: 0,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return results;
}

function runGmailHygiene() {
  const issues = [];
  const listRaw = (() => {
    try {
      return execFileSync('gmail', ['readonly', 'drafts', '--max', '50', '--json'], {
        encoding: 'utf8',
        stdio: 'pipe',
        timeout: 20000,
      });
    } catch (err) {
      return { error: err.message };
    }
  })();

  if (typeof listRaw !== 'string') {
    return [{ level: 'warn', message: `Gmail check skipped: ${listRaw.error}` }];
  }

  let draftIds = [];
  try {
    const parsed = JSON.parse(listRaw);
    const arr = Array.isArray(parsed) ? parsed : parsed.drafts || [];
    draftIds = arr.map((d) => (typeof d === 'string' ? d : d.id)).filter(Boolean);
  } catch {
    return [{ level: 'warn', message: 'Could not parse Gmail drafts JSON output.' }];
  }

  const summaries = [];
  for (const id of draftIds.slice(0, 30)) {
    try {
      const raw = execFileSync('gmail', ['readonly', 'get-draft', id, '--json'], {
        encoding: 'utf8',
        stdio: 'pipe',
        timeout: 15000,
      });
      const data = JSON.parse(raw);
      const headers = data?.message?.payload?.headers || [];
      const getH = (name) => headers.find((h) => String(h.name).toLowerCase() === name.toLowerCase())?.value || '';
      summaries.push({ id, to: getH('To'), subject: getH('Subject') });
    } catch {
      issues.push({ level: 'warn', message: `Could not read Gmail draft ${id}.` });
    }
  }
  issues.push(...inspectGmailDrafts(summaries));
  return { count: summaries.length, issues };
}

export async function runAutofix({
  root = DEFAULT_ROOT,
  fix = false,
  offline = false,
  gmail = false,
  skipBuildChecks = false,
} = {}) {
  const report = {
    mode: fix ? 'fix' : 'check',
    timestamp: new Date().toISOString(),
    checks: [],
    fixed: [],
    errors: 0,
    warnings: 0,
  };

  const addResult = (section, level, message) => {
    report.checks.push({ section, level, message });
    if (level === 'error') report.errors++;
    else if (level === 'warn') report.warnings++;
  };

  // 1. Required files & stray legacy files
  for (const rel of ['package.json', 'firebase-applet-config.json', 'firestore.rules', 'server.js', 'index.html', 'shared/demoData.js']) {
    if (!fs.existsSync(path.join(root, rel))) {
      addResult('repo', 'error', `Missing required file: ${rel}`);
    }
  }
  for (const stray of ['app.js', 'style.css', 'Dockerfile', 'project.toml']) {
    if (fs.existsSync(path.join(root, stray))) {
      addResult('repo', 'warn', `Unexpected legacy/extra file found: ${stray}`);
    }
  }
  const gitignorePath = path.join(root, '.gitignore');
  const gcloudignorePath = path.join(root, '.gcloudignore');
  const ignoreIssues = checkIgnoreFiles({
    gitignore: fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : '',
    gcloudignore: fs.existsSync(gcloudignorePath) ? fs.readFileSync(gcloudignorePath, 'utf8') : '',
  });
  if (ignoreIssues.length === 0) {
    addResult('repo', 'ok', '.gitignore and .gcloudignore look clean.');
  } else {
    for (const iss of ignoreIssues) addResult('repo', iss.level, iss.message);
  }

  // 2. Firestore rules hygiene (read-only)
  const rulesPath = path.join(root, 'firestore.rules');
  if (fs.existsSync(rulesPath)) {
    const ruleIssues = checkFirestoreRulesText(fs.readFileSync(rulesPath, 'utf8'));
    if (ruleIssues.length === 0) addResult('rules', 'ok', 'firestore.rules syntax & security checks passed.');
    else for (const iss of ruleIssues) addResult('rules', iss.level, iss.message);
  }

  // 3. Local UPI VPA check
  const demoDataPath = path.join(root, 'shared/demoData.js');
  if (fs.existsSync(demoDataPath)) {
    const vpa = extractDefaultUpi(fs.readFileSync(demoDataPath, 'utf8'));
    const check = isValidUpiVpa(vpa);
    if (check.ok) addResult('payments', 'ok', `Default UPI VPA valid: ${check.vpa}`);
    else addResult('payments', 'error', check.reason);
  }

  // 3b. Brand & URL drift check
  const brandFiles = [
    'index.html',
    'package.json',
    'README.md',
    'shared/demoData.js',
    'src/App.tsx',
    'src/components/LandingPage.tsx',
    'src/components/HotelDemoView.tsx',
    'src/components/OwnerView.tsx',
    'sales-kit/PLAYBOOK.md',
    'sales-kit/DAILY_ROUTINE.md',
  ];
  const entries = brandFiles
    .filter((f) => fs.existsSync(path.join(root, f)))
    .map((file) => ({ file, content: fs.readFileSync(path.join(root, file), 'utf8') }));
  const driftIssues = checkBrandDrift(entries);
  if (driftIssues.length === 0) addResult('brand', 'ok', 'No stale Vpay/Anbu Mess/raw Cloud Run URL drift detected.');
  else for (const iss of driftIssues) addResult('brand', iss.level, iss.message);

  // 4. Leads CRM validation & autofix
  const leadsPath = path.join(root, 'sales-kit/INTERNATIONAL_LEADS.md');
  if (fs.existsSync(leadsPath)) {
    const original = fs.readFileSync(leadsPath, 'utf8');
    const res = checkAndFixLeadsMarkdown(original, { fix });
    if (res.changed) {
      fs.writeFileSync(leadsPath, res.output, 'utf8');
      report.fixed.push(`Cleaned & formatted ${leadsPath} (${res.changes} adjustment(s))`);
    }
    if (res.issues.length === 0) {
      addResult('leads', 'ok', `${res.totalLeads} unique verified leads in INTERNATIONAL_LEADS.md.`);
    } else {
      addResult('leads', 'info', `Parsed ${res.totalLeads} unique leads.`);
      for (const iss of res.issues) {
        // After fix, downgrade fixed items to ok
        if (fix && iss.fixable) {
          addResult('leads', 'ok', `Fixed: ${iss.message}`);
        } else {
          addResult('leads', iss.level, iss.message);
        }
      }
    }
  } else {
    addResult('leads', 'warn', 'sales-kit/INTERNATIONAL_LEADS.md not found.');
  }

  // 5. Server syntax, TypeScript & dist/ freshness
  if (!skipBuildChecks) {
    const syntax = runCmd('node', ['--check', 'server.js'], root);
    if (syntax.ok) addResult('build', 'ok', 'server.js syntax valid.');
    else addResult('build', 'error', `server.js syntax error: ${syntax.output}`);

    const tscBin = path.join(root, 'node_modules/.bin/tsc');
    if (fs.existsSync(tscBin)) {
      const tc = runCmd(tscBin, ['--noEmit'], root);
      if (tc.ok) addResult('build', 'ok', 'TypeScript typecheck (tsc --noEmit) passed.');
      else addResult('build', 'error', `TypeScript errors:\n${tc.output}`);
    } else {
      addResult('build', 'warn', 'node_modules/.bin/tsc not found; skipped typecheck.');
    }

    const distIndex = path.join(root, 'dist/index.html');
    const newestSrc = Math.max(
      latestMtimeMs(path.join(root, 'src')),
      latestMtimeMs(path.join(root, 'shared')),
      latestMtimeMs(path.join(root, 'index.html'))
    );
    const distMtime = fs.existsSync(distIndex) ? fs.statSync(distIndex).mtimeMs : 0;
    const isStale = !distMtime || newestSrc > distMtime;

    if (!isStale) {
      addResult('build', 'ok', 'dist/ build is up to date.');
    } else if (fix) {
      const built = runCmd('npm', ['run', 'build'], root);
      if (built.ok) {
        report.fixed.push('Rebuilt stale/missing dist/ bundle via npm run build');
        addResult('build', 'ok', 'Rebuilt dist/ bundle successfully.');
      } else {
        addResult('build', 'error', `Auto-rebuild failed:\n${built.output}`);
      }
    } else {
      addResult('build', 'warn', !distMtime ? 'dist/ is missing (run npm run autofix to build).' : 'dist/ is older than src/ (run npm run autofix to rebuild).');
    }
  }

  // 6. Live endpoint probes
  if (!offline) {
    const epResults = await checkEndpoints();
    for (const r of epResults) {
      addResult('live', r.ok ? 'ok' : 'error', `${r.name} (${r.latencyMs}ms): ${r.message}`);
    }
  }

  // 7. Optional read-only Gmail hygiene
  if (gmail) {
    const gm = runGmailHygiene();
    if (Array.isArray(gm)) {
      for (const iss of gm) addResult('gmail', iss.level, iss.message);
    } else {
      addResult('gmail', 'ok', `Inspected ${gm.count} Gmail draft(s) (read-only).`);
      for (const iss of gm.issues) addResult('gmail', iss.level, iss.message);
    }
  }

  return report;
}

function formatReport(report) {
  const icon = { ok: 'OK', warn: 'WARN', error: 'ERR', info: 'INFO' };
  const lines = [`Virunza Autofix Report (mode=${report.mode}) — ${report.timestamp}`, ''];
  for (const c of report.checks) {
    lines.push(`[${icon[c.level] || c.level}] (${c.section}) ${c.message}`);
  }
  if (report.fixed.length > 0) {
    lines.push('', 'Auto-fixed:');
    for (const f of report.fixed) lines.push(`  - ${f}`);
  }
  lines.push('', `Summary: ${report.errors} error(s), ${report.warnings} warning(s), ${report.fixed.length} auto-fix(es)`);
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const fix = args.has('--fix');
  const json = args.has('--json');
  const offline = args.has('--offline');
  const gmail = args.has('--gmail');
  const skipBuildChecks = args.has('--skip-build-checks');

  runAutofix({ fix, offline, gmail, skipBuildChecks })
    .then((report) => {
      if (json) console.log(JSON.stringify(report, null, 2));
      else console.log(formatReport(report));
      process.exit(report.errors > 0 ? 1 : 0);
    })
    .catch((err) => {
      console.error('Autofix fatal error:', err);
      process.exit(1);
    });
}
