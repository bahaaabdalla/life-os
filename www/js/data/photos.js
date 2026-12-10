// صور حقيقية للتمارين (إطارين: البداية والنهاية) من Free Exercise DB.
// الرخصة: Unlicense (ملكية عامة) — github.com/yuhonas/free-exercise-db
// الملفات: www/media/ex/<id>-0.webp و <id>-1.webp (480×320).
// التمارين اللي مالهاش صورة مطابقة بتفضل بالرسم المتحرك (rig.js).
export const PHOTO_SOURCE = { name: 'Free Exercise DB', license: 'Unlicense (ملكية عامة)', url: 'https://github.com/yuhonas/free-exercise-db' };

export const PHOTOS = {
  neck_side: 'Side_Neck_Stretch',
  plank: 'Plank',
  side_plank: 'Side_Bridge',
  dead_bug: 'Dead_Bug',
  glute_bridge: 'Butt_Lift_Bridge',
  superman: 'Superman',
  squat: 'Bodyweight_Squat',
  pushup: 'Pushups',
  pushup_incline: 'Incline_Push-Up',
  chair_dips: 'Bench_Dips',
  cat_cow: 'Cat_Stretch',
  child_pose: 'Childs_Pose',
  hip_flexor: 'Kneeling_Hip_Flexor',
  hamstring_seated: 'Seated_Floor_Hamstring_Stretch',
  mountain_climbers: 'Mountain_Climbers',
};

export const hasPhoto = (id) => Object.prototype.hasOwnProperty.call(PHOTOS, id);
export const photoSrc = (id, i) => `media/ex/${id}-${i}.webp`;
