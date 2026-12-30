// What happens after each tap. Flows only talk to `ui`, so the tests can run every path without a screen.
import { PATTERNS as P } from './session.js';
import { byId } from './protocols.js';

export const MOMENTS = [
  { id: 'gym', icon: 'gym', label: 'I want to skip the gym', wide: true }, { id: 'work', icon: 'work', label: 'I want to skip work', wide: true },
  { id: 'anxious', icon: 'wave', label: 'Stressed or anxious' }, { id: 'overthinking', icon: 'loop', label: 'Overthinking' },
  { id: 'low', icon: 'low', label: 'Low or flat' }, { id: 'tired', icon: 'tired', label: 'Tired' },
  { id: 'sleep', icon: 'moon', label: 'Can’t sleep' }, { id: 'focus', icon: 'focus', label: 'Can’t focus' },
  { id: 'urge', icon: 'urge', label: 'Craving or scrolling' }, { id: 'quit', icon: 'stop', label: 'About to quit' },
  { id: 'angry', icon: 'angry', label: 'Angry' }, { id: 'big', icon: 'big', label: 'Big moment coming' },
  { id: 'good', icon: 'good', label: 'I feel good', wide: true },
];
const hey = (c, t) => c.me.name ? `${c.me.name}, ${t}` : t[0].toUpperCase() + t.slice(1);
const why = c => c.me.goal?.why || c.me.goal?.wish;
const pick = (list, seed) => list[Math.floor(seed * list.length) % list.length];
const words = (ui, c) => c.futures.length ? ui.future(pick(c.futures, c.seed)) : null;

// Breath holds, fast breathing and cold are not for everyone. A clear answer lasts 90 days, because health changes.
async function healthy(ui, c) {
  if (c.me.health === 'no') return false;
  if (c.me.health === 'ok' && c.now - c.me.healthAt < 90 * 864e5) return true;
  const a = await ui.ask('A quick health check first', [{ id: 'ok', label: 'None of these' }, { id: 'no', label: 'One of these, or not sure' }],
    { text: 'Heart or lung problems, high or low blood pressure, stroke or aneurysm, seizures, fainting, panic attacks, Raynaud’s, pregnancy or breastfeeding, or regular medicine such as beta blockers.' });
  ui.set({ health: a, healthAt: c.now }); return a === 'ok';
}
const instead = ui => ui.say('Then this one is not for you', 'Ask a doctor before trying it. Slow breathing with no holds is a good swap, so here is that.', 'Start');

async function fiveStart(ui, c, what = 'Do the smallest version', button = 'I am done') {
  const full = await ui.timer({ title: 'Five minutes. That is the whole deal.', text: what, seconds: 300, mine: why(c), button });
  return ui.ask(full ? 'Five minutes done' : 'You started', [{ id: 'more', label: 'Keep going' }, { id: 'stop', label: 'Stop here', hint: 'This still counts' }], { text: 'Now it is a real choice, and both are fine.' });
}
async function planNext(ui, c, text = 'Pick a time and a place for the next one.') {
  const when = await ui.write('When is the next one?', { text, placeholder: 'Tomorrow, 6 pm, the usual gym', optional: true });
  if (when) ui.set({ workout: { text: when, at: c.now } });
  return when;
}

