const LIST = {
  Chest: ['Bench Press (Barbell)', 'Bench Press (Dumbbell)', 'Bench Press (Smith Machine)', 'Incline Bench Press (Barbell)', 'Incline Bench Press (Dumbbell)', 'Decline Bench Press (Barbell)', 'Chest Press (Machine)', 'Chest Fly (Dumbbell)', 'Chest Fly (Cable)', 'Pec Deck (Machine)', 'Push Up', 'Chest Dip'],
  Back: ['Deadlift (Barbell)', 'Deadlift (Trap Bar)', 'Rack Pull (Barbell)', 'Bent Over Row (Barbell)', 'Bent Over Row (Dumbbell)', 'Pendlay Row (Barbell)', 'T-Bar Row', 'Seated Row (Cable)', 'Seated Row (Machine)', 'Chest Supported Row', 'Lat Pulldown (Cable)', 'Straight Arm Pulldown (Cable)', 'Pull Up', 'Pull Up (Assisted)', 'Chin Up', 'Inverted Row', 'Back Extension', 'Shrug (Barbell)', 'Shrug (Dumbbell)'],
  Shoulders: ['Overhead Press (Barbell)', 'Overhead Press (Dumbbell)', 'Seated Shoulder Press (Dumbbell)', 'Shoulder Press (Machine)', 'Arnold Press (Dumbbell)', 'Push Press (Barbell)', 'Lateral Raise (Dumbbell)', 'Lateral Raise (Cable)', 'Lateral Raise (Machine)', 'Front Raise (Dumbbell)', 'Reverse Fly (Dumbbell)', 'Reverse Fly (Machine)', 'Face Pull (Cable)', 'Upright Row (Barbell)'],
  Biceps: ['Bicep Curl (Barbell)', 'Bicep Curl (Dumbbell)', 'Bicep Curl (Cable)', 'Bicep Curl (Machine)', 'EZ Bar Curl', 'Hammer Curl (Dumbbell)', 'Incline Curl (Dumbbell)', 'Preacher Curl', 'Concentration Curl (Dumbbell)', 'Reverse Curl (Barbell)'],
  Triceps: ['Triceps Pushdown (Cable)', 'Overhead Triceps Extension (Cable)', 'Overhead Triceps Extension (Dumbbell)', 'Skullcrusher', 'Close Grip Bench Press (Barbell)', 'Triceps Dip', 'Triceps Kickback (Dumbbell)', 'Bench Dip'],
  Legs: ['Squat (Barbell)', 'Front Squat (Barbell)', 'Goblet Squat', 'Squat (Smith Machine)', 'Hack Squat (Machine)', 'Leg Press (Machine)', 'Leg Extension (Machine)', 'Lying Leg Curl (Machine)', 'Seated Leg Curl (Machine)', 'Romanian Deadlift (Barbell)', 'Romanian Deadlift (Dumbbell)', 'Lunge (Dumbbell)', 'Walking Lunge', 'Bulgarian Split Squat (Dumbbell)', 'Step Up (Dumbbell)', 'Standing Calf Raise', 'Seated Calf Raise (Machine)', 'Good Morning (Barbell)'],
  Glutes: ['Hip Thrust (Barbell)', 'Hip Thrust (Machine)', 'Glute Bridge', 'Cable Kickback', 'Hip Abduction (Machine)', 'Hip Adduction (Machine)', 'Kettlebell Swing'],
  Core: ['Crunch', 'Cable Crunch', 'Sit Up', 'Hanging Leg Raise', 'Leg Raise', 'Ab Wheel Rollout', 'Russian Twist', 'Pallof Press (Cable)'],
  Cardio: ['Running', 'Treadmill', 'Walking', 'Hiking', 'Cycling', 'Stationary Bike', 'Rowing Machine', 'Elliptical', 'Stair Climber', 'Swimming', 'Jump Rope'],
  Other: ['Power Clean (Barbell)', 'Clean and Jerk (Barbell)', 'Snatch (Barbell)', 'Thruster (Barbell)', 'Wrist Curl', 'Burpee'],
};

export const MUSCLES = Object.keys(LIST);

export const BUILTIN = MUSCLES.flatMap(muscle => LIST[muscle].map(name => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), name, muscle,
}))).sort((a, b) => a.name.localeCompare(b.name));

export function search(list, query, muscle) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(e => {
    const text = `${e.name} ${e.muscle}`.toLowerCase();
    return (!muscle || e.muscle === muscle) && words.every(w => text.includes(w));
  });
}
