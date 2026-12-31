// Which muscles an exercise works, for the body diagram.
export const REGIONS = {
  chest: 'Chest', shoulders: 'Shoulders', rearDelts: 'Rear shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  abs: 'Abs', obliques: 'Obliques', traps: 'Traps', lats: 'Lats', lowerBack: 'Lower back',
  glutes: 'Glutes', quads: 'Quads', adductors: 'Inner thighs', hamstrings: 'Hamstrings', calves: 'Calves',
};

// First match wins, so specific names come before general ones. [name, main muscles, helping muscles]
const RULES = [
  [/^(Incline |Decline )?Bench Press|Chest Press|Push Up|Chest Dip/, 'chest', 'triceps shoulders'],
  [/Chest Fly|Pec Deck/, 'chest', 'shoulders'],
  [/Romanian|Good Morning/, 'hamstrings glutes', 'lowerBack'],
  [/Deadlift|Rack Pull/, 'glutes hamstrings lowerBack', 'traps lats quads forearms'],
  [/Reverse Fly|Face Pull/, 'rearDelts', 'traps'],
  [/Upright Row/, 'shoulders traps', 'biceps'],
  [/Row\b/, 'lats traps', 'rearDelts biceps'],
  [/Straight Arm Pulldown/, 'lats', 'triceps'],
  [/Pulldown|Pull Up|Chin Up/, 'lats', 'biceps rearDelts'],
  [/Back Extension/, 'lowerBack', 'glutes hamstrings'],
  [/Shrug/, 'traps', 'forearms'],
  [/Lateral Raise|Front Raise/, 'shoulders', ''],
  [/Overhead Press|Shoulder Press|Arnold|Push Press/, 'shoulders', 'triceps'],
  [/Wrist Curl/, 'forearms', ''],
  [/Leg Curl/, 'hamstrings', 'calves'],
  [/Hammer Curl|Reverse Curl/, 'biceps forearms', ''],
  [/Curl/, 'biceps', 'forearms'],
  [/Close Grip|Triceps Dip|Bench Dip/, 'triceps', 'chest shoulders'],
  [/Triceps|Skullcrusher/, 'triceps', ''],
  [/Calf/, 'calves', ''],
  [/Leg Extension/, 'quads', ''],
  [/Squat|Leg Press|Lunge|Step Up/, 'quads glutes', 'hamstrings adductors'],
  [/Hip Thrust|Glute Bridge|Cable Kickback/, 'glutes', 'hamstrings'],
  [/Hip Abduction/, 'glutes', ''],
  [/Hip Adduction/, 'adductors', ''],
  [/Kettlebell Swing/, 'glutes hamstrings', 'lowerBack shoulders'],
  [/Crunch|Sit Up|Leg Raise|Ab Wheel/, 'abs', 'obliques'],
  [/Russian Twist|Pallof/, 'obliques', 'abs'],
  [/Clean|Snatch/, 'quads glutes traps', 'hamstrings shoulders lowerBack'],
  [/Thruster/, 'quads shoulders', 'glutes triceps'],
  [/Burpee/, 'quads chest', 'shoulders abs'],
];

const GROUPS = {
  Chest: ['chest', 'triceps shoulders'], Back: ['lats traps', 'rearDelts biceps'], Shoulders: ['shoulders', 'triceps'],
  Biceps: ['biceps', 'forearms'], Triceps: ['triceps', ''], Legs: ['quads hamstrings', 'glutes calves'],
  Glutes: ['glutes', 'hamstrings'], Core: ['abs', 'obliques'], Other: ['', ''],
};

const ruleFor = ex => (ex.custom ? null : RULES.find(([re]) => re.test(ex.name)));
export const hasRule = ex => Boolean(ruleFor(ex));

export function musclesFor(ex) {
  const [primary, secondary] = (ruleFor(ex)?.slice(1) ?? GROUPS[ex.muscle] ?? GROUPS.Other).map(s => s.split(' ').filter(Boolean));
  return { primary, secondary };
}

/** {region: 1 to 3}, relative to the muscle worked hardest. A set counts 1 for main muscles and a half for helping ones. */
export function muscleLevels(workout, lookup) {
  const load = {};
  for (const e of workout.exercises) {
    const sets = e.sets.filter(s => s.done).length;
    const { primary, secondary } = musclesFor(lookup(e.exerciseId));
    for (const m of primary) load[m] = (load[m] ?? 0) + sets;
    for (const m of secondary) load[m] = (load[m] ?? 0) + sets / 2;
  }
  const top = Math.max(...Object.values(load));
  return Object.fromEntries(Object.entries(load).filter(([, n]) => n > 0).map(([m, n]) => [m, n >= top * 0.8 ? 3 : n >= top * 0.4 ? 2 : 1]));
}
