import { describe, expect, it } from '@jest/globals';

import { parseNotionOAuthCallback } from './notion-oauth-client';

describe('parseNotionOAuthCallback', () => {
  const STATE = 'abc123';

  it('extracts code when state matches', () => {
    const { code } = parseNotionOAuthCallback(
      `notion-journal://notion-oauth?code=xyz&state=${STATE}`,
      STATE,
    );
    expect(code).toBe('xyz');
  });

  it('throws when error param is present (consent denied)', () => {
    expect(() =>
      parseNotionOAuthCallback(
        `notion-journal://notion-oauth?error=access_denied&state=${STATE}`,
        STATE,
      ),
    ).toThrow(/access_denied/);
  });

  it('throws on state mismatch even when code is present (CSRF guard)', () => {
    expect(() =>
      parseNotionOAuthCallback(
        'notion-journal://notion-oauth?code=xyz&state=tampered',
        STATE,
      ),
    ).toThrow(/state mismatch/);
  });

  it('throws when state is missing', () => {
    expect(() =>
      parseNotionOAuthCallback('notion-journal://notion-oauth?code=xyz', STATE),
    ).toThrow(/state mismatch/);
  });

  it('throws when code is missing but state matches', () => {
    expect(() =>
      parseNotionOAuthCallback(
        `notion-journal://notion-oauth?state=${STATE}`,
        STATE,
      ),
    ).toThrow(/missing code/);
  });

  it('prefers error over the missing-code path when both apply', () => {
    expect(() =>
      parseNotionOAuthCallback(
        `notion-journal://notion-oauth?error=server_error&state=${STATE}`,
        STATE,
      ),
    ).toThrow(/server_error/);
  });
});
