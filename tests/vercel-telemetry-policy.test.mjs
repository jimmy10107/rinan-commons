import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedForVercel, allowedByPreferences, sanitizeEventUrl } from '../app/vercel-telemetry-policy.js';

test('only user-facing public routes qualify for Vercel telemetry', () => {
  for (const path of ['/', '/visit/', '/maps/', '/books/', '/plants/', '/stories/a-local-person/', '/motion2026/market/', '/brand-guide/lesson/08/']) {
    assert.equal(allowedForVercel(path), true, path);
  }
  for (const path of ['/library/', '/admin/', '/auth/callback/', '/booking/', '/rental/', '/api/', '/stories/secret@example.com/', '/stories/123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890/', '/share/token/']) {
    assert.equal(allowedForVercel(path), false, path);
  }
});
test('GPC DNT prior refusals and explicit opt-out suppress external analytics', () => {
  const values={host:'www.rinancommons.com',path:'/visit/',ownPreference:null,consentJSON:null,gpc:false,dnt:'0'};
  assert.equal(allowedByPreferences(values),true);
  for(const patch of [
    {gpc:true},{dnt:'1'},{ownPreference:'denied'},
    {consentJSON:'{"analytics":false,"marketing":false}'},{host:'analytics.rinancommons.com'},
    {path:'/library/'},{consentJSON:'malformed'}
  ]) assert.equal(allowedByPreferences({...values,...patch}),false,JSON.stringify(patch));
  assert.equal(allowedByPreferences({...values,ownPreference:'granted',consentJSON:'{"analytics":false,"marketing":false}'}),true);
});
test('beforeSend sanitization rejects personal URLs and strips query fragments', () => {
  assert.equal(sanitizeEventUrl('https://www.rinancommons.com/visit/?token=abc&email=test@example.com#section'),
    'https://www.rinancommons.com/visit/');
  assert.equal(sanitizeEventUrl('https://www.rinancommons.com/stories/the-rice-maker/'),
    'https://www.rinancommons.com/stories/the-rice-maker/');
  for(const raw of ['https://www.rinancommons.com/library/?uid=123',
    'https://www.rinancommons.com/admin/','https://www.rinancommons.com/account/123456/',
    'https://evil.example/visit/?token=x','javascript:alert(1)',null]) {
    assert.equal(sanitizeEventUrl(raw),null,String(raw));
  }
});
