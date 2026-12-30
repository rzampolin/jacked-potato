/* Jacked Potato: the training plan.
   Pure data and one builder. No DOM. Loaded before logic.js and app.js. */
(function (root) {
  'use strict';

  // Session sizes. Plate colours follow the bumper-plate order lifters already know:
  // green < yellow < blue < red. w/h are the drawn plate's size on the week's bar.
  var SIZES = {
    snack: { id: 'snack', mins: 5,  xp: 50,  label: '5 min',  plate: 'steel',  w: 8,  h: 40 },
    s15:   { id: 's15',   mins: 15, xp: 100, label: '15 min', plate: 'green',  w: 13, h: 58 },
    s25:   { id: 's25',   mins: 25, xp: 150, label: '25 min', plate: 'yellow', w: 15, h: 70 },
    s40:   { id: 's40',   mins: 40, xp: 200, label: '40 min', plate: 'blue',   w: 17, h: 82 },
    s55:   { id: 's55',   mins: 55, xp: 250, label: '55 min', plate: 'red',    w: 19, h: 94 }
  };

  // Every movement is a ladder of versions, easiest first. The app remembers which rung you are on.
  var MOVES = {
    // ---------- strength
    squat: { rest: 90, w: true, tiers: [
      { n: 'Box squat to a bench', r: '8 to 10', bw: true, cue: 'Sit back until you tap the bench, then stand. Start with bodyweight, then hug one dumbbell.', note: 'The bench sets a depth your knee can trust.' },
      { n: 'Goblet squat, heels on plates', r: '8 to 10', cue: 'Dumbbell at your chest, heels on two small plates. Sit straight down between your heels.', note: 'Raised heels stand in for ankle range you have not built yet.' },
      { n: 'Goblet squat', r: '8 to 10', cue: 'Flat feet, dumbbell at your chest. Go as deep as you can with heels down and no knee pain.' },
      { n: 'Safety-bar or front squat', r: '6 to 8', cue: 'Chest tall, brace before each rep, same depth you own in the goblet squat.', note: 'Both keep your torso upright, which is easier on the lower back than a back squat.' }
    ] },
    hinge: { rest: 90, w: true, tiers: [
      { n: 'Glute bridge', r: '12 to 15', bw: true, cue: 'On your back, feet flat. Squeeze your glutes to lift your hips and hold 2 seconds at the top.', note: 'Teaches your hips to do the work your lower back has been doing.' },
      { n: 'Cable pull-through', r: '10 to 12', cue: 'Face away from a low cable, rope between your legs. Push your hips back, then stand tall and squeeze.' },
      { n: 'Dumbbell Romanian deadlift', r: '8 to 10', cue: 'Soft knees, hips back, slide the dumbbells down your thighs to mid-shin. Stop when your back wants to round.', note: 'You should feel hamstrings stretch, not your lower back strain.' },
      { n: 'Trap-bar deadlift, high handles', r: '6 to 8', cue: 'Stand inside the bar, hips back, chest proud. Push the floor away and stand up.', note: 'The trap bar keeps the load close to you, which spares the lower back.' }
    ] },
    single: { rest: 75, w: true, tiers: [
      { n: 'Step-up, low step', r: '8 each side', bw: true, cue: 'Whole foot on a 6-inch step. Stand up through the heel, then lower for 3 seconds.', note: 'The slow lowering is what rebuilds control around the knee.' },
      { n: 'Split squat, hand on the rack', r: '8 each side', bw: true, cue: 'Long stance, hold the rack for balance. Drop the back knee toward the floor and stand.' },
      { n: 'Reverse lunge', r: '8 each side', bw: true, cue: 'Step back, lower under control, push through the front heel to return.', note: 'Stepping back loads the knee more gently than stepping forward.' },
      { n: 'Rear-foot-elevated split squat', r: '6 to 8 each side', bw: true, cue: 'Back foot on a bench, front foot far enough forward that your shin stays close to vertical.' }
    ] },
    hamcurl: { rest: 60, w: true, tiers: [
      { n: 'Seated leg curl', r: '10 to 12', cue: 'Curl smoothly, pause 1 second, return over 3 seconds.', note: 'Strong hamstrings back up the ACL.' },
      { n: 'Single-leg seated curl', r: '8 to 10 each side', cue: 'One leg at a time, same slow return. Start with the weaker side and match it on the other.' }
    ] },
    legpress: { rest: 75, w: true, tiers: [
      { n: 'Leg press', r: '10 to 12', cue: 'Feet mid-platform, shoulder width. Lower until your hips start to tuck, press without snapping your knees straight.' }
    ] },
    calf: { rest: 45, w: true, tiers: [
      { n: 'Calf raise, slow lower', r: '12 to 15', cue: 'Rise fully, take 3 seconds down, and sit in the bottom stretch for a beat.', note: 'The bottom stretch doubles as ankle mobility work.' }
    ] },
    sled: { rest: 45, tiers: [
      { n: 'Backward sled drag', r: '20 steps', cue: 'Light sled, straps in hand. Walk backward with short steps and let your knees bend.', note: 'Works the quads through the knee with almost no impact. No sled? Walk backward on a treadmill at its slowest speed.' }
    ] },
    push: { rest: 90, w: true, tiers: [
      { n: 'Machine chest press', r: '10 to 12', cue: 'Shoulder blades pinned back against the pad. Press, then return slowly.' },
      { n: 'Incline push-up', r: '8 to 12', bw: true, cue: 'Hands on a bench or a bar set at hip height, body in one line. Lower the bar as it gets easy.' },
      { n: 'Dumbbell bench press', r: '8 to 10', cue: 'Feet planted, dumbbells over your elbows. Lower to chest level, press up and slightly in.' },
      { n: 'Barbell bench press', r: '6 to 8', cue: 'Eyes under the bar, shoulder blades squeezed. Touch your lower chest, press back over your shoulders.' }
    ] },
    row: { rest: 75, w: true, tiers: [
      { n: 'Seated cable row', r: '10 to 12', cue: 'Sit tall and stay tall. Pull the handle to your lower ribs, squeeze, return slowly.', note: 'If you lean back to move the weight, your lower back is doing the row. Go lighter.' },
      { n: 'Chest-supported dumbbell row', r: '10', cue: 'Chest on an incline bench. Pull your elbows toward your hips, pause, lower.', note: 'The bench takes your lower back out of it completely.' },
      { n: 'One-arm dumbbell row', r: '8 to 10 each side', cue: 'Hand and knee on a bench, flat back. Pull the dumbbell to your hip.' }
    ] },
    pulldown: { rest: 75, w: true, tiers: [
      { n: 'Lat pulldown', r: '10 to 12', cue: 'Slight lean back. Pull the bar to your collarbone by driving your elbows down.' },
      { n: 'Assisted pull-up', r: '6 to 8', assist: true, cue: 'Pick the assistance that gives you 6 clean reps. Full hang at the bottom, chin over at the top.' },
      { n: 'Slow-lowering pull-up', r: '3 to 5', bw: true, cue: 'Step up to the top position, then lower yourself for 5 seconds.' }
    ] },
    press: { rest: 75, w: true, tiers: [
      { n: 'Seated dumbbell press, back supported', r: '8 to 10', cue: 'Bench one notch below upright. Press up and slightly in, lower to ear height.' },
      { n: 'Landmine press', r: '8 each side', cue: 'Split stance. Press the bar up and forward and reach at the top.' },
      { n: 'Standing dumbbell press', r: '8', cue: 'Squeeze your glutes and keep your ribs down so your back does not arch as you press.' }
    ] },
    facepull: { rest: 45, w: true, tiers: [
      { n: 'Face pull', r: '12 to 15', cue: 'Rope at eye height. Pull toward your eyebrows with your thumbs pointing behind you.' }
    ] },
    curl: { rest: 45, w: true, tiers: [
      { n: 'Dumbbell curl', r: '10 to 12', cue: 'Elbows pinned to your sides, no swinging.' }
    ] },
    pushdown: { rest: 45, w: true, tiers: [
      { n: 'Triceps pushdown', r: '10 to 12', cue: 'Elbows stay at your ribs. Press down until your arms are straight.' }
    ] },
    carry: { rest: 60, w: true, tiers: [
      { n: 'Farmer carry', r: '30 to 40 steps', cue: 'A heavy dumbbell in each hand. Walk tall with short steps.', note: 'Carries build the trunk stiffness a cranky back needs.' }
    ] },
    core: { rest: 45, tiers: [
      { n: 'Dead bug', r: '6 each side', cue: 'On your back, lower back pressed into the floor. Reach the opposite arm and leg away slowly.' },
      { n: 'Forearm plank', r: '20 to 30 sec', cue: 'Elbows under shoulders, glutes tight. End the set when your hips sag.' },
      { n: 'Stability-ball rollout', r: '8', cue: 'Kneel on a pad, forearms on the ball. Roll out only as far as your back stays flat.' }
    ] },
    sidecore: { rest: 45, tiers: [
      { n: 'Pallof press', r: '10 each side', cue: 'Side-on to a cable at chest height. Press the handle straight out and do not let it turn you.' },
      { n: 'Side plank from the knees', r: '15 to 20 sec each side', cue: 'Elbow under shoulder, hips forward, one straight line from knees to head.' },
      { n: 'Side plank', r: '20 to 30 sec each side', cue: 'Feet stacked or staggered. Lift your hips and hold a straight line.' }
    ] },

    // ---------- warm-up and mobility
    catcow: { tiers: [
      { n: 'Cat-cow', r: '8 slow reps', cue: 'On hands and knees, round your whole spine up, then let it sink. Move one segment at a time.' }
    ] },
    birddog: { tiers: [
      { n: 'Bird dog', r: '6 each side', cue: 'On hands and knees, reach the opposite arm and leg long. Hold 5 seconds without letting your hips rock.', note: 'Trains your trunk to stay steady while your limbs move, which is what a sore back is missing.' }
    ] },
    hips90: { tiers: [
      { n: '90/90 hip switches, hands behind you', r: '6 each side', cue: 'Sit with both knees bent to 90 degrees and lean on your hands. Windshield-wipe your knees side to side.' },
      { n: '90/90 hip switches, hands off the floor', r: '6 each side', cue: 'Same switch with your arms held out in front. Sit as tall as you can on each side.' },
      { n: '90/90 with lift-offs', r: '5 each side', cue: 'In the 90/90, lift the back foot an inch off the floor for 3 seconds, then switch.' }
    ] },
    hipflexor: { tiers: [
      { n: 'Standing hip-flexor stretch', r: '30 sec each side', cue: 'Split stance. Tuck your tailbone, squeeze the back glute, and lean forward until the front of the back hip opens.', note: 'The standing version keeps weight off the knee.' },
      { n: 'Half-kneeling hip-flexor stretch', r: '40 sec each side', cue: 'Back knee on a thick pad, tailbone tucked, glute squeezed. Reach the same-side arm overhead.' },
      { n: 'Couch stretch', r: '45 sec each side', cue: 'Back shin up against a bench or wall, front foot planted. Start leaning forward and work toward upright over weeks.' }
    ] },
    hams: { tiers: [
      { n: 'Lying hamstring floss', r: '10 each side', cue: 'On your back, hold behind one thigh. Straighten the knee toward the ceiling, then bend it. Smooth, no bouncing.' },
      { n: 'Elephant walk', r: '10 each side', cue: 'Hands on a bench, hips high. Straighten one knee while the other bends, and alternate.' },
      { n: 'Single-leg toe-touch reach', r: '6 each side', cue: 'Balance on one leg with a soft knee. Hinge and reach both hands toward the floor, then stand tall.' }
    ] },
    ankle: { tiers: [
      { n: 'Knee-to-wall ankle rocks', r: '10 each side', cue: 'Toes a few inches from a wall. Drive your knee over your toes to touch the wall with your heel down.' },
      { n: 'Knee-to-wall with a pause', r: '8 each side', cue: 'Move the foot back until you can only just touch. Hold each touch for 3 seconds.' },
      { n: 'Loaded ankle stretch', r: '30 sec each side', cue: 'Front foot on a low step, dumbbell resting on that knee. Let the weight carry your knee past your toes.' }
    ] },
    squathold: { tiers: [
      { n: 'Supported deep squat hold', r: '30 sec', cue: 'Hold a rack, doorframe or counter. Sink as low as is comfortable with heels down, and breathe.', note: 'Use your arms as much as you need. Depth comes from weeks, not force.' },
      { n: 'Goblet squat pry', r: '40 sec', cue: 'Light kettlebell at your chest. Sit in the bottom and use your elbows to nudge your knees apart.' },
      { n: 'Free deep squat hold', r: '60 sec', cue: 'No support, heels down, chest up. Shift gently from side to side.' }
    ] },
    glute: { tiers: [
      { n: 'Lying figure-4 stretch', r: '30 sec each side', cue: 'On your back, ankle over the opposite knee. Pull the bottom leg toward your chest.' },
      { n: 'Seated figure-4 lean', r: '40 sec each side', cue: 'Sit on a bench, ankle over knee. Keep a long spine and lean your chest forward.' },
      { n: 'Pigeon on a bench', r: '45 sec each side', cue: 'Front shin across a bench at hip height, back leg long. Fold forward over the shin.' }
    ] },
    adductor: { tiers: [
      { n: 'Adductor rock-back', r: '8 each side', cue: 'On hands and knees with a pad, one leg straight out to the side. Rock your hips back toward your heel.' },
      { n: 'Supported Cossack squat', r: '5 each side', cue: 'Wide stance, hold a rack. Sit toward one heel while the other leg stays straight.' },
      { n: 'Cossack squat', r: '6 each side', cue: 'Same move with no support. Hold a light plate out front as a counterweight if it helps.' }
    ] },
    tspine: { tiers: [
      { n: 'Open book', r: '6 each side', cue: 'On your side, knees bent and stacked. Sweep the top arm open and let your chest follow your hand.' },
      { n: 'Thread the needle', r: '6 each side', cue: 'On hands and knees, slide one arm under your body, then reach it to the ceiling.' },
      { n: 'Bench T-spine extension', r: '8', cue: 'Kneel on a pad, elbows on a bench, hands behind your head. Sink your chest toward the floor.' }
    ] },
    wallslide: { tiers: [
      { n: 'Wall slides', r: '10', cue: 'Back, elbows and wrists against a wall. Slide your arms overhead without letting your ribs flare.' }
    ] },
    hang: { tiers: [
      { n: 'Supported hang', r: '20 sec', cue: 'Hold a bar with your feet still on the floor or a box. Let your arms take more weight as your back relaxes.', note: 'Gentle traction for the spine and shoulders.' },
      { n: 'Dead hang', r: '20 to 30 sec', cue: 'Full hang, shoulders relaxed up toward your ears, slow breaths.' }
    ] },
    tke: { tiers: [
      { n: 'Banded knee straightening', r: '15 each side', cue: 'Band behind your knee, anchored in front of you. Let the knee bend, then squeeze your quad to straighten against the band.', note: 'Wakes up the quad on the ACL side before you load it.' }
    ] },
    kneerock: { tiers: [
      { n: 'Lying knee rocks', r: '8 each side', cue: 'On your back, knees bent, feet wide. Let both knees fall slowly to one side, then the other.' }
    ] },
    calfbw: { tiers: [
      { n: 'Slow calf raise', r: '12', cue: 'Hold a wall. Rise onto your toes, then lower for 3 seconds. Use a step edge if you have one.' }
    ] },
    breathe: { tiers: [
      { n: 'Crocodile breathing', r: '6 slow breaths', cue: 'Lie face down, forehead on your hands. Breathe so your lower back rises with each inhale.' }
    ] }
  };

  var TYPES = {
    lower: {
      title: 'Lower body', blurb: 'Squat, hinge and single-leg work, built around the knee.',
      sizes: ['s15', 's25', 's40', 's55'],
      prep: { s15: ['birddog', 'ankle'], s25: ['catcow', 'birddog', 'ankle'], s40: ['catcow', 'hips90', 'ankle', 'birddog', 'tke'], s55: ['catcow', 'hips90', 'ankle', 'birddog', 'tke'] },
      work: {
        s15: [['squat', 2], ['hinge', 2], ['core', 1]],
        s25: [['squat', 3], ['hinge', 3], ['hamcurl', 2], ['core', 2]],
        s40: [['squat', 3], ['hinge', 3], ['single', 2], ['hamcurl', 3], ['calf', 2], ['core', 2]],
        s55: [['squat', 4], ['hinge', 3], ['single', 3], ['hamcurl', 3], ['legpress', 2], ['calf', 2], ['sled', 2], ['core', 2]]
      },
      cool: { s40: ['hipflexor'], s55: ['hipflexor', 'hams'] }
    },
    upper: {
      title: 'Upper body', blurb: 'Push and pull, mostly seated or chest-supported so your back gets a rest.',
      sizes: ['s15', 's25', 's40', 's55'],
      prep: { s15: ['wallslide', 'tspine'], s25: ['tspine', 'wallslide', 'hang'], s40: ['catcow', 'tspine', 'wallslide', 'hang'], s55: ['catcow', 'tspine', 'wallslide', 'hang'] },
      work: {
        s15: [['push', 2], ['row', 2], ['facepull', 1]],
        s25: [['push', 3], ['row', 3], ['pulldown', 2], ['sidecore', 2]],
        s40: [['push', 3], ['row', 3], ['pulldown', 3], ['press', 2], ['facepull', 2], ['sidecore', 2]],
        s55: [['push', 4], ['row', 3], ['pulldown', 3], ['press', 3], ['facepull', 2], ['curl', 2], ['pushdown', 2], ['carry', 3]]
      },
      cool: { s55: ['kneerock'] }
    },
    full: {
      title: 'Full body', blurb: 'One of everything. The pick for weeks with room for only one or two lifts.',
      sizes: ['s15', 's25', 's40', 's55'],
      prep: { s15: ['birddog', 'wallslide'], s25: ['catcow', 'birddog', 'ankle'], s40: ['catcow', 'birddog', 'ankle', 'wallslide'], s55: ['catcow', 'hips90', 'birddog', 'ankle', 'wallslide'] },
      work: {
        s15: [['squat', 2], ['row', 2], ['hinge', 2]],
        s25: [['squat', 3], ['push', 2], ['hinge', 2], ['row', 2]],
        s40: [['squat', 3], ['push', 3], ['hinge', 3], ['row', 3], ['core', 2]],
        s55: [['squat', 3], ['push', 3], ['hinge', 3], ['row', 3], ['single', 2], ['pulldown', 2], ['carry', 3], ['core', 2]]
      },
      cool: { s55: ['hipflexor', 'hams'] }
    },
    mobility: {
      title: 'Mobility', blurb: 'Hips, hamstrings, ankles and upper back. Every move has an easier and a harder version.',
      sizes: ['snack', 's15', 's25', 's40'],
      snacks: [
        { name: 'Hips', moves: ['catcow', 'hips90', 'hipflexor', 'glute'] },
        { name: 'Ankles and knees', moves: ['ankle', 'squathold', 'hams', 'calfbw'] },
        { name: 'Back and shoulders', moves: ['catcow', 'birddog', 'tspine', 'wallslide'] }
      ],
      work: {
        s15: [['catcow', 1], ['hips90', 1], ['hipflexor', 1], ['hams', 1], ['ankle', 1], ['squathold', 1], ['tspine', 1]],
        s25: [['catcow', 1], ['hips90', 2], ['hipflexor', 2], ['hams', 2], ['ankle', 2], ['squathold', 2], ['glute', 1], ['tspine', 1], ['birddog', 1]],
        s40: [['catcow', 1], ['hips90', 2], ['hipflexor', 2], ['hams', 2], ['ankle', 2], ['squathold', 2], ['glute', 2], ['adductor', 2], ['tspine', 2], ['birddog', 2], ['hang', 2], ['breathe', 1]]
      }
    },
    cardio: {
      title: 'Easy cardio', blurb: 'Low-impact minutes that add to the deficit without beating up your knee.',
      sizes: ['snack', 's15', 's25', 's40', 's55'],
      blocks: {
        snack: [['Brisk walk', '10 min', 'Outside or on a treadmill. Fast enough that you breathe harder but can still talk.']],
        s15: [['Easy start', '2 min', 'Light effort while your joints warm up.'], ['Steady', '11 min', 'A pace where you can speak in full sentences but would rather not.'], ['Ease off', '2 min', 'Bring it down gradually.']],
        s25: [['Easy start', '3 min', 'Light effort while your joints warm up.'], ['Steady', '19 min', 'A pace where you can speak in full sentences but would rather not.'], ['Ease off', '3 min', 'Bring it down gradually.']],
        s40: [['Easy start', '5 min', 'Light effort while your joints warm up.'], ['Steady', '20 min', 'A pace where you can speak in full sentences but would rather not.'], ['Six rounds: 1 min harder, 1 min easy', '12 min', 'Harder means breathing heavily, not sprinting.'], ['Ease off', '3 min', 'Bring it down gradually.']],
        s55: [['Easy start', '5 min', 'Light effort while your joints warm up.'], ['Steady', '45 min', 'A pace where you can speak in full sentences but would rather not. A long walk outside counts.'], ['Ease off', '5 min', 'Bring it down gradually.']]
      }
    }
  };

  var TYPE_ORDER = ['lower', 'upper', 'full', 'mobility', 'cardio'];

  function tierOf(tiers, pattern) {
    var max = MOVES[pattern].tiers.length - 1;
    var t = tiers && typeof tiers[pattern] === 'number' ? tiers[pattern] : 0;
    return Math.max(0, Math.min(max, t));
  }

  // How a rung is loaded: 'load' (weight on the bar or in the hand), 'bw' (bodyweight, added weight optional),
  // 'assist' (the number is help from the machine, so lower is better).
  function modeOf(pattern, tier) { var mv = MOVES[pattern], v = mv && mv.tiers[tier]; return !v ? 'load' : v.assist ? 'assist' : v.bw ? 'bw' : 'load'; }
  function repTop(r) { var m = /(\d+)(?:\s*to\s*(\d+))?/.exec(r || ''); return m ? +(m[2] || m[1]) : 0; }
  function repUnit(r) { return /steps/.test(r) ? 'steps' : /sec/.test(r) ? 'sec' : 'reps'; }
  function item(pattern, sets, tiers, kind) {
    var mv = MOVES[pattern], t = tierOf(tiers, pattern), v = mv.tiers[t];
    return {
      key: pattern, pattern: pattern, tier: t, tierCount: mv.tiers.length,
      name: v.n, reps: v.r, cue: v.cue, note: v.note || '',
      sets: sets, rest: kind === 'work' ? (mv.rest || 0) : 0, weighted: kind === 'work' && !!mv.w,
      mode: modeOf(pattern, t), top: repTop(v.r), unit: repUnit(v.r), side: /each side/.test(v.r)
    };
  }

  /* Build one session. tiers = {pattern: rung}; variant picks which 5-minute snack. */
  function buildSession(type, size, tiers, variant) {
    var T = TYPES[type], S = SIZES[size], groups = [], subtitle = '';
    if (!T || !S || T.sizes.indexOf(size) < 0) return null;
    if (type === 'cardio') {
      subtitle = size === 'snack' ? '' : 'Pick one machine: bike, elliptical, incline treadmill walk or rower. Bike and elliptical are kindest to the knee.';
      groups.push({ name: 'Blocks', items: T.blocks[size].map(function (b, i) {
        return { key: 'c' + i, pattern: null, tier: 0, tierCount: 1, name: b[0], reps: b[1], cue: b[2], note: '', sets: 1, rest: 0, weighted: false };
      }) });
    } else if (type === 'mobility' && size === 'snack') {
      var sn = T.snacks[((variant || 0) % T.snacks.length + T.snacks.length) % T.snacks.length];
      subtitle = sn.name + '. No equipment, anywhere you have floor space.';
      groups.push({ name: sn.name, items: sn.moves.map(function (m) { return item(m, 1, tiers, 'mob'); }) });
    } else if (type === 'mobility') {
      subtitle = 'Move slowly and stay out of pain. A stretch should feel like a 6 out of 10.';
      groups.push({ name: 'Flow', items: T.work[size].map(function (p) { return item(p[0], p[1], tiers, 'mob'); }) });
    } else {
      groups.push({ name: 'Warm-up', items: (T.prep[size] || []).map(function (m) { return item(m, 1, tiers, 'prep'); }) });
      groups.push({ name: 'Lifts', items: T.work[size].map(function (p) { return item(p[0], p[1], tiers, 'work'); }) });
      if (T.cool && T.cool[size]) groups.push({ name: 'Cool-down', items: T.cool[size].map(function (m) { return item(m, 1, tiers, 'mob'); }) });
      subtitle = 'Pick loads that leave 2 or 3 reps in the tank. When every set reaches the top of the rep range, add the smallest jump next time.';
    }
    var total = 0;
    groups.forEach(function (g) { g.items.forEach(function (it) { total += it.sets; }); });
    return { type: type, size: size, title: T.title, sizeLabel: S.label, subtitle: subtitle, groups: groups, totalSets: total };
  }

  var AREAS = [['Lower body', ['squat', 'hinge', 'single', 'hamcurl', 'legpress', 'calf']], ['Upper body', ['push', 'row', 'pulldown', 'press', 'facepull', 'curl', 'pushdown']], ['Carries', ['carry']]];

  root.Plan = { SIZES: SIZES, MOVES: MOVES, TYPES: TYPES, TYPE_ORDER: TYPE_ORDER, AREAS: AREAS, buildSession: buildSession, tierOf: tierOf,
    modeOf: modeOf, repTop: repTop, repUnit: repUnit };
})(typeof window !== 'undefined' ? window : globalThis);
