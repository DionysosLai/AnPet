// 仅用于本机试玩。微信版需要用平台身份和服务端鉴权、账本和存档替换本模块。
(() => {
  const slot = 'anpet.demo.v1';
  function load() {
    try {
      return JSON.parse(localStorage.getItem(slot));
    } catch {
      return null;
    }
  }
  function save(state, access) {
    try {
      localStorage.setItem(slot, JSON.stringify({ state, access }));
      return true;
    } catch {
      return false;
    }
  }
  const hex = (data) => [...new Uint8Array(data)].map((n) => n.toString(16).padStart(2, '0')).join('');
  async function makeKey(pin, record) {
    const salt = record?.salt || hex(crypto.getRandomValues(new Uint8Array(16)));
    const method = record?.method || (crypto.subtle ? 'pbkdf2' : 'mock');
    const bytes = new TextEncoder().encode(pin);
    if (method === 'pbkdf2') {
      const key = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveBits']);
      const hash = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 100000, hash: 'SHA-256' },
        key,
        256,
      );
      return { salt, method, hash: hex(hash) };
    }
    // 局域网 HTTP 可能没有 SubtleCrypto。此时只做本地校验模拟，不用于真实账号。
    let hash = 2166136261;
    for (const n of new TextEncoder().encode(salt + pin)) hash = Math.imul(hash ^ n, 16777619);
    return { salt, method, hash: hash >>> 0 };
  }
  window.LocalDemo = { load, save, makeKey };
})();