async function gym(ui, c) {
  const body = await ui.ask('First, is your body OK?', [
    { id: 'fine', label: 'I am fine, I just don’t want to' }, { id: 'sleep', label: 'I barely slept' }, { id: 'sniffle', label: 'Runny nose or mild sore throat' },
    { id: 'sick', label: 'Fever, chesty cough, bad stomach or aching all over' }, { id: 'hurt', label: 'Injury or sharp pain' }, { id: 'worn', label: 'Worn out or run down' }, { id: 'planned', label: 'It is my rest day' },
    { id: 'alarm', label: 'Chest pain, fainting or can’t breathe', cls: 'red' }]);
  if (body === 'alarm') { await ui.medical(); return { tool: 'check', quiet: true }; }
  if (body === 'planned') { await ui.say('Then rest is the plan', 'Resting on a rest day is not skipping. Enjoy it.', 'Good'); return { tool: 'check', showed: 'rest' }; }
  if (body === 'worn') { await ui.say('Then rest today', 'Being worn out is a reason to rest. No pass needed.', 'OK', { note: 'Like this for two weeks or more? Tell a doctor.' }); return { tool: 'check', showed: 'rest' }; }
  if (body === 'sick' || body === 'hurt') {
    await ui.say('Today is a rest day', body === 'sick' ? 'Training through this makes it last longer. Rest until you are well, then build back up over a week or two.' : 'Leave the sore part alone today. Sharp pain, or pain that is not easing, is worth getting checked.', 'OK', { note: 'This does not count as skipping.' });
    return { tool: 'check', showed: 'rest' };
  }
  if (body === 'sniffle') {
    const a = await ui.ask('Go lighter today', [{ id: 'walk', label: 'Ten-minute walk' }, { id: 'rest', label: 'Rest instead' }], { text: 'Half the effort, and away from other people if it could be catching. Stop if you feel worse.' });
    if (a === 'walk') return walk(ui, c);
    return { tool: 'check', showed: 'rest' };
  }
  if (body === 'sleep') {
    const a = await ui.ask('A bad night changes the plan', [{ id: 'rest', label: 'Deep rest, then decide', hint: '10 minutes lying down' }, { id: 'light', label: 'Go, but light and short', hint: '20 minutes, easy weights' }, { id: 'move', label: 'Move it to tomorrow' }], { text: 'Too tired to drive safely? Do not drive.' });
    if (a === 'rest') { await rest(ui, c); const b = await ui.ask('And now?', [{ id: 'go', label: 'I will go, light' }, { id: 'move', label: 'Move it to tomorrow' }]); if (b === 'go') return threeMoves(ui, c); await planNext(ui, c); return { tool: 'rest', showed: 'rest' }; }
    if (a === 'light') return threeMoves(ui, c);
    await planNext(ui, c); return { tool: 'check', showed: 'rest' };
  }
  const block = await ui.ask('So what is really in the way?', [
    { id: 'tired', label: 'I feel lazy or flat' }, { id: 'time', label: 'Not enough time' }, { id: 'bored', label: 'It is boring' }, { id: 'nervous', label: 'Nervous about going' }, { id: 'comfy', label: 'Too comfortable' },
    c.passes > 0 && { id: 'pass', label: 'I need a real day off', hint: `Use a rest pass, ${c.passes} left this week` }]);
  if (block === 'pass') {
    const sure = await ui.ask('Take the day off?', [{ id: 'yes', label: 'Yes, use a pass' }, { id: 'no', label: 'No, get me going' }], { text: 'You get two a week and never have to explain. Rest counts.' });
    if (sure === 'yes') { ui.keep('log', { moment: 'pass', tool: 'pass' }); await planNext(ui, c); return { tool: 'pass', showed: 'rest', quiet: true }; }
  }
  await ui.breathe({ title: 'Three breaths. Let the urge to skip pass.', pattern: P.sigh, seconds: 30, after: 'Skip ahead' });
  await words(ui, c);
  const line = {
    tired: 'You do not need to feel ready. Energy usually turns up a few minutes after you start.', time: 'Then the short version is today’s version. Three moves done well beat an hour of drifting.',
    bored: 'You are picturing the warm-up. Picture the last ten minutes, and the walk out.', nervous: 'Most people there are thinking about their own set. Headphones in, one corner, three moves.',
    comfy: 'The sofa will still be there in an hour, and it will feel better.', pass: 'Save it, then. Small version today.',
  }[block];
  const size = await ui.ask(hey(c, 'shoes on.'), [{ id: 'five', label: 'Five-minute start' }, { id: 'short', label: 'Three moves, about 20 minutes' }, { id: 'full', label: 'The full session' }, { id: 'no', label: 'Still not going', cls: 'quiet' }], { text: line, mine: why(c) });
  if (size === 'no') {
    await ui.say('Fair enough', 'One missed day hardly matters. Want to pick the next one?', 'Pick it'); await planNext(ui, c); return { tool: 'twice' };
  }
  if (size === 'short') return threeMoves(ui, c);
  if (size === 'full') { await ui.steps('Go', ['Shoes on. Bag, water, keys.', 'Leave the house within two minutes.', 'First set light. Then see how you feel.', 'Your sets and rest timer are in Cutline.'], 'I am on my way'); return { tool: 'gym', showed: 'gym', proof: 'I went to the gym when I wanted to skip it.' }; }
  const next = await fiveStart(ui, c, 'Shoes on, bag packed, out of the door. At home? Stairs, squats or a walk round the block.', 'I am going');
  if (next === 'more') await ui.say('Look at that', 'Go on, then. Close this and enjoy it.', 'Going');
  return { tool: 'five', showed: 'gym', proof: 'I got moving when I wanted to skip the gym.' };
}
async function threeMoves(ui) {
  await ui.steps('Three moves, that is all', ['A push: dumbbell or machine press.', 'A pull: row or pulldown.', 'Legs: goblet squat or leg press.', 'Warm up light, then 3 sets each. Swap between moves instead of waiting.'], 'Start the clock', { note: 'No gym? Push-ups, a backpack row and squats.' });
  await ui.timer({ title: 'Three moves, done well', text: 'Stop when the time is up. This is a full win.', seconds: 1200, button: 'Finished' });
  return { tool: 'short', showed: 'gym', proof: 'I did the short session: three moves.' };
}

async function work(ui, c) {
  const a = await ui.ask('What is true right now?', [
    { id: 'avoid', label: 'There is something I don’t want to face' }, { id: 'meh', label: 'I just can’t be bothered' }, { id: 'sick', label: 'I am properly ill' }, { id: 'sleepy', label: 'Too tired to drive or work safely' },
    { id: 'burnt', label: 'I have felt like this for weeks' }, { id: 'unsafe', label: 'Work does not feel safe', hint: 'Bullying, threats or danger' }]);
  if (a === 'sick') { await ui.steps('Then stay home', ['Send a short, honest message to work now.', 'Rest. Nothing else is planned today.', 'Not better in a few days, or getting worse? See a doctor.'], 'OK'); return { tool: 'check', showed: 'rest' }; }
  if (a === 'sleepy') { await ui.steps('Do not drive like this', ['Ask for a late start, a lighter day or the day off.', 'Need to get there? Take a ride.', 'Protect tonight’s sleep.'], 'OK'); return { tool: 'check', showed: 'rest' }; }
  if (a === 'burnt' || a === 'unsafe') {
    await ui.steps(a === 'burnt' ? 'That is a warning sign, not laziness' : 'That is not something to push through', a === 'burnt'
      ? ['Pick one person to tell this week: your manager, a doctor or someone you trust.', 'Book real time off, even one day.', 'Feeling low most of every day for two weeks? See a doctor.'] 
      : ['In danger right now? Leave first, then call emergency services.', 'Tell someone you trust today.', 'Write down what happened, with dates.', 'Look up who handles this at work, or your local labour office.'], 'OK');
    const b = await ui.ask('What would help today?', [{ id: 'reach', label: 'Message someone now' }, a === 'burnt' ? { id: 'small', label: 'Get through today in small pieces' } : { id: 'danger', label: 'I am in danger now', cls: 'red' }, { id: 'done', label: 'That is enough for now' }]);
    if (b === 'danger') { await ui.person('danger'); return { tool: 'check', quiet: true }; }
    if (b === 'reach') return reach(ui, c, true); if (b === 'done') return { tool: 'check' };
  }
  if (a === 'meh') await ui.breathe({ title: 'Three breaths first', pattern: P.sigh, seconds: 30, after: 'Skip ahead' });
  const task = await ui.write(a === 'avoid' ? 'What are you avoiding?' : 'What is the first thing waiting for you?', { placeholder: 'That phone call' });
  const feel = await ui.ask('How does it make you feel?', ['Nervous', 'Bored', 'Behind', 'Annoyed', 'Not good enough', 'Overwhelmed'].map(x => ({ id: x, label: x })));
  const good = await ui.write('What gets better once it is done?', { placeholder: 'It stops following me around', optional: true });
  const bit = await ui.write('What is one small piece of it?', { text: 'Something you could do in five minutes.', placeholder: 'Find the number and write two lines' });
  await words(ui, c);
  await ui.say(hey(c, 'here is the plan'), [`It makes you feel ${feel.toLowerCase()}. That is allowed, and you can still do this:`], 'Start five minutes', { mine: bit, note: good && `After: ${good}` });
  const next = await fiveStart(ui, c, bit);
  if (next === 'more') { await ui.timer({ title: task, text: 'One thing. Phone away.', seconds: 1500, button: 'Finished' }); }
  return { tool: 'five', showed: 'work', proof: `I started on “${task}” when I wanted to skip work.` };
}

