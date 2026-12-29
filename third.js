/* The third round: First Light on the phone, the Roundtable by voice, and one pair of ears. */
window.addThird = function (A) {
'use strict';
const { $, ic, tia, wait, tap, words, say, chip, mood, talkLevel, lanes, phone } = A, M = A.MOMENTS, goo = A.studio.goo, F = window.FILM, still = matchMedia('(prefers-reduced-motion: reduce)');

/* ── First Light ── */
const cv = $('#film'), cap = $('#fcap'), H3 = { quick: ['Good signal', .7, 1.8], slow: ['Slow to answer', 5.2, 13.5], none: ['Home can’t be reached', 1e9, 1e9] }; let film = null, how = 'quick', on = null;
$('#extras').innerHTML = Object.entries(H3).map(([k, v]) => `<button data-how="${k}" aria-pressed="${k === how}">${v[0]}</button>`).join('');
$('#extras').addEventListener('click', e => { const b = e.target.closest('[data-how]'); if (!b) return; e.stopPropagation(); how = b.dataset.how; for (const x of $('#extras').children) x.setAttribute('aria-pressed', x === b); if ($('#guide', document).classList.contains('open')) $('#guidebtn').click(); setTimeout(() => A.play('first'), 0); });
const note = t => { cap.textContent = t || cap.textContent; cap.classList.toggle('on', !!t); };
const words2 = async (t, id) => { const h = $('#hello'); h.textContent = ''; tia?.state('speaking'); talkLevel(1); await words(h, t, id, 120); talkLevel(0); tia?.state(A.link === 'home' ? 'rest' : A.link); };
A.cutFilm = () => { if (!on) return; const x = on; on = null; cancelAnimationFrame(x.raf); x.snd?.end(); cv.hidden = true; cv.classList.remove('bye'); note(''); tia?.start(); goo.start(); for (const k of ['fd', 'fl', 'fr']) goo.drop(k); $('.now')?.classList.remove('fresh'); };
/* The play head. Real steps decide when it may leave an act; a tap makes it hurry. */
function roll(id, o) {
  return new Promise((ok, no) => {
    const [, tf, tw] = H3[how], x = on = { T: 0, t: 0, raf: 0, last: 0, snd: o.calm ? null : F.score(), hurry: false, held: 0, done: false, pads: [] }, W = () => goo.size().W, H = () => goo.size().H, S = x.snd;
    const ev = [], at = (T, f) => ev.push([T, f]); let found = false, awake = false;
    if (!o.calm) {
      at(.42, () => { S?.glint(1); x.pads.push(S?.pad([73.42, 146.83], 9, .13, 3, 420)); }); for (let i = 0; i < 26; i++) at(1.05 + 1.8 * Math.pow(i / 26, .72), () => S?.glint(.2 + i / 40)); at(3, () => { S?.rush(); x.pads.push(S?.pad([73.42, 110, 146.83, 174.61], 5.4, .30, 2.4, 1500)); }); at(6.05, () => x.pads.push(S?.pad([36.71, 73.42, 87.31], 5.6, .34, .7, 700)));
      for (const b of F.T_BEATS) at(b, () => { S?.beat(); A.buzz(); }); at(F.T_CLOSE, () => { S?.rise(F.T_BLACK - F.T_CLOSE); }); at(F.T_BLACK, () => { for (const p of x.pads) p?.stop(.02); });
      at(F.T_FLASH - .12, () => { tia?.start(); goo.start(); }); at(F.T_FLASH, () => { A.link = 'home'; A.go('now'); $('.now').classList.add('fresh'); $('#hello').textContent = ''; const h = H(); tia?.pop(W() / 2, h * .40, Math.min(W() * .34, h * .175)); S?.light(); });
      [[.35, 587.33, 0], [.80, 739.99, 1], [1.20, 880, 4], [1.62, 1174.66, 3], [2.05, 1318.5, 2]].forEach(([d, f, c]) => at(F.T_FLASH + d, () => { tia?.splash(F.COL[c]); S?.note(f, .13); }));
      at(14.25, () => { A.sit('now'); goo.set('fd', { x: W() / 2, y: H() * .40, w: 54, h: 54, r: 27, a: .9, tint: [.62, .72, 1], from: { x: W() / 2, y: H() * .40 }, stiff: 90, damp: 12 }); }); at(14.72, () => { const s = goo.get('fd'); if (s) { goo.set('fd', { x: W() / 2, y: H() * .985 - W() * .76 + 16, w: 46, h: 62, r: 23, a: .9, tint: [.62, .72, 1], stiff: 120, damp: 9 }); } });
      at(F.T_DROP, () => { S?.drop(); tia?.ripple(); const y = H() * .985 - W() * .76 + 16; goo.poke(W() / 2, y, 1.4); const sc = phone.getBoundingClientRect().width / phone.offsetWidth || 1, pb = phone.getBoundingClientRect(); [...document.querySelectorAll('.now .limb .round')].forEach((b, i) => { const r = b.getBoundingClientRect(); goo.set(i ? 'fr' : 'fl', { x: (r.left + r.width / 2 - pb.left) / sc, y: (r.top + r.height / 2 - pb.top) / sc, w: 58, h: 58, r: 29, a: .4, tint: [.62, .72, 1], from: 'fd', split: true, stiff: 80, damp: 11 }); }); goo.drop('fd', { x: W() / 2, y }); });
      at(15.85, () => { $('.now')?.classList.remove('fresh'); for (const k of ['fl', 'fr']) goo.drop(k); for (const e of document.querySelectorAll('.now #slot,.now .after,.now .side')) { e.style.opacity = 0; setTimeout(() => { e.style.opacity = ''; }, 1300); } });
      at(F.T_SAY, () => { x.done = true; cv.hidden = true; ok(); });
    } else { at(1.5, () => { tia?.start(); goo.start(); A.link = how === 'none' ? 'alone' : 'home'; A.go('now'); $('#hello').textContent = ''; $('.now').classList.add('fresh'); tia?.jump(); cv.classList.add('bye'); }); at(3, () => { $('.now')?.classList.remove('fresh'); x.done = true; cv.hidden = true; cv.classList.remove('bye'); ok(); }); }
    ev.sort((a, b) => a[0] - b[0]);
    cv.hidden = false; cv.classList.remove('bye'); film ??= window.createFilm(cv); if (!film) { cv.hidden = true; return ok(); } film.resize(); tia?.stop(); goo.stop(); x.last = performance.now(); x.no = no;
    const step = now => {
      if (on !== x) return no('cut'); if (x.done) return; x.raf = requestAnimationFrame(step); const dt = Math.min(window.__slow ? .35 : .05, (now - x.last) / 1000); x.last = now; x.t += dt; if (window.__film != null) { film.draw(window.__film, x.t); return; }
      if (!found && x.t >= tf) { found = true; note(''); lanes({ phone: 'Found your Mac. Proves it’s your phone', home: 'Answered, and checked the key' }); } if (!awake && x.t >= tw) { awake = true; note(''); lanes({ phone: 'Has your day, and what you missed', home: 'She’s up' }); }
      const p = x.T; x.T += dt * (o.calm ? 1 : x.hurry && awake ? (x.T < F.T_CLOSE ? 3.4 : x.T > F.T_FLASH + .4 ? 1.7 : 1.15) : 1);
      if (!o.calm) { if (!found && x.T > F.T_FOUND) { x.T = F.T_FOUND; x.held += dt; if (Math.random() < dt * 3.2) S?.glint(.3); if (x.held > .9) note('Looking for home'); if (x.held > (how === 'none' ? 4.2 : 9)) return lost(); } else if (!awake && x.T > F.T_WAKE) { x.T -= 1; x.held += 1; if (x.held > 1.5) note('Waking up'); } }
      for (const [T, f] of ev) if ((T > p || (p === 0 && T === 0)) && T <= x.T) { f(); if (on !== x) return; } film.draw(o.calm ? Math.min(1.02, .3 + x.T * .4) : x.T, x.t, { steady: o.calm });
    };
    /* nobody home: no flash and no fanfare. She comes up grey, on the phone's own model, and says so */
    const lost = () => { x.done = true; cancelAnimationFrame(x.raf); for (const q of x.pads) q?.stop(.6); note(''); A.link = 'alone'; A.go('now'); $('#hello').textContent = ''; $('.now').classList.add('fresh'); tia?.start(); goo.start(); cv.classList.add('bye'); setTimeout(() => { if (on === x) { $('.now')?.classList.remove('fresh'); cv.hidden = true; cv.classList.remove('bye'); ok(); } }, 1700); };
    x.raf = requestAnimationFrame(step);
  });
}
cv.addEventListener('pointerup', e => { e.stopPropagation(); if (on) { on.hurry = true; } });
M.first = ['First Light', 'Seventeen seconds, and it tells the truth. The first star is your Mac. The thread is the connection. The heartbeat is her waking up. If a step is slow, the film waits there. If your Mac can’t be reached, she comes up pale and says so. Tap to hurry her.', 'three heartbeats, then nothing, then one soft thud.', async id => {
  $('#extras').hidden = false; A.link = 'home'; await wait(140, id); lanes({ phone: 'Looks for your Mac', home: '' }); await roll(id, { calm: A.isCalm || still.matches }); if (A.link === 'home') { await words2('Welcome back, boss. One thing needs your yes.', id); lanes({ phone: 'Connected', home: 'She’s all here' }); } else { await words2('No signal, boss. I’m slower on my own, but I’ve got your day.', id); lanes({ phone: 'Everything, using Apple’s model on the phone. Keeps looking for home' }); } on?.snd?.end(1.6); on = null;
}];

/* ── the Roundtable ── */
M.table = ['Round the table', 'The middle drop is the table. Tap who you want in and they melt into it, then sit down. Everyone becomes a bead on the composer’s edge. Touch a bead for their settings, and the dots for the whole room. Leave a setting open, touch another bead, and it moves across to them. Send with the box empty and they’ll talk.', 'a bead for each person you seat, and a low one when they all sit down.', async () => { A.go('world', 'interact'); if (A.studio.S.phase !== 'choose') A.studio.choose(); await 0; A.studio.click('p:table'); }];
M.telltable = ['Tell her the table', 'A full table has 46 settings and 27 tool switches. The quickest way through all of it is to say it. She seats them and moves the settings while you’re talking, reads you the price, and waits.', 'a bead for each seat and setting she touches.', async id => {
  const s = A.studio; s.reset('interact'); A.go('world', 'interact'); s.headroom(116); const h = $('.world .heard'); $('.world .ask').style.visibility = 'hidden'; const more = (t, ms) => words(h.lastElementChild.appendChild(document.createElement('span')), t, id, ms), fresh = cls => { h.innerHTML = ''; return say(h, cls); }, listen = () => { tia?.state('listening'); tia?.hot(1); talkLevel(1); }, quiet = () => { talkLevel(0); tia?.hot(0); };
  await wait(500, id); listen(); lanes({ phone: 'Turns your words into seats and settings as you say them' }); fresh('you'); await more('Get Claude, ', 130); s.click('p:table'); await wait(260, id); s.click('p:anthropic'); await wait(330, id); await more('GPT ', 130); s.click('p:openai'); await wait(330, id); await more('and Gemini round the table. ', 110); s.click('p:gemini'); await wait(520, id); s.click('sit'); await wait(900, id);
  fresh('you'); await more('Devil’s advocate, ', 130); s.click('rim:room'); await wait(420, id); s.set('preset', 'Devil\'s advocate'); await wait(420, id); await more('two turns each, ', 120); s.set('turns', 2); await wait(420, id); await more('hard stop at a dollar. ', 120); s.click('mode:Hard Stop'); await wait(520, id); await more('Claude thinks hard. ', 120); s.click('rim:anthropic'); await wait(420, id); s.set('effort', 'Extra'); await wait(560, id); await more('Gemini can search.', 120); s.click('rim:gemini'); await wait(420, id); s.set('tools', ['Google Search']); await wait(620, id); quiet(); s.click('rim:gemini'); await wait(260, id);
  fresh('you'); await more('Ask them what goes wrong with a café in a lighthouse.', 60); await s.type(window.SAMPLES.ask, id, 9); tia?.state('speaking'); talkLevel(1); lanes({ phone: 'Three seats, five settings, one question', home: 'Priced every turn from LocAI’s own table' }); await words(fresh('hers'), `Three of them, two turns each. About ${s.cost()}, and nothing past a dollar. Say go.`, id, 80); talkLevel(0); await wait(600, id); listen(); await words(fresh('you'), 'Go', id, 200); quiet(); s.headroom(0); h.innerHTML = ''; s.send();
}];

/* ── one pair of ears ── */
M.ears = ['One pair of ears', 'Your iPhone is already the Mac’s microphone at your desk, and that stays untouched. The phone app only opens its own microphone while you’re talking in it, and it asks first if the Mac is using this iPhone to listen.', 'nothing. That’s the point.', async id => {
  A.link = 'home'; A.go('talk'); const c = $('#cap'); mood('rest', 'Your Mac has the mic', 'through this iPhone'); lanes({ home: 'Already listening, with this iPhone as its microphone', phone: 'Its own microphone stays shut' }); await wait(500, id); await words(say(c), 'I’m already hearing you through your Mac, boss. Want to talk here instead?', id, 70); c.insertAdjacentHTML('beforeend', `<div class="mics"><button class="act" id="nx">${ic('phone', '')}Talk here instead</button><button class="quiet" data-go="now">Leave it with the Mac</button></div>`); await tap($('#nx'), id);
  c.innerHTML = ''; mood('listening', 'Listening', 'on this iPhone'); lanes({ home: 'Stops listening. Its microphone choice doesn’t change', phone: 'Opens the microphone, for this talk only' }); talkLevel(1); await words(say(c, 'you'), 'What time’s the airport on Friday?', id, 130); talkLevel(0); await wait(300, id); mood('processing', 'Thinking', 'Qwen, on your Mac'); lanes({ home: 'Works it out, and ignores its own microphone', phone: 'Sent what you said' }); await wait(900, id); mood('speaking', 'Speaking', 'here, where she’s listening'); talkLevel(1); await words(say(c), 'Leave the house at five, boss.', id); talkLevel(0); await wait(700, id);
  mood('rest', 'Back with the Mac', 'lock the phone and set it down'); chip(c, 'mic', 'This iPhone’s microphone is shut'); lanes({ home: 'Has the ears again, with the same microphone as before', phone: 'Let go of the microphone. Lock it, and it’s the Mac’s again' });
}];

for (const g of A.GROUPS) { if (g[0] === 'New this round') g[0] = 'Round two'; g[1] = g[1].filter(k => k !== 'brain'); }
A.GROUPS.unshift(['New this round', ['first', 'table', 'telltable', 'gallery', 'find', 'brain', 'ears']]);
};
