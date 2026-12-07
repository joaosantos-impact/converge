import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clientIp, requestTracker, sessionToken } from '../src/shared/http/request-tracker';

describe('rate-limit tracker', () => {
  it('reads the session token from either cookie name, without the signature', () => {
    assert.equal(sessionToken('a=1; better-auth.session_token=abc.sig; b=2'), 'abc');
    assert.equal(sessionToken('__Secure-better-auth.session_token=xyz.sig'), 'xyz');
    assert.equal(sessionToken('other=1'), null);
    assert.equal(sessionToken(undefined), null);
  });

  it('prefers the edge client IP over the socket', () => {
    assert.equal(clientIp({ headers: { 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }, ip: '9.9.9.9' }), '1.1.1.1');
    assert.equal(clientIp({ headers: { 'x-forwarded-for': '2.2.2.2, 10.0.0.1' }, ip: '9.9.9.9' }), '2.2.2.2');
    assert.equal(clientIp({ headers: {}, ip: '9.9.9.9' }), '9.9.9.9');
  });

  it('keys signed-in users by session and others by IP', async () => {
    assert.equal(await requestTracker({ headers: { cookie: 'better-auth.session_token=s1.x' }, ip: '9.9.9.9' }), 'session:s1');
    assert.equal(await requestTracker({ headers: {}, ip: '9.9.9.9' }), 'ip:9.9.9.9');
  });
});
