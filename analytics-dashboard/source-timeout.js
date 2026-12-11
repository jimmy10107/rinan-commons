// Bounds the caller's wait. It does not cancel the promise or its underlying work.
export function withDeadline(promise, milliseconds, code = 'source_timeout') {
  if (!Number.isFinite(milliseconds) || milliseconds < 1 || milliseconds > 2147483647) {
    return Promise.reject(new RangeError('invalid_source_timeout'));
  }
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error(code), { code }));
    }, milliseconds);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}
