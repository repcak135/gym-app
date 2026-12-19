/**
 * "Klasyczne": the well-known gym exercises, shown first everywhere exercises are listed.
 * Everything else in the catalogue sits behind "Zaawansowane i wariacje".
 * Order matters: the most popular first inside each muscle group. A test checks every id exists.
 */
const GROUPS: string[] = [
  // Klatka
  `Barbell_Bench_Press_-_Medium_Grip Dumbbell_Bench_Press Barbell_Incline_Bench_Press_-_Medium_Grip Incline_Dumbbell_Press
   Butterfly Cable_Crossover Leverage_Chest_Press Pushups Dips_-_Chest_Version Dumbbell_Flyes Incline_Dumbbell_Flyes
   Leverage_Incline_Chest_Press Smith_Machine_Bench_Press Smith_Machine_Incline_Bench_Press Low_Cable_Crossover
   Decline_Barbell_Bench_Press Decline_Dumbbell_Bench_Press Straight-Arm_Dumbbell_Pullover Push-Up_Wide
   Incline_Push-Up Push-Ups_With_Feet_Elevated`,
  // Plecy
  `Pullups Wide-Grip_Lat_Pulldown Bent_Over_Barbell_Row Seated_Cable_Rows One-Arm_Dumbbell_Row Chin-Up
   Close-Grip_Front_Lat_Pulldown T-Bar_Row_with_Handle V-Bar_Pulldown Underhand_Cable_Pulldowns Straight-Arm_Pulldown
   Rope_Straight-Arm_Pulldown x-seated-row-machine x-lat-pulldown-machine Dumbbell_Incline_Row Lying_T-Bar_Row
   Bent_Over_Two-Dumbbell_Row Reverse_Grip_Bent-Over_Rows x-wide-grip-seated-cable-row Leverage_High_Row
   One_Arm_Lat_Pulldown x-assisted-pull-up-machine Band_Assisted_Pull-Up Weighted_Pull_Ups og-1429 V-Bar_Pullup Inverted_Row
   x-machine-pullover Smith_Machine_Bent_Over_Row`,
  // Barki
  `Standing_Military_Press Dumbbell_Shoulder_Press Side_Lateral_Raise Machine_Shoulder_Military_Press Face_Pull
   Reverse_Flyes Reverse_Machine_Flyes x-one-arm-cable-lateral-raise x-machine-lateral-raise Arnold_Dumbbell_Press
   Barbell_Shoulder_Press Front_Dumbbell_Raise Smith_Machine_Overhead_Shoulder_Press Standing_Dumbbell_Press
   Seated_Side_Lateral_Raise Cable_Rear_Delt_Fly Front_Cable_Raise Upright_Barbell_Row Standing_Dumbbell_Upright_Row
   Upright_Cable_Row Push_Press External_Rotation_with_Cable`,
  // Kaptury
  `Barbell_Shrug Dumbbell_Shrug x-smith-machine-shrug Cable_Shrugs`,
  // Biceps
  `Barbell_Curl Dumbbell_Bicep_Curl Hammer_Curls EZ-Bar_Curl Incline_Dumbbell_Curl Preacher_Curl Standing_Biceps_Cable_Curl
   Concentration_Curls Cable_Hammer_Curls_-_Rope_Attachment Dumbbell_Alternate_Bicep_Curl Machine_Preacher_Curls
   Machine_Bicep_Curl One_Arm_Dumbbell_Preacher_Curl x-bayesian-cable-curl Seated_Dumbbell_Curl Spider_Curl
   Cross_Body_Hammer_Curl Reverse_Barbell_Curl Zottman_Curl`,
  // Triceps
  `Triceps_Pushdown Triceps_Pushdown_-_Rope_Attachment EZ-Bar_Skullcrusher Dips_-_Triceps_Version
   Close-Grip_Barbell_Bench_Press Cable_Rope_Overhead_Triceps_Extension Seated_Triceps_Press Lying_Triceps_Press
   Triceps_Pushdown_-_V-Bar_Attachment Bench_Dips Tricep_Dumbbell_Kickback Standing_Dumbbell_Triceps_Extension
   Lying_Dumbbell_Tricep_Extension Machine_Triceps_Extension Dip_Machine x-assisted-dip-machine og-0283
   Cable_One_Arm_Tricep_Extension Reverse_Grip_Triceps_Pushdown Standing_One-Arm_Dumbbell_Triceps_Extension og-1749`,
  // Uda (przód)
  `Barbell_Squat Leg_Press Leg_Extensions Hack_Squat Split_Squat_with_Dumbbells Front_Barbell_Squat Goblet_Squat og-1760
   Dumbbell_Lunges Barbell_Walking_Lunge og-1557 Smith_Machine_Squat Dumbbell_Rear_Lunge Barbell_Lunge Bodyweight_Squat
   Dumbbell_Squat Dumbbell_Step_Ups x-smith-machine-bulgarian-split-squat x-pendulum-squat-machine x-belt-squat-machine
   x-single-leg-press x-seated-leg-press-machine Bodyweight_Walking_Lunge og-7557`,
  // Martwe ciągi, dół pleców
  `Barbell_Deadlift Sumo_Deadlift Trap_Bar_Deadlift Rack_Pulls Hyperextensions_Back_Extensions x-back-extension-machine
   x-dumbbell-deadlift Superman`,
  // Uda (tył)
  `Romanian_Deadlift Lying_Leg_Curls Seated_Leg_Curl x-dumbbell-romanian-deadlift Stiff-Legged_Barbell_Deadlift
   Good_Morning x-smith-machine-romanian-deadlift Standing_Leg_Curl x-nordic-hamstring-curl Glute_Ham_Raise`,
  // Pośladki, przywodziciele, odwodziciele
  `Barbell_Hip_Thrust x-hip-thrust-machine Thigh_Abductor Thigh_Adductor Barbell_Glute_Bridge Butt_Lift_Bridge
   One-Legged_Cable_Kickback x-glute-kickback-machine x-smith-machine-hip-thrust x-dumbbell-hip-thrust
   Single_Leg_Glute_Bridge Glute_Kickback Pull_Through og-0549`,
  // Łydki
  `Standing_Calf_Raises Seated_Calf_Raise Calf_Press_On_The_Leg_Press_Machine Standing_Dumbbell_Calf_Raise
   Smith_Machine_Calf_Raise og-3018`,
  // Brzuch
  `Plank Crunches Cable_Crunch Hanging_Leg_Raise Sit-Up Russian_Twist Ab_Roller Ab_Crunch_Machine Reverse_Crunch
   x-captains-chair-knee-raise Side_Bridge Dead_Bug Decline_Crunch Flat_Bench_Lying_Leg_Raise Mountain_Climbers Air_Bike
   Scissor_Kick Pallof_Press Standing_Cable_Wood_Chop Dumbbell_Side_Bend og-1246 og-1241 x-torso-rotation-machine`,
  // Przedramiona
  `Farmers_Walk Palms-Up_Barbell_Wrist_Curl_Over_A_Bench Palms-Down_Wrist_Curl_Over_A_Bench
   Seated_Dumbbell_Palms-Up_Wrist_Curl`,
  // Cardio i całe ciało
  `Running_Treadmill Walking_Treadmill og-3666 Jogging_Treadmill Bicycling_Stationary Elliptical_Trainer Rowing_Stationary
   Stairmaster Rope_Jumping Bicycling og-1160 og-3094 Clean Power_Clean Snatch Clean_and_Jerk Kettlebell_Thruster`,
];

export const CLASSIC_IDS: string[] = GROUPS.flatMap((g) => g.trim().split(/\s+/));

const RANK = new Map(CLASSIC_IDS.map((id, i) => [id, i]));

/** Position in the classics (lower = more popular), or undefined for every other exercise. */
export function classicRank(id: string): number | undefined {
  return RANK.get(id);
}
