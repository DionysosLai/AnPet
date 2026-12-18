// 统一的手绘按钮图案。SVG 使用相同的轮廓和高光，在触屏上也能看清。
(() => {
  const drawings = {
    coin: '<circle fill="#efa224" cx="24" cy="25" r="20"/><circle fill="#ffdc50" stroke="#fff09c" stroke-width="3" cx="24" cy="22" r="16"/><path fill="#e99818" stroke="#dc8614" d="M24 10l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z"/>',
    key: '<path fill="#ffce4c" d="M21 28a13 13 0 1 1 7 6L17 45l-7-1-1-6-6-1v-6l15-14"/><circle fill="#fff9e1" cx="32" cy="15" r="4"/>',
    lock: '<rect x="12" y="5" width="24" height="33" rx="12" fill="none" stroke-width="5"/><rect fill="#ffca46" x="6" y="19" width="36" height="25" rx="7"/><path stroke-width="5" d="M24 29v6"/>',
    eye: '<path d="M3 24Q24-1 45 24Q24 49 3 24Z"/><circle cx="24" cy="24" r="6" fill="currentColor"/>',
    closed: '<path d="M5 20Q24 43 43 20m-31 7-4 6m16-2v7m12-11 4 6"/>',
    arrow: '<path d="M9 24h29m-13-14 14 14-14 14" stroke-width="6"/>',
    back: '<path d="M39 24H10m13 14L9 24l14-14" stroke-width="6"/>',
    close: '<path d="M12 12l24 24M12 36l24-24" stroke-width="6"/>',
    plus: '<path d="M10 24h28M24 10v28" stroke-width="5"/>',
    minus: '<path d="M10 24h28" stroke-width="5"/>',
    tools:
      '<path stroke-width="4" d="M7 12h34M7 24h34M7 36h34"/><g fill="#ffce54"><circle cx="16" cy="12" r="5"/><circle cx="32" cy="24" r="5"/><circle cx="16" cy="36" r="5"/></g>',
    sun: '<g stroke="#e68b1e" stroke-width="4"><path d="M24 3v4m0 34v4M3 24h4m34 0h4M9 9l3 3m24 24 3 3m0-30-3 3M12 36l-3 3"/><circle fill="#ffda4c" cx="24" cy="24" r="12"/></g>',
    moon: '<path fill="#ffe16a" d="M27 4A20 20 0 1 0 44 31 19 19 0 0 1 27 4Z"/><path fill="#ffd847" stroke="none" d="M38 6l3 7 6 2-6 3-3 7-3-7-6-3 6-2Z"/>',
    heat: '<path fill="#ff9957" d="M23 2c-2 15-26 21-13 37 7 9 25 8 30-5 4-9-2-17-5-20 0 5-3 7-5 7 2-6-1-14-7-19Z"/><path stroke="none" fill="#fff073" d="M22 23c1 6-8 9-5 16 3 6 12 6 15-1 2-5-3-11-10-15"/>',
    feed: '<path fill="#e99b39" d="M7 26c-1-5 1-10 6-9 1-7 8-8 11-6 5-6 12-2 12 5 6 0 8 6 6 10"/><path fill="#ffcc4c" stroke="#cb7623" d="M10 23l4-2m5-4 2 2m8-5 1 2m2 6 3-2m-12 3 2 1"/><path fill="#f37c54" d="M3 25q21-3 42 0l-4 13c-1 6-33 6-34 0Z"/><path stroke="#ffd79b" d="m10 30 2 5"/><path fill="#ffedb7" stroke="none" d="M24 32c-6-5-8 3 0 7 8-4 6-12 0-7"/>',
    grain:
      '<g fill="#f7b842"><path d="M14 26Q-3 20 9 14q9 0 5 12ZM21 20Q10 3 23 4q11 5-2 16ZM28 22Q32 4 40 12q7 8-12 10ZM28 31q14-13 16-1 0 9-16 1ZM21 29q5 18-7 13-7-7 7-13Z"/></g>',
    bath: '<path fill="#fff" stroke="#63afc2" d="M7 28q-6-13 5-12 2-16 15-6 9-1 9 7 10-1 6 10"/><path fill="#7edce3" d="M4 24h40l-4 13c-2 7-30 7-32 0Z"/><rect fill="#adf6f1" x="2" y="21" width="44" height="7" rx="3"/><path stroke="#fff" d="m13 32 1 3"/><circle stroke="#63afc2" fill="#f6ffff" cx="39" cy="7" r="4"/>',
    water:
      '<path fill="#72d4f1" d="M24 3C19 13 8 22 8 29a16 16 0 1 0 32 0C40 22 29 13 24 3Z"/><path stroke="#fff" stroke-width="4" d="M15 28q-1 5 4 7"/>',
    cover:
      '<path fill="#8bd4bc" d="m3 17 10-9h26l6 9-5 23H8Z"/><path fill="#fff" d="M6 21h36q8 0 0 10H6q-8 0 0-10Z"/><path stroke="#fff" d="M18 11v7m11-7v7m-18-3h27"/>',
    heart:
      '<path fill="#ff826e" d="M24 42C-16 19 14-5 24 14 34-5 64 19 24 42Z"/><path stroke="#ffe2cb" stroke-width="4" d="M11 20q0-4 4-4"/>',
    paw: '<g fill="currentColor" stroke="none"><ellipse cx="9" cy="19" rx="5" ry="7" transform="rotate(-24 9 19)"/><ellipse cx="39" cy="19" rx="5" ry="7" transform="rotate(24 39 19)"/><ellipse cx="18" cy="11" rx="5" ry="7"/><ellipse cx="30" cy="11" rx="5" ry="7"/><path d="M24 21c-12 0-24 26-6 21q6-2 12 0c18 5 6-21-6-21Z"/></g>',
    leaf: '<path fill="#83c751" d="M24 40Q-8 38 4 12q24 0 20 28Z"/><path fill="#a9de55" d="M24 40Q15 8 43 4q8 31-19 36Z"/><path stroke="#619e42" d="m22 37-9-13m12 14 9-20"/>',
    egg: '<path fill="#ffdf9f" d="M24 3C10 3-5 44 24 44S38 3 24 3Z"/><path stroke="#fff7db" stroke-width="5" d="M15 23q1-6 5-10"/>',
  };
  window.icon = (name) =>
    '<svg class="icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    drawings[name] +
    '</svg>';
})();
