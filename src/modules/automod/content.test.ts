import assert from 'node:assert/strict';
import test from 'node:test';

import { detectContent, normalizeForModeration, type ContentConfig } from './content.ts';

const emptyConfig: ContentConfig = {
  profanityEnabled: false,
  profanityTerms: [],
  adultProtectionEnabled: false,
  adultDomains: [],
  maliciousLinkProtectionEnabled: false,
  maliciousDomains: [],
  shortenerProtectionEnabled: false,
  shortenerDomains: [],
  reputationEntries: [],
};

test('normalizes case, compatibility characters, zero-width characters and common substitutions', () => {
  assert.equal(normalizeForModeration('BＡD​W0RD'), 'badword');
});

test('detects configured embedded terms and punctuation or spacing obfuscation', () => {
  const config = { ...emptyConfig, profanityEnabled: true, profanityTerms: ['badword'] };
  for (const message of ['prefixbadword', 'badwordSuffix', 'b.a.d.w.o.r.d', 'b a d w o r d']) {
    assert.ok(
      detectContent(config, message).some((finding) => finding.category === 'profanity'),
      message,
    );
  }
});

test('does not use broad fuzzy matching that flags ordinary words', () => {
  const config = { ...emptyConfig, profanityEnabled: true, profanityTerms: ['badword'] };
  for (const message of ['badge', 'badminton', 'wordplay', 'truck']) {
    assert.equal(detectContent(config, message).length, 0, message);
  }
});

test('does not match short configured terms', () => {
  const config = { ...emptyConfig, profanityEnabled: true, profanityTerms: ['bad'] };
  assert.equal(detectContent(config, 'badge').length, 0);
});

test('matches exact domains and true subdomains, not lookalikes', () => {
  const config = { ...emptyConfig, adultProtectionEnabled: true, adultDomains: ['adult.example'] };
  assert.ok(
    detectContent(config, 'https://sub.adult.example/path').some(
      (f) => f.category === 'adult_link',
    ),
  );
  assert.equal(detectContent(config, 'https://notadult.example/path').length, 0);
  assert.equal(detectContent(config, 'https://adult.example.evil.test/path').length, 0);
});

test('ignores URL credentials and private or local targets', () => {
  const config = { ...emptyConfig, adultProtectionEnabled: true, adultDomains: ['adult.example'] };
  for (const message of [
    'https://adult.example@trusted.example/',
    'http://127.0.0.1/admin',
    'http://localhost/private',
    'http://192.168.1.10/',
  ]) {
    assert.equal(detectContent(config, message).length, 0, message);
  }
});

test('uses provenance-bearing reputation entries only before expiry', () => {
  const config: ContentConfig = {
    ...emptyConfig,
    maliciousLinkProtectionEnabled: true,
    reputationEntries: [
      {
        domain: 'phish.example',
        category: 'malicious_link',
        source: 'unit-test-feed',
        expiresAt: '2027-01-01T00:00:00.000Z',
      },
    ],
  };
  assert.ok(
    detectContent(config, 'https://login.phish.example/', new Date('2026-12-03T00:00:00Z')).some(
      (f) => f.category === 'malicious_link',
    ),
  );
  assert.equal(
    detectContent(config, 'https://phish.example/', new Date('2027-01-01T00:00:00Z')).length,
    0,
  );
});

test('disabled categories are inert', () => {
  assert.deepEqual(detectContent(emptyConfig, 'badword https://adult.example'), []);
});
