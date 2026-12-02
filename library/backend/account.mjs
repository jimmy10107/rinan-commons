// SHA-256 of "rinan-library:admin:" followed by the verified LINE subject.
const adminFingerprints = new Set([
  '854d931f20ef03df9cc09dbfaa1e763765512b68dc88ad69516c1b9866f631ae',
  '2846447de4a29b6dd7664e1d99dd281858645a25468d86a9c5704d87b49ac6b9',
]);

export async function isLibraryAdmin(member, env) {
  if (typeof member !== 'string' || !member) return false;
  if ((env.ADMIN_IDS ?? '').split(',').some(id => id.trim() === member)) return true;

  const input = new TextEncoder().encode('rinan-library:admin:' + member);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  const fingerprint = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  return adminFingerprints.has(fingerprint);
}

export async function libraryAccount(member, env) {
  return { memberId: member, isAdmin: await isLibraryAdmin(member, env) };
}
