import { sys } from 'cc';
import { DEBUG, WECHAT } from 'cc/env';
import { Rules } from './Rules';
import type { State } from './Rules';

// 一台设备一个试玩存档。只模拟家长操作，不能用作生产环境身份或支付校验。
// 微信开发包可能带着快进时间或模拟病情，不能覆盖正常进度。保留网页预览原有的存档名。
const slot = WECHAT ? (DEBUG ? 'anpet.wx.debug.v1' : 'anpet.wx.v1') : 'anpet.cocos.v1';
export type Access = { salt: string; check: number };
export function makeAccess(pin: string, salt = Math.random().toString(36).slice(2)): Access {
  let check = 2166136261;
  for (const c of salt + pin) check = Math.imul(check ^ c.charCodeAt(0), 16777619);
  return { salt, check: check >>> 0 };
}
export function load(): { state: State; access: Access } | null {
  try {
    const value = sys.localStorage.getItem(slot);
    if (!value) return null;
    const { state, access } = JSON.parse(value);
    if (!state || !['setup', 'choose', 'name', 'egg', 'pet'].includes(state.phase)) return null;
    if (!['chick', 'duck'].includes(state.species)) return null;
    if (!['healthy', 'weak', 'sick', 'resting'].includes(state.health)) return null;
    // 存档可能来自中断的写入。缺少计时字段时不能直接进行离线结算。
    for (const [key, sample] of Object.entries(Rules.initial(0))) {
      if (typeof state[key] !== typeof sample) return null;
      if (typeof sample === 'number' && !Number.isFinite(state[key])) return null;
    }
    if (state.phase !== 'setup' && (typeof access?.salt !== 'string' || !Number.isInteger(access.check)))
      return null;
    return { state, access };
  } catch {
    return null;
  }
}
export function save(state: State, access: Access | null) {
  try {
    sys.localStorage.setItem(slot, JSON.stringify({ state, access }));
    return true;
  } catch {
    return false;
  }
}
