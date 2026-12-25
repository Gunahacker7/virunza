import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkAndFixLeadsMarkdown,
  checkBrandDrift,
  checkFirestoreRulesText,
  checkIgnoreFiles,
  inspectGmailDrafts,
  isValidUpiVpa,
} from '../scripts/autofix.mjs';

test('isValidUpiVpa validates real VPAs and blocks placeholders', () => {
  assert.equal(isValidUpiVpa('gunahacker7-4@okaxis').ok, true);
  assert.equal(isValidUpiVpa('yourname@upi').ok, false);
  assert.equal(isValidUpiVpa('anbumess@okhdfcbank').ok, false);
  assert.equal(isValidUpiVpa('not-a-vpa').ok, false);
  assert.equal(isValidUpiVpa('').ok, false);
});

test('checkFirestoreRulesText flags unsafe wildcard or syntax errors', () => {
  const good = `
    rules_version = '2';
    service cloud.firestore {
      match /databases/{database}/documents {
        match /orders/{id} { allow read, write: if false; }
      }
    }
  `;
  assert.deepEqual(checkFirestoreRulesText(good), []);

  const unsafe = `
    rules_version = '2';
    service cloud.firestore {
      match /databases/{database}/documents {
        match /{document=**} { allow read, write: if true; }
      }
    }
  `;
  assert.ok(checkFirestoreRulesText(unsafe).some((i) => i.level === 'error'));

  const badBraces = `rules_version = '2'; service cloud.firestore {`;
  assert.ok(checkFirestoreRulesText(badBraces).some((i) => i.message.includes('Unbalanced')));
});

test('checkIgnoreFiles verifies .gitignore and .gcloudignore invariants', () => {
  assert.deepEqual(
    checkIgnoreFiles({
      gitignore: 'node_modules/\ndist/\n.env*\n',
      gcloudignore: '.git/\n.env*\ntests/\n',
    }),
    []
  );
  const bad = checkIgnoreFiles({
    gitignore: '',
    gcloudignore: 'node_modules/\ndist/\n',
  });
  assert.ok(bad.length >= 4);
  assert.ok(bad.some((i) => i.message.includes('.gcloudignore must NOT exclude node_modules')));
});

test('checkAndFixLeadsMarkdown deduplicates, lowercases emails, and trims spacing', () => {
  const messy = [
    '# Leads',
    '',
    '| Region | Business | Email | Phone | Notes |',
    '| :--- | :--- | :--- | :--- | :--- |',
    '| **SG** | Alpha Hotel | `INFO@Alpha.sg` | +65 1 | Good |   ',
    '| **SG** | Alpha Duplicate | `info@alpha.sg` | +65 1 | Dup |',
    '| **SG** | Beta Cafe | `hello@beta.sg` | +65 2 | Fresh |',
    '',
  ].join('\n');

  const check = checkAndFixLeadsMarkdown(messy, { fix: false });
  assert.equal(check.totalLeads, 2);
  assert.equal(check.changed, false);
  assert.ok(check.issues.some((i) => i.message.includes('duplicate lead email')));
  assert.ok(check.issues.some((i) => i.message.includes('normalized to lowercase')));

  const fixed = checkAndFixLeadsMarkdown(messy, { fix: true });
  assert.equal(fixed.changed, true);
  assert.equal(fixed.totalLeads, 2);
  assert.ok(!fixed.output.includes('Alpha Duplicate'));
  assert.ok(fixed.output.includes('`info@alpha.sg`'));
  assert.ok(fixed.output.includes('`hello@beta.sg`'));
});

test('inspectGmailDrafts detects blank and duplicate recipient drafts', () => {
  const issues = inspectGmailDrafts([
    { id: 'd1', to: '', subject: '' },
    { id: 'd2', to: 'info@hotel.com', subject: 'Hi 1' },
    { id: 'd3', to: 'INFO@hotel.com', subject: 'Hi 2' },
    { id: 'd4', to: 'unique@cafe.sg', subject: 'Hi 3' },
  ]);
  assert.equal(issues.length, 2);
  assert.ok(issues[0].message.includes('Blank Gmail draft detected: d1'));
  assert.ok(issues[1].message.includes('Duplicate Gmail draft recipient'));
});

test('checkBrandDrift flags stale Vpay, Anbu Mess, and raw Cloud Run URLs', () => {
  assert.deepEqual(
    checkBrandDrift([{ file: 'src/App.tsx', content: 'Virunza — Krishna Mess' }]),
    []
  );
  const issues = checkBrandDrift([
    { file: 'index.html', content: '<title>Vpay</title>' },
    { file: 'shared/demoData.js', content: "name: 'Anbu Mess'" },
    { file: 'sales-kit/PLAYBOOK.md', content: 'https://menu-qr-pay-463628851609.asia-south1.run.app/?table=5' },
  ]);
  assert.equal(issues.length, 3);
});
