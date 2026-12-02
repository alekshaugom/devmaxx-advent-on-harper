// One in-flight aggregation per worker; failures are never cached.
export function sharedSnapshot(load, ttl = 5000, now = Date.now) {
  let value, expires = 0, pending, generation = 0;
  return {
    clear() { generation++; value = undefined; expires = 0; },
    async get() {
      if (value !== undefined && now() < expires) return value;
      if (pending) return pending;
      const version = generation;
      pending = Promise.resolve().then(load).then(result => {
        if (version === generation) { value = result; expires = now() + ttl; }
        return result;
      }).finally(() => { pending = undefined; });
      return pending;
    }
  };
}
