import { createRemoteJWKSet, jwtVerify } from 'jose';
export const trust = Object.freeze({
  issuer: 'https://oidc.vercel.com/jimmy10107s-projects',
  audience: 'https://vercel.com/jimmy10107s-projects',
  subject: 'owner:jimmy10107s-projects:project:rinan-analytics-dashboard:environment:production',
  project_id: 'prj_wPMzH8YO6KJp4hVYLPm8lKevpiO5',
  owner_id: 'team_rHAcUyR5zlmc8LqKQ22d6aNl',
});
const keys = createRemoteJWKSet(new URL(trust.issuer + '/.well-known/jwks'), { timeoutDuration: 5000 });
export async function verifyReportToken(token, keySet = keys) {
  const { payload } = await jwtVerify(token, keySet, {
    issuer: trust.issuer, audience: trust.audience, subject: trust.subject,
    algorithms: ['RS256'], requiredClaims: ['exp', 'iat', 'nbf', 'project_id', 'owner_id', 'environment'], clockTolerance: 5,
  });
  if (payload.project_id !== trust.project_id || payload.owner_id !== trust.owner_id || payload.environment !== 'production') throw new Error('invalid_project');
  return true;
}
export async function authorizeReport(req) {
  const authorization = req.headers.get('Authorization') || '';
  if (!/^Bearer [A-Za-z0-9_.-]+$/.test(authorization) || authorization.length > 12000) return false;
  try { return await verifyReportToken(authorization.slice(7)); } catch { return false; }
}