async function anxious(ui, c) {
  const how = await ui.ask('Which would help?', [{ id: 'breathe', label: 'Breathe with me' }, { id: 'wave', label: 'Not breathing, something else', hint: 'Better if this is panic' }, { id: 'alarm', label: 'Chest pain, fainting or can’t breathe', cls: 'red' }]);
  if (how === 'alarm') { await ui.medical(); return { tool: 'check', quiet: true }; }
  if (how === 'wave') await wave(ui); else { await ui.breathe({ title: 'Three big breaths. Follow the light.', pattern: P.sigh, seconds: 30, after: 'Skip ahead' }); await ui.breathe({ title: 'Now easy', pattern: P.easy, seconds: 60, after: 'Skip ahead' }); }
  const a = await ui.ask('How is it now?', [{ id: 'ok', label: 'A bit calmer' }, { id: 'same', label: 'About the same' }, { id: 'thing', label: 'One thing keeps bothering me' }, { id: 'bad', label: 'Worse, or I can’t cope', cls: 'red' }]);
  if (a === 'bad') { await ui.person(); await wave(ui); return { tool: 'wave' }; }
  if (a === 'thing') return overthinking(ui, c);
  if (a === 'same') { if (how === 'wave') { await muscle(ui); return { tool: 'muscle' }; } await wave(ui); return { tool: 'wave' }; }
  const next = await ui.write(c.me.name ? `What does ${c.me.name} need to do next?` : 'What do you need to do next?', { text: 'Answer like you are talking to a friend. One small thing.', placeholder: 'Drink some water, then send the email', optional: true });
  if (next) await ui.say('Good. Do that.', 'Just that. The rest can wait its turn.', 'OK', { mine: next });
  return { tool: how === 'wave' ? 'wave' : 'sigh' };
}
async function wave(ui) {
  await ui.guide({ title: 'It rises, it peaks, it passes', lines: [[12, 'Eyes open. Both feet flat on the floor.'], [20, 'Find three things that are blue. Then three that are round.'], [18, 'What is the farthest sound you can hear?'], [18, 'Touch something near you. Is it warm or cool? Smooth or rough?'], [25, 'If there is a tap close by, run cool water over your hands.'], [20, 'This is a wave. Your body knows how to come down from it.'], [20, 'Press your feet into the floor. You are here.'], [12, 'Look around the room once more, slowly.']], button: 'Skip ahead' });
  return { tool: 'wave' };
}
async function muscle(ui) {
  const parts = [['Make fists with both hands.', 'Let them fall open.'], ['Pull your forearms in and tighten your arms.', 'Let them drop.'], ['Lift your shoulders to your ears.', 'Drop them.'], ['Scrunch up your whole face.', 'Smooth it out.'], ['Tighten your belly.', 'Soften it.'], ['Press your legs together and tighten your thighs.', 'Let them go heavy.'], ['Pull your toes toward you.', 'Let them go.']];
  await ui.guide({ title: 'Tense, then let go', lines: [[8, 'Half strength is enough. Skip anything that hurts.'], ...parts.flatMap(([a, b]) => [[7, a], [16, `${b} Notice the difference.`]]), [20, 'Check once from head to toe. Anything still holding? Let that go too.']], button: 'Skip ahead' });
  return { tool: 'muscle' };
}
async function overthinking(ui, c) {
  const all = await ui.write('Get it all out', { text: 'Everything on your mind, one per line. Nobody else sees this.', placeholder: 'The meeting\nWhat he said\nRent', long: true });
  const list = all.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40);
  const mine = await ui.ask('Which one can you do something about today?', [...list.map((x, i) => ({ id: String(i), label: x })), { id: 'none', label: 'None of them, really' }]);
  if (mine === 'none') {
    await ui.say('Then leave them all for today', 'You can care about something without solving it tonight. Put the list down here.', 'Put it down', { note: 'Health, money or safety worries are different. Ask someone for help with those.' });
    await senses(ui); return { tool: 'worry' };
  }
  const next = await ui.write('What is the next step?', { text: 'Small enough to do in ten minutes.', placeholder: 'Ask for the date in writing' });
  const when = await ui.ask('When?', [{ id: 'now', label: 'Now' }, { id: 'later', label: 'Later today' }]);
  if (when === 'now') await ui.timer({ title: next, text: 'Only this. The other worries wait outside.', seconds: 600 }); else ui.set({ next: { text: next, at: c.now } });
  await ui.breathe({ title: 'Put the list away and breathe', pattern: P.easy, seconds: 40, after: 'Skip ahead' });
  return { tool: 'worry', proof: when === 'now' ? `I did something about “${list[+mine]}”.` : null };
}
async function low(ui, c) {
  const a = await ui.ask('What kind of low?', [{ id: 'flat', label: 'Flat, no spark' }, { id: 'sad', label: 'Sad or hurt' }, { id: 'lonely', label: 'Lonely' }, { id: 'after', label: 'Empty after something good' }, { id: 'scared', label: 'Someone is hurting or scaring me', cls: 'red' }, { id: 'unsafe', label: 'I might hurt myself, or I see no way out', cls: 'red' }], { text: 'No need to be positive here. Low most days for two weeks or more? That is worth a doctor’s visit, the same as a bad knee.' });
  if (a === 'scared') { await ui.person('danger'); return { tool: 'pause', quiet: true }; }
  if (a === 'unsafe') { await ui.person(); await ui.say('Only the next hour', 'Stay near other people if you can. Drink some water. Breathe. When this hour is over, do the next one.', 'OK'); return { tool: 'pause', quiet: true }; }
  if (a === 'lonely') return reach(ui, c);
  if (a === 'after') { await ui.say('A dip after a high is normal', 'It usually passes without a bigger thrill. If it lasts two weeks, or you have just had a baby, tell a doctor. Pick something plain: a walk, a real meal, an early night.', 'OK'); return walk(ui, c); }
  if (a === 'sad') {
    await ui.breathe({ pattern: P.easy, seconds: 60, title: 'Nothing to fix for a minute' });
    const b = await ui.ask('What would be kind right now?', [{ id: 'reach', label: 'Tell someone' }, { id: 'write', label: 'Write it down' }, { id: 'walk', label: 'Get outside' }, { id: 'loss', label: 'I lost someone, or something big' }]);
    if (b === 'loss') { await ui.say('I am sorry', 'There is nothing to fix or finish here. Eat something, drink some water, and let one person sit with you or call you today.', 'OK'); return reach(ui, c, true); }
    if (b === 'reach') return reach(ui, c, true); if (b === 'walk') return walk(ui, c);
    await ui.write('Say it how it is', { text: 'This is not saved anywhere.', long: true, optional: true, button: 'Let it go' });
    await ui.say('That was hard to say', 'You do not have to do anything with it today.', 'OK'); return { tool: 'name' };
  }
  const proof = c.proofs.length ? pick(c.proofs, c.seed) : null;
  if (proof) await ui.say('Remember this', 'From a better day.', 'Next', { mine: proof.text });
  return walk(ui, c);
}
async function tired(ui, c) {
  const a = await ui.ask('Can you lie down for ten minutes?', [{ id: 'yes', label: 'Yes' }, { id: 'long', label: 'Yes, for twenty' }, { id: 'no', label: 'No, I need to be awake' }]);
  if (a !== 'no') return rest(ui, c, a === 'long' ? 20 : 10);
  const b = await ui.ask('Pick a wake-up', [{ id: 'light', label: 'Light and a walk', hint: 'Best before evening' }, { id: 'cold', label: 'Cool shower', hint: 'Up to 3 minutes' }, { id: 'basics', label: 'Water and food first', hint: 'Have you eaten today?' }], { text: 'Too tired to drive safely? Do not drive.' });
  if (b === 'basics') { await ui.steps('Basics', ['A glass of water.', 'Something real to eat.', 'Two minutes by a window or outside.'], 'Done'); return { tool: 'walk' }; }
  return b === 'light' ? walk(ui, c) : cold(ui, c);
}
async function sleep(ui, c) {
  ui.dark(.55);
  const a = await ui.ask('Where are you at?', [{ id: 'busy', label: 'In bed, mind is busy' }, { id: 'woke', label: 'Woke up in the night' }, { id: 'long', label: 'Awake for ages', hint: 'About 20 minutes or more, or the first two did not help' }, { id: 'wired', label: 'Not in bed yet, wired' }]);
  if (a === 'busy') return walkbed(ui, c);
  if (a === 'woke') return eyes(ui);
  if (a === 'long') { await ui.steps('Get up for a bit', ['Leave the bed. Keep the lights low.', 'Do something dull: fold clothes, read something slow.', 'Go back only when your eyes are heavy.', 'Same wake-up time tomorrow.'], 'OK', { note: 'Weeks of this? A doctor can really help.' }); return { tool: 'walkbed', quiet: true }; }
  const note = await ui.write('Anything to remember for tomorrow?', { text: 'Leave it here so you do not have to hold it.', long: true, optional: true, button: 'Leave it here' });
  if (note) ui.set({ next: { text: note, at: c.now } });
  return rest(ui, c);
}
async function urge(ui) {
  const what = await ui.ask('What is pulling at you?', ['Scrolling', 'Junk food', 'Smoking or vaping', 'Buying something', 'Alcohol or drugs', 'Something else'].map(x => ({ id: x, label: x })));
  const risky = what === 'Alcohol or drugs', food = what === 'Junk food';
  if (risky) {
    const a = await ui.ask('Before we start', [{ id: 'start', label: 'Get through this one urge together', hint: 'About three minutes' }, { id: 'help', label: 'I want help with this' }],
      { text: 'If you drink or take something every day, stopping suddenly can be dangerous. A doctor can help you stop safely. Fever, confusion, a seizure, an uneven heartbeat or seeing things after stopping: call emergency services now.' });
    if (a === 'help') { await ui.person('drugs'); return { tool: 'surf', quiet: true }; }
  }
  if (food && await ui.ask('Have you eaten properly today?', [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No, or not sure' }]) === 'no') { await ui.say('Then eat', 'Have a real meal. That is the right move.', 'OK'); return { tool: 'check', quiet: true }; }
  const before = await ui.rate('How strong is it?', 'Barely there', 'Takes over');
  await ui.guide({ title: 'Three minutes. Just watch it.', lines: [[20, 'Say to yourself: this is an urge.'], [25, 'Find where it sits. Chest, jaw, stomach, hands?'], [30, 'Breathe normally. You are not fighting it, and you are not feeding it.'], [30, 'Is it growing, or fading? Either is fine.'], [25, 'Notice the edges of it. Is it moving?'], [25, 'It wants you to hurry. You do not have to.'], [25, 'Nearly there. You are still the one choosing.']], button: 'Skip ahead' });
  const after = await ui.rate('And now?', 'Barely there', 'Takes over');
  const a = await ui.ask(after < before ? `From ${before} to ${after}` : 'Still there, and you did not give in', [{ id: 'no', label: 'Leave it' }, { id: 'later', label: 'Later, on purpose' }, { id: 'again', label: 'Three more minutes' }, !risky && { id: 'yes', label: 'Have it, knowing that I chose it' }]);
  if (a === 'again') await ui.timer({ title: 'Change rooms if you can', text: 'Water, window, a few steps.', seconds: 180 });
  return { tool: 'surf', proof: a === 'no' && !risky && !food ? `I let an urge go by: ${what.toLowerCase()}.` : null };
}
async function quit(ui, c) {
  const a = await ui.ask('What does it feel like?', [{ id: 'hard', label: 'Just hard' }, { id: 'boring', label: 'Boring' }, { id: 'fail', label: 'Like I am no good at it' }, { id: 'pain', label: 'Sharp pain, dizzy or ill', cls: 'red' }, { id: 'alarm', label: 'Chest pain, fainting or can’t breathe', cls: 'red' }]);
  if (a === 'alarm') { await ui.medical(); return { tool: 'check', quiet: true }; }
  if (a === 'pain') { await ui.say('Then stop', 'Stopping is the right call here. Sit down, breathe, and get help if it does not ease.', 'OK'); return { tool: 'check', quiet: true }; }
  await words(ui, c);
  await ui.say(a === 'fail' ? 'Not yet. That is all it means.' : 'This is the part that counts', a === 'fail' ? 'Being bad at it is the stage right before being less bad at it.' : 'You picked this. Nobody is making you. The bit that feels like this is the bit that changes you.', 'One more small piece', { mine: why(c) });
  await ui.timer({ title: 'One more', text: 'One rep, one paragraph, one minute. Mind on the effort, not the finish.', seconds: 60, button: 'Did it' });
  const b = await ui.ask('And now?', [{ id: 'more', label: 'I can keep going' }, { id: 'stop', label: 'That is me done today' }]);
  return { tool: 'hard', showed: 'hard', proof: b === 'more' ? 'I wanted to quit and did not.' : 'I did one more before I stopped.' };
}
async function focus(ui) {
  const task = await ui.write('What is the one thing?', { placeholder: 'Write the listing' });
  const mins = await ui.ask('How long?', [{ id: '25', label: '25 minutes' }, { id: '45', label: '45 minutes' }, { id: '90', label: '90 minutes' }]);
  await ui.say('Phone out of reach', 'Put your phone where you can see the clock but cannot reach it. The first ten minutes will feel slow. That is the warm-up.', 'Ready');
  await ui.guide({ title: 'Eyes first', lines: [[10, 'Pick a small spot where you will be working.'], [30, 'Rest your eyes on it. Blink when you want.'], [5, 'Now start.']], button: 'Skip ahead' });
  const full = await ui.timer({ title: task, text: 'Only this.', seconds: +mins * 60, button: 'Finished' });
  await ui.say(full ? 'Block done' : 'Good work', 'Now ten minutes or more with no screen. Walk, stretch, look out of a window.', 'OK');
  return { tool: 'block', showed: 'work', proof: `I gave “${task}” my full attention.` };
}
async function angry(ui, c) {
  const a = await ui.ask('What is about to happen?', [{ id: 'say', label: 'I am about to say something I will regret' }, { id: 'burn', label: 'I am boiling' }, { id: 'jealous', label: 'I am jealous or hurt' }, { id: 'harm', label: 'Someone could get hurt', cls: 'red' }]);
  if (a === 'harm') { await ui.person('danger'); return { tool: 'pause', quiet: true }; }
  await ui.breathe({ title: 'Bring the heat down first', pattern: P.easy, seconds: 60, after: 'Skip ahead' });
  if (a === 'burn') { await ui.say('Cooling down beats burning it off', 'It sounds backwards, but in studies calming the body lowered anger, and running it off mostly did not. Give this three minutes.', 'OK'); await muscle(ui); return { tool: 'muscle', proof: 'I cooled down instead of blowing up.' }; }
  if (a === 'say') {
    await ui.timer({ title: 'Do nothing for five minutes', text: 'Do not send it. Do not say it. Holding on is the win.', seconds: 300 });
    await ui.write('What do you actually want from them?', { text: 'One plain sentence. Not saved.', optional: true, placeholder: 'I want to be asked first' }); return { tool: 'pause', proof: 'I waited instead of saying the thing.' };
  }
  const want = await ui.write('This feeling points to something you want. What is it?', { placeholder: 'To be taken seriously', optional: true });
  const out = await ui.ask('Put it somewhere useful', ['Workout', 'Clean something', 'Work task', 'Write it out'].map(x => ({ id: x, label: x })));
  await ui.timer({ title: out, text: 'Ten minutes. Put all of that feeling into this.', mine: want, seconds: 600 });
  return { tool: 'dark', proof: `I was jealous or hurt, and used it: ${out.toLowerCase()}.` };
}
async function big(ui, c) {
  const what = await ui.write('What is coming up?', { placeholder: 'Sales call at 3' });
  const a = await ui.ask('That buzz is fuel', [{ id: 'go', label: 'Three breaths' }, { id: 'alarm', label: 'Chest pain or tightness, fainting or can’t breathe', cls: 'red' }], { text: 'A fast heart and warm hands before something big are usually your body getting ready. It feels like nerves and works like energy.' });
  if (a === 'alarm') { await ui.medical(); return { tool: 'check', quiet: true }; }
  await ui.breathe({ pattern: P.sigh, seconds: 30 });
  await ui.guide({ title: 'Run it once in your head', lines: [[15, 'Eyes closed. See the place, through your own eyes.'], [20, 'Do your first three actions, at normal speed.'], [20, 'Something goes a little wrong. Watch yourself carry on.'], [10, 'See the end, only for a moment.'], [5, 'Open your eyes.']], button: 'Skip ahead' });
  const first = await ui.write('What is your very first move?', { placeholder: 'Smile, say their name' });
  await ui.say(hey(c, 'you are ready enough'), what, 'Go', { mine: first });
  return { tool: 'rehearse', proof: `I got ready for this instead of hiding from it: ${what}.` };
}
async function good(ui) {
  const what = await ui.write('What went well?', { text: 'Big or small. This is saved for a harder day.', placeholder: 'Trained at 6 am in the rain', long: true });
  const win = { text: what }; ui.keep('proof', win);
  const how = await ui.write('What did you do to make it happen?', { placeholder: 'Packed my bag the night before', optional: true });
  if (how) win.text += `\nHow: ${how}`;
  const a = await ui.ask('Leave something for a bad day?', [{ id: 'voice', label: 'Record my voice', hint: 'Plays when you want to skip or quit' }, { id: 'text', label: 'Write it' }, { id: 'no', label: 'Not now' }]);
  if (a === 'voice') { const r = await ui.record(); if (r) ui.keep('future', r); }
  if (a === 'text') { const t = await ui.write('Tell yourself what you will need to hear', { long: true, placeholder: 'You always feel better after. Go.' }); ui.keep('future', { text: t }); }
  while (!await ui.saveNow()) await ui.say('Not saved yet', 'Your phone may be out of space. Free some up, then try again.', 'Try again');
  await ui.say('Saved', 'It will be there when you need it.', 'Nice'); return { tool: 'proof', quiet: true };
}

// The manifesting part: want it, see it, name what gets in the way, plan for it, move.
async function goal(ui, c) {
  const g = c.me.goal ?? {};
  await ui.breathe({ title: 'Settle first', pattern: P.easy, seconds: 40, after: 'Skip ahead' });
  const wish = await ui.write('What do you want?', { text: 'One thing. Hard, but possible for you.', value: g.wish, placeholder: 'Run my own dealership by 2029' });
  const reason = await ui.write('Why does it matter?', { text: 'The app will show you this when you want to skip. Who else does it help?', value: g.why, placeholder: 'So my parents can stop working', long: true });
  await picture(ui);
  const obstacle = await ui.write('What in you usually gets in the way?', { text: 'Not other people. A habit, a feeling, an excuse.', value: g.obstacle, placeholder: 'I scroll when I feel behind' });
  const plan = await ui.write('When that shows up, I will...', { value: g.plan, placeholder: 'put the phone in the drawer and do five minutes' });
  const first = await ui.write('One thing today, five minutes or less', { placeholder: 'Message one owner and ask how they started' });
  ui.set({ goal: { wish, why: reason, obstacle, plan, at: c.now }, next: { text: first, at: c.now } });
  await ui.say('That is the deal', [deal(obstacle, plan), 'Wanting it is the start. The thing you do today is what moves it.'], 'Let’s go', { mine: wish, note: `Today: ${first}` });
  return { tool: 'manifest', showed: 'goal' };
}
const lower = t => t.replace(/[.!]+$/, '').replace(/^I(?: will|[’']ll| am going to|[’']m going to) /i, '').replace(/^([A-Z])(?=[a-z]|\s)/, (m, x, i, all) => /^I\b/.test(all) ? m : x.toLowerCase());
// Some people finish the sentence, others write a whole one. A whole one is left as it is.
const deal = (o, p) => { const t = lower(p); return `${o.replace(/[.!?]+$/, '')}? ${/^(I|when|if|then)\b/i.test(t) ? t[0].toUpperCase() + t.slice(1) : `Then I will ${t}`}.`; };
const picture = ui => ui.guide({ title: 'Now see it', lines: [[10, 'Close your eyes. It has happened.'], [15, 'Where are you? What do you see first?'], [15, 'Who is with you? How do you treat them?'], [12, 'What does your body feel like?'], [8, 'Keep that. Open your eyes.']], button: 'Skip ahead' });
async function daily(ui, c) {
  const g = c.me.goal; if (!g?.wish) return goal(ui, c);
  await ui.say('What you are working toward', g.why, 'Picture it', { mine: g.wish });
  await picture(ui);
  if (g.obstacle && g.plan) await ui.say('And when it gets in the way', deal(g.obstacle, g.plan), 'Yes');
  const first = await ui.write('One thing today, five minutes or less', { placeholder: 'The smallest real step' });
  ui.set({ next: { text: first, at: c.now } });
  const a = await ui.ask('Do it now?', [{ id: 'now', label: 'Yes, start the clock' }, { id: 'later', label: 'Later today' }], { mine: first });
  if (a === 'now') await ui.timer({ title: first, seconds: 300 });
  return { tool: 'manifest', showed: 'goal', proof: a === 'now' ? `I took a step toward my goal: ${first}` : null };
}

// Single exercises, also opened from the library.
const sighFlow = async ui => { const m = await ui.ask('How long?', [{ id: '30', label: 'Three breaths' }, { id: '120', label: 'Two minutes' }, { id: '300', label: 'Five minutes', hint: 'What the study used, once a day' }]); await ui.breathe({ pattern: P.sigh, seconds: +m }); return { tool: 'sigh' }; };
const long = async ui => { await ui.breathe({ pattern: P.long, seconds: 60 }); return { tool: 'long' }; };
const down = async ui => { await ui.breathe({ title: 'Walk a little first, then lie down', pattern: P.long, seconds: 300 }); return { tool: 'down' }; };
async function box(ui, c) {
  if (!await healthy(ui, c)) { await instead(ui); await ui.breathe({ pattern: P.easy, seconds: 120 }); return { tool: 'long' }; }
  const n = await ui.ask('How long is each side?', [{ id: '3', label: '3 seconds', hint: 'Start here' }, { id: '4', label: '4 seconds' }, { id: '6', label: '6 seconds', hint: 'If 4 feels easy' }]);
  await ui.breathe({ pattern: P.box(+n), seconds: 150 }); return { tool: 'box' };
}
async function fast(ui, c) {
  if (!await healthy(ui, c)) { await instead(ui); await ui.breathe({ pattern: P.easy, seconds: 120 }); return { tool: 'long' }; }
  const ok = await ui.ask('Lie down, away from water', [{ id: 'yes', label: 'I am lying down, and I feel fine' }, { id: 'no', label: 'I am upset, or driving or lifting soon' }], { text: 'Tingling is normal. Dizzy is not: stop and breathe normally.' });
  if (ok === 'no') { await ui.breathe({ title: 'Easy breaths instead', pattern: P.easy, seconds: 90 }); return { tool: 'long' }; }
  await ui.breathe({ title: '25 breaths', pattern: P.fast, seconds: 70 });
  await ui.guide({ title: 'Now settle', lines: [[15, 'Breathe out and pause, only while it is comfortable.'], [45, 'Breathe normally. Stay lying down for a minute.']] }); return { tool: 'fast' };
}
async function cold(ui, c) {
  if (!await healthy(ui, c)) { await ui.say('Leave the cold out', 'Ask a doctor first. Light and a short walk will wake you up too.', 'Do that'); return walk(ui, c); }
  const n = await ui.ask('How many walls?', [{ id: '1', label: 'One', hint: 'Just get in' }, { id: '2', label: 'Two' }, { id: '4', label: 'Four' }], { text: 'A wall is a moment when you badly want out, and stay.' });
  await ui.steps('Before you turn it cool', ['Start warm. New to this? Cool for the last 30 seconds only.', 'Breathe slowly. Never fast breathing or holds.', 'Dizzy, numb, or breathing you can’t control? That is not a wall. Get out.', 'Chest pain or fainting? Get out and get medical help now.'], 'Turning it cool');
  await ui.timer({ title: n === '1' ? 'One wall' : `${n} walls`, text: 'Steady breaths. Get out at your number.', seconds: 180, button: 'I am out' });
  return { tool: 'cold', showed: 'hard', proof: 'I stayed in the cold when I wanted out.' };
}
async function wide(ui) { await ui.guide({ title: 'Widen your view', lines: [[12, 'Look at the farthest thing you can see.'], [18, 'Keep your eyes there. Notice the ceiling, the floor, both sides.'], [20, 'Let your shoulders drop. Breathe out slowly.'], [10, 'Pick one thing to deal with next. Only one.']] }); return { tool: 'wide' }; }
async function senses(ui) { await ui.steps('Back to where you are', ['Sip some water. Notice the temperature.', 'Find one smell and one sound.', 'Name one thing you like about this place.', 'Do one small thing with your hands.'], 'Done'); return { tool: 'senses' }; }
async function light(ui, c) {
  const s = await ui.ask('What is the sky like?', [{ id: '7', label: 'Clear' }, { id: '15', label: 'Cloudy' }, { id: '30', label: 'Very grey' }, { id: '0', label: 'Still dark' }]);
  if (s === '0') { await ui.say('Lights on for now', 'Turn on the brightest lights you have, and go outside once the sun is up.', 'OK'); return { tool: 'light' }; }
  await ui.timer({ title: 'Outside, facing the light', text: 'Never look at the sun itself. Walk if you like.', seconds: +s * 60, mine: why(c) }); return { tool: 'light', showed: 'light' };
}
async function walk(ui) { await ui.timer({ title: 'Ten minutes outside', text: 'Five out, five back. Brisk enough to feel it.', seconds: 600, button: 'I am back' }); return { tool: 'walk', showed: 'walk', proof: 'I went for a walk.' }; }
async function rest(ui, c, mins = 10) {
  await ui.say('Lie down, eyes closed', 'You will hear one line at a time. If the voice is off, just drift. Falling asleep is fine.', 'Begin', { note: 'Set an alarm if you have to be somewhere.' });
  ui.dark(.6);
  const pass = k => [[20, k ? 'Once more through the body, slower.' : 'Feel where the bed or floor is holding you.'], [18, 'Breathe in. Let the breath out take its time.'], [16, 'Bring your attention to your right hand. Thumb, fingers, palm.'], [16, 'Right arm, heavy, from wrist to shoulder.'], [16, 'Left hand. Each finger, one after another.'], [16, 'Left arm, heavy.'], [18, 'Your forehead smooths out. Eyes soft behind the lids.'], [16, 'Jaw loose. Tongue resting.'], [18, 'Chest and ribs, moving on their own.'], [18, 'Belly soft. Nothing to hold in.'], [18, 'Hips and lower back, sinking.'], [16, 'Right leg, down to the toes.'], [16, 'Left leg, down to the toes.'], [24, 'The whole body at once. Quiet and heavy.'], [30, 'If a plan shows up, let it go past. Come back to the weight of your hands.'], [40, 'Nothing to do here.'], [40, 'Just the breath, going out slowly.']];
  const lines = Array.from({ length: mins / 10 }, (_, k) => pass(k)).flat(); if (mins === 20) lines.push([150, 'Nothing else to do. Rest here.'], [150, 'Let it all be quiet.']);
  lines.push([60, 'Stay as you are.'], [60, 'Still nothing to do.'], [40, 'Listen to the farthest sound you can hear.']);
  if (c.moment !== 'sleep') lines.push([15, 'Move your fingers and toes.'], [12, 'Open your eyes when you are ready.']);
  await ui.guide({ lines, dark: true, title: null, bell: c.moment === 'sleep' ? 0 : .45 }); return { tool: 'rest', quiet: c.moment === 'sleep' };
}
async function refocus(ui) {
  await ui.guide({ title: '13 minutes', lines: [[30, 'Sit up. Eyes closed. Breathe through your nose.'], [60, 'Rest your attention on the breath.'], [90, 'When it wanders, bring it back. That is one repetition.'], [120, 'Wandered again? Good. Bring it back.'], [120, 'Just the breath.'], [120, 'Back to the breath, without telling yourself off.'], [120, 'Stay with it.'], [90, 'A little longer.'], [30, 'Open your eyes.']] }); return { tool: 'refocus' };
}
async function walkbed(ui) {
  ui.dark(.6);
  await ui.guide({ title: null, dark: true, bell: 0, lines: [[15, 'Think of a walk you know by heart.'], [15, 'You are at the front door. Feel the handle.'], [20, 'Step out. Which way do you turn?'], [25, 'Slowly. What is on your left?'], [25, 'What is under your feet?'], [30, 'You come to the first corner. Look both ways.'], [30, 'Keep going. No hurry at all.'], [35, 'Pass the next thing you remember.'], [40, 'Slower now. Notice something you usually miss.'], [40, 'Keep walking.'], [45, 'And on.'], [40, 'Nowhere to be.']] });
  return { tool: 'walkbed', quiet: true };
}
async function eyes(ui) {
  ui.dark(.7);
  await ui.guide({ title: null, dark: true, bell: 0, lines: [[8, 'Keep your eyes closed the whole time.'], [10, 'Look slowly to the left.'], [10, 'And slowly to the right.'], [12, 'Draw a slow circle one way.'], [12, 'And the other way.'], [10, 'Let your gaze drop toward your nose.'], [15, 'One long breath out. Let go of where your body is.'], [10, 'Again. Slowly left.'], [10, 'Slowly right.'], [12, 'One circle.'], [12, 'And back.'], [20, 'Long breath out. Leave it there.']] });
  return { tool: 'eyes', quiet: true };
}
// `hard` is for when you are the one who needs someone, so the message asks for help instead of offering it.
async function reach(ui, c, hard = false) {
  const who = await ui.write('Who do you feel good around?', { text: 'Nobody comes to mind? Skip, and talk to someone whose job it is.', value: c.me.contact?.name, placeholder: 'A name', optional: true });
  if (!who) { await ui.person(); return { tool: 'reach', quiet: true }; }
  await ui.steps(`Message ${who}`, [hard ? 'Keep it short. “I am having a hard time. Can you call me today?” is plenty.' : 'Keep it short. “Thinking of you, how did it go?” is plenty.', !hard && 'Ask one real question.', 'Set a time to talk or meet if you can.'].filter(Boolean), 'I sent something', { note: 'This app never sends anything for you.' });
  return { tool: 'reach', showed: 'person' };
}
async function story(ui) {
  const cues = await ui.write('A time someone truly thanked or helped you', { text: 'A few words are enough: what was hard, who helped, how it felt after. Saved in Me, so you can use it again.', long: true });
  ui.keep('proof', { text: cues, private: true });                               // never shown as the headline on Now
  await ui.guide({ title: 'Go back there', lines: [[20, 'See their face.'], [25, 'What did they say or do?'], [25, 'Where do you feel it now?'], [30, 'Stay with that.']] }); return { tool: 'story' };
}
async function best(ui) {
  await ui.guide({ title: 'Five years from now', lines: [[15, 'It has gone as well as it really could, because you worked at it.'], [25, 'It is an ordinary morning. Where do you wake up?'], [30, 'What do you do first?'], [30, 'Who do you see today?'], [30, 'What are you good at now that you were not before?'], [25, 'What did you stop putting off?'], [10, 'Come back.']] });
  const one = await ui.write('One habit that person has', { placeholder: 'Reads before checking the phone' });
  await ui.say('Do a tiny piece of it today', 'Two minutes counts.', 'OK', { mine: one }); return { tool: 'best' };
}
const flip = async ui => { await ui.ask('Which extra are we flipping for?', ['Music', 'Podcast', 'Phone', 'Energy drink'].map(x => ({ id: x, label: x }))); await ui.flip(); return { tool: 'flip', quiet: true }; };
const four = async ui => { await ui.steps('Four moves', byId('four').how, 'Start the clock', { note: byId('four').care }); await ui.timer({ title: 'Whole body', text: 'Rest as long as you need between hard sets.', seconds: 2400, button: 'Finished' }); return { tool: 'four', showed: 'gym', proof: 'I trained my whole body.' }; };
const five = async (ui, c) => { const t = await ui.write('What are you starting?', { placeholder: 'The thing I keep moving to tomorrow' }); await fiveStart(ui, c, t); return { tool: 'five', showed: 'hard', proof: `I started: ${t}` }; };

const pause = async ui => { await ui.timer({ title: 'Do nothing for five minutes', text: 'Let the feeling be there. Leave yourself and everyone else alone. Holding on is the win.', seconds: 300 }); return { tool: 'pause' }; };

export const FLOWS = { gym, work, anxious, overthinking, low, tired, sleep, urge, quit, focus, angry, big, good, goal, daily, sigh: sighFlow, long, box, fast, cold, wide, senses, light, walk, rest, refocus, walkbed, eyes, wave, muscle, reach, story, best, flip, three: threeMoves, four, five, down, pause };

// Wraps a flow with the check afterwards, and writes down what helped.
export const wrap = (id, moment = id) => async (ui, ctx) => {
  const c = { ...ctx, moment }, r = await FLOWS[id](ui, c) ?? { tool: id };
  if (r.proof) ui.keep('proof', { text: r.proof, auto: true });
  // Kept before the question, so closing here still counts.
  const row = { moment, tool: r.tool, showed: r.showed ?? null, after: null }; ui.keep('log', row);
  if (!r.quiet) {
    const after = row.after = await ui.ask('How do you feel now?', [{ id: 'better', label: 'Better' }, { id: 'same', label: 'The same' }, { id: 'worse', label: 'Worse' }]);
    if (after === 'worse') { const x = await ui.ask('Thanks for being honest', [{ id: 'person', label: 'I want to talk to someone' }, { id: 'breathe', label: 'Sit and breathe for a minute' }, { id: 'done', label: 'I am all right' }, { id: 'alarm', label: 'Chest pain, fainting or can’t breathe', cls: 'red' }], { text: 'Not everything works every time.' }); if (x === 'alarm') await ui.medical(); if (x === 'person') await ui.person(); if (x === 'breathe') await ui.breathe({ pattern: P.easy, seconds: 60 }); }
  }
  return { ...r, after: row.after };
};
// A library entry without its own flow: read it one step at a time.
export const plain = p => async ui => { for (let i = 0; i < p.how.length; i++) await ui.say(p.how[i], null, i < p.how.length - 1 ? 'Next' : 'Done', { note: i === 0 ? p.care : null }); ui.keep('log', { moment: 'library', tool: p.id, showed: null, after: null }); return { tool: p.id, quiet: true }; };
