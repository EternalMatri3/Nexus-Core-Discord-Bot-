/**
 * Simple in-memory rate limiter backed by a Map.
 * Used primarily for the XP cooldown but reusable for any per-key throttle.
 *
 * For multi-process / sharded deployments replace the Map with a Redis store.
 */
class RateLimiter {
  /**
   * @param {number} cooldownMs - Window in milliseconds
   */
  constructor(cooldownMs) {
    this.cooldownMs = cooldownMs;
    /** @type {Map<string, number>} key → unix timestamp of last action */
    this._store = new Map();

    // Periodically prune expired keys to prevent unbounded growth
    setInterval(() => this._prune(), 60_000);
  }

  /**
   * Returns true if the key is currently rate-limited.
   * Records the timestamp if not limited (consumes the token).
   *
   * @param {string} key
   * @returns {boolean}
   */
  isLimited(key) {
    const now = Date.now();
    const last = this._store.get(key);

    if (last && now - last < this.cooldownMs) return true;

    this._store.set(key, now);
    return false;
  }

  /**
   * Returns remaining cooldown in milliseconds (0 if not limited).
   */
  remaining(key) {
    const now = Date.now();
    const last = this._store.get(key);
    if (!last) return 0;
    const diff = this.cooldownMs - (now - last);
    return diff > 0 ? diff : 0;
  }

  /** Remove expired entries */
  _prune() {
    const now = Date.now();
    for (const [key, ts] of this._store) {
      if (now - ts >= this.cooldownMs) this._store.delete(key);
    }
  }
}

module.exports = RateLimiter;
