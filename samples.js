/* Made-up words and pictures for the prototype. Nobody was asked anything; the prompts and people don't exist. */
window.SAMPLES = {
  ask: 'We’re opening a café in an old lighthouse. What goes wrong first?',
  table: {
    anthropic: ['The stairs. Everyone loves the view, and nobody can carry a tray up a hundred steps. Decide whether the kitchen or the tables go at the top before you decide anything else.', 'Gemini’s point outranks mine. If the second exit isn’t allowed, the stairs question answers itself: tables at the bottom.', 'Then we agree on the first call to make, and it isn’t to an architect.'],
    openai: ['Weather, then margins. It fills on clear days and empties on the rest, so your costs hold steady while your customers don’t. Plan on a hundred good days a year.', 'Agreed, permission first. I’d still keep the hundred days on the wall, because that number decides the rent you can say yes to.', 'Permission, water, rent. Sign nothing until the first two are in writing.'],
    gemini: ['Permission. Old lighthouses are often protected, so a vent or a second exit can take longer than the building work. Ask before you sign.', 'Then the order is permission, water, stairs. Each one can end the project, and they get more expensive in that order.', 'I’d add one date to that list: when the answer is due.'],
    xai: ['The romance. You’ll spend year one as a wedding venue that happens to sell coffee. That might be the better business.', 'Fine, but ask about weddings on the same form. One permit, two businesses.', 'I’m still right about the weddings.'],
    deepseek: ['Water. A tower was built for one keeper, not sixty flushes an hour. Check the supply and the tank first.', 'Water sits behind permission, but only just. A tank is a building too.', 'No objection.'],
    kimi: ['The path. People arrive in the dark and the wind. Light the walk before you pick the cups.', 'The path is part of the permission as well. Ask who owns it.', 'Walk it at night, once, before you sign.'],
    zai: ['Staff. The last bus leaves before you close. Solve how people get home and you’ve solved hiring.', 'Staffing comes fourth, then. I can live with fourth.', 'Agreed.'],
    alibaba: ['Salt air. It eats machines. Budget to replace the espresso machine in three years, not ten.', 'I’d put salt under rent. It’s a running cost, not a reason to stop.', 'Agreed.'],
  },
  sum: 'Ask permission first, boss, then check the water, then worry about the stairs. Nobody argued with that order by the end. Grok still thinks you’re opening a wedding venue.',
  brief: { ask: 'Find out what permission an old lighthouse needs before it can become a café, and who to ask.', right: ['It names the office that decides', 'It says how long an answer usually takes', 'It lists what a second exit would need'], open: 'Grok: should weddings go on the same form?' },
  /* kind of scene, how old in days, prompt, who, which model, settings, shape, a clip's length if it's a clip */
  scenes: ['lighthouse', 'boat', 'canyon', 'city', 'forest', 'deep'],
};
(function () {
const X = 'xai', G = 'gemini', O = 'openai', Q = 'alibaba', Z = 'zai', I = 'grok-imagine-image-2.0', N = 'gemini-3.1-flash-image', P = 'gemini-3-pro-image', F = 'gpt-image-2.5-flare', S = 'gpt-image-2.5-sunburst', W = 'qwen-image-3.0', C = 'glm-image', V = 'grok-imagine-video-1.5', E = 'veo-3.1-generate-preview';
const L = [
  [0, 0, 'A lighthouse on a cold moon, first light', X, I, '9:16'], [0, 1, 'A small red sailboat, very late, evening sea', G, N, '3:2'], [0, 3, 'Rain on a neon street, one umbrella, seen from above the rooftops', X, I, '16:9'],
  [1, 2, 'Two suns over a canyon, long shadows', G, P, '16:9'], [1, 4, 'Pines in morning fog, no people', O, F, '1536x1024'], [1, 5, 'Something glowing far down in the sea', X, I, '3:4'], [1, 0, 'The same lighthouse, in daylight', X, I, '9:16', 0, 1], [1, 1, 'The sailboat turns into the wind', X, V, '16:9', 6],
  [4, 3, 'A city at two in the morning, seen from the water', O, S, '1536x864'], [4, 2, 'Red rock, thin air, one white bird', X, I, '4:3'], [4, 5, 'Jelly light', Q, W, '1328*1328'], [4, 4, 'A forest path that forgot where it was going', G, N, '3:2'],
  [9, 0, 'A ringed moon over a lighthouse, wide', G, P, '16:9'], [9, 1, 'Fishing boat, silver morning', O, F, '1024x1024'], [9, 3, 'Blue hour, wet asphalt, long lens', X, I, '3:4'], [9, 5, 'The trench opens', G, E, '16:9', 8], [9, 2, 'Dunes at dusk', Z, C, '1280x1280'],
  [15, 4, 'Birch trees, first snow', X, I, '2:3'], [15, 0, 'A keeper’s lamp in a storm', X, I, '1:1'], [15, 1, 'One boat, no wind', G, N, '4:3'], [15, 3, 'Tower lights in low cloud', O, S, '1024x1536'],
  [22, 5, 'Lanterns under the ice', X, I, '16:9'], [22, 2, 'Canyon at noon, heat haze', G, N, '3:2', 0, 1], [22, 4, 'Fog rolling down a hillside of firs', O, F, '1536x1024'],
  [31, 0, 'The lighthouse, from very far away', X, I, '16:9'], [31, 3, 'A quiet arcade after closing', X, I, '3:4'], [31, 1, 'Harbour, flat calm, pink', G, P, '16:9', 0, 1], [31, 5, 'Deep water, one light', Q, W, '1664*928'], [31, 2, 'Mesa and two moons', X, I, '1:1'],
  [40, 4, 'The trees lean in', X, V, '9:16', 6], [40, 1, 'Late again, white sail', X, I, '3:2'], [40, 0, 'A moon with a ring, like a coin on edge', G, N, '1:1'],
  [52, 3, 'Night market from a drone', O, F, '1536x1024'], [52, 2, 'Red planet postcard', X, I, '4:3'], [52, 5, 'A glass whale', X, I, '16:9'], [52, 4, 'Moss, macro, wet', G, N, '1:1'],
  [63, 0, 'Lighthouse study, four of four', X, I, '9:16'], [63, 1, 'Sail study in grey', O, S, '1024x1536'], [63, 3, 'City seen through a rainy window', X, I, '3:4'], [63, 2, 'A dry sea', G, P, '16:9'],
  [75, 5, 'Bioluminescence', X, I, '1:1'], [75, 4, 'Cabin light between trees', X, I, '3:2'], [75, 0, 'First try at the moon', X, 'grok-imagine-image', '1:1'],
];
window.SAMPLES.gallery = L.map(([ago, kind, prompt, p, m, ratio, clip, day], i) => ({ id: 's' + i, ago, seed: kind * 1000 + i + 3, kind, prompt, p, m, ratio, clip: clip || 0, day: day || 0, t: 2 + i * .7 }));
})();
