export function isLibraryAdmin(member, env) {
  return Boolean(member) && (env.ADMIN_IDS ?? '').split(',').some(id => id.trim() === member);
}

export function libraryAccount(member, env) {
  return { memberId: member, isAdmin: isLibraryAdmin(member, env) };
}
