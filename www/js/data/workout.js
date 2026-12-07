// مكتبة التمارين + البرامج. كل تمرين ليه أنيميشن (rig.js) وشرح وغلطات شائعة.
// تنبيه: لو حسيت بألم حاد أو تنميل في الإيد، وقف واستشير أخصائي علاج طبيعي.

export const CATEGORIES = [
  { id: 'posture', name: 'قوام ورقبة', hint: 'الراس المتقدمة والكتف المدوّر' },
  { id: 'core', name: 'بطن وضهر', hint: 'ثبات العمود الفقري' },
  { id: 'strength', name: 'قوة من البيت', hint: 'من غير أدوات' },
  { id: 'mobility', name: 'حركة وإطالة', hint: 'فك الشد' },
  { id: 'cardio', name: 'كارديو وتحمل', hint: 'نفَس وقلب' },
];

// ——— أوضاع جاهزة ———
const STAND = { t: 180, a1: 6, f1: 12, a2: -4, f2: 4, l1: 2, s1: 0, l2: -3, s2: -2 };
const SEAT = { t: 180, a1: 20, f1: 80, a2: 14, f2: 74, l1: 90, s1: 0, l2: 86, s2: -4 };
const SEATED = { solve: { anchorHipY: 152, hipX: 104 }, props: ['chair'] };
const SUPINE = { t: 270, a1: 90, f1: 90, a2: 88, f2: 88, l1: 90, s1: 90, l2: 88, s2: 88 };
const SUPINE_KNEES = { ...SUPINE, l1: 140, s1: 10, l2: 136, s2: 8 };
const PRONE = { t: 90, a1: 272, f1: 272, a2: 270, f2: 270, l1: 270, s1: 270, l2: 268, s2: 268, ft1: 0, ft2: 0, h: 8 };
const QUAD = { t: 108, a1: 0, f1: 0, a2: -2, f2: -2, l1: 0, s1: 270, l2: 2, s2: 270, ft1: 270, ft2: 270, h: -20 };
const PLANK_HIGH = { t: 114, a1: 0, f1: 0, a2: 2, f2: 2, l1: 294, s1: 294, l2: 292, s2: 292, ft1: 20, ft2: 20, h: -10 };
const FRONT = { view: 'front', t: 180, a1: 10, f1: 6, a2: -10, f2: -6, l1: 4, s1: 2, l2: -4, s2: -2 };

const mirrorFront = (p) => ({ ...p, a2: -p.a1, f2: -p.f1, l2: -p.l1, s2: -p.s1 });

export const EXERCISES = {
  // ——————————— قوام ورقبة ———————————
  chin_tuck: {
    cat: 'posture', name: 'سحب الدقن', en: 'Chin Tuck', kind: 'reps', focus: 'neck',
    how: ['اقف أو اقعد وضهرك مفرود.', 'رجّع دقنك لورا في خط مستقيم من غير ما توطّي راسك.', 'اثبت 3 ثواني وارجع ببطء.'],
    mistakes: ['إنك توطّي راسك لتحت بدل ما ترجعها لورا.', 'إنك تشد كتافك لفوق.'],
    why: 'بيقوّي عضلات الرقبة العميقة اللي بتصلّح الراس المتقدمة لقدام.',
    anim: { keys: [{ ...STAND }, { ...STAND, hx: 6, h: -4 }], tempo: 900, hold: 700 },
  },
  chin_tuck_lying: {
    cat: 'posture', name: 'سحب الدقن نايم + رفع', en: 'Deep Neck Flexor Lift', kind: 'reps', focus: 'neck',
    how: ['نام على ضهرك وركبك مثنية.', 'اسحب دقنك لجوه.', 'ارفع راسك سنتيمتر واحد بس واثبت 5 ثواني.'],
    mistakes: ['إن الدقن تطلع لقدام وإنت بترفع.', 'إنك ترفع راسك عالي.'],
    why: 'تحمّل لعضلات الرقبة العميقة.',
    anim: { keys: [{ ...SUPINE_KNEES }, { ...SUPINE_KNEES, hx: 4 }, { ...SUPINE_KNEES, hx: 4, h: -14 }], props: ['mat'], tempo: 900, hold: 600 },
  },
  neck_side: {
    cat: 'posture', name: 'إطالة جانب الرقبة', en: 'Upper Trap Stretch', kind: 'hold', perSide: true, focus: 'neck',
    how: ['اقعد مفرود.', 'ميّل ودنك ناحية كتفك براحة.', 'نزّل الكتف التاني لتحت. اتنفس بعمق.'],
    mistakes: ['إنك تشد راسك بإيدك بقوة.', 'إن الكتف التاني يطلع لفوق.'],
    why: 'بيفك الشد اللي بييجي من الموبايل واللابتوب.',
    anim: { keys: [{ ...FRONT }, { ...FRONT, h: -28, a2: -14 }], tempo: 1400, hold: 1200 },
  },
  wall_angels: {
    cat: 'posture', name: 'ملايكة الحيطة', en: 'Wall Angels', kind: 'reps', focus: 'upperBack',
    how: ['ضهرك وراسك ووسطك لازقين في الحيطة.', 'ارفع دراعاتك من شكل W لشكل Y.', 'حافظ إن ضهر إيدك قريب من الحيطة.'],
    mistakes: ['إن وسطك يتقوّس ويبعد عن الحيطة.', 'إنك تستعجل.'],
    why: 'بيقوي الكتف الخلفي وبيفتح الصدر.',
    anim: { keys: [mirrorFront({ ...FRONT, a1: 120, f1: 185 }), mirrorFront({ ...FRONT, a1: 158, f1: 170 })], tempo: 1300, hold: 300 },
  },
  scap_squeeze: {
    cat: 'posture', name: 'ضم لوحي الكتف', en: 'Scapular Squeeze', kind: 'reps', focus: 'upperBack',
    how: ['اقف مفرود والكوع مثني.', 'اضغط لوحي كتفك لورا ولتحت كأنك ماسك قلم بينهم.', 'اثبت 3 ثواني.'],
    mistakes: ['إنك ترفع كتافك لودانك.', 'إنك تقوّس وسطك.'],
    why: 'بيصحّي العضلات اللي بين الكتفين.',
    anim: { keys: [{ ...STAND, a1: 2, f1: 90, a2: 0, f2: 88 }, { ...STAND, a1: 334, f1: 84, a2: 332, f2: 82, bend: -0.3 }], tempo: 800, hold: 700 },
  },
  ytw: {
    cat: 'posture', name: 'Y-T-W', en: 'Prone Y-T-W', kind: 'reps', focus: 'upperBack',
    how: ['نام على بطنك وجبهتك على فوطة.', 'ارفع دراعاتك شكل Y، بعدين T، بعدين W.', 'إبهامك لفوق والرقبة محايدة.'],
    mistakes: ['إنك ترفع راسك.', 'إنك تستخدم ضهرك السفلي بدل الكتف.'],
    why: 'أهم تمرين لتقويم الكتف المدوّر. (الشكل من فوق)',
    anim: { keys: [mirrorFront({ ...FRONT, a1: 152, f1: 152 }), mirrorFront({ ...FRONT, a1: 90, f1: 90 }), mirrorFront({ ...FRONT, a1: 58, f1: 138 })], overhead: true, solve: { top: true, topPad: 4 }, tempo: 900, hold: 600 },
  },
  reverse_angel: {
    cat: 'posture', name: 'ملاك الجليد العكسي', en: 'Reverse Snow Angel', kind: 'reps', focus: 'upperBack',
    how: ['على بطنك، دراعاتك جنبك.', 'ارفعهم شوية وحرّكهم في نص دايرة لحد فوق راسك.', 'ارجع ببطء.'],
    mistakes: ['إن الدراع ينزل يلمس الأرض في النص.'],
    why: 'تحمّل للكتف الخلفي. (الشكل من فوق)',
    anim: { keys: [mirrorFront({ ...FRONT, a1: 18, f1: 18 }), mirrorFront({ ...FRONT, a1: 165, f1: 165 })], overhead: true, solve: { top: true, topPad: 4 }, tempo: 1500, hold: 300 },
  },
  doorway_stretch: {
    cat: 'posture', name: 'فرد الصدر على الباب', en: 'Doorway Pec Stretch', kind: 'hold', focus: 'chest',
    how: ['دراعك على جنب الباب والكوع بزاوية 90.', 'خد خطوة لقدام لحد ما تحس بشد في الصدر.', 'ما تقوّسش وسطك.'],
    mistakes: ['إنك تشد لحد الوجع.', 'إن كتفك يطلع لفوق.'],
    why: 'الصدر المشدود هو اللي بيسحب كتافك لقدام.',
    anim: { keys: [{ ...STAND, a1: 268, f1: 178, a2: 268, f2: 178 }, { ...STAND, t: 170, a1: 262, f1: 172, a2: 262, f2: 172, l1: 14, s1: 2, l2: -10, s2: -6 }], props: ['doorL'], solve: { hipX: 130 }, tempo: 1300, hold: 1100 },
  },
  thoracic_ext: {
    cat: 'posture', name: 'فرد الضهر على الكرسي', en: 'Thoracic Extension', kind: 'reps', focus: 'upperBack',
    how: ['اقعد على كرسي ضهره قصير.', 'إيديك ورا راسك.', 'ارجع بضهرك العلوي فوق حافة الكرسي واثبت ثانيتين.'],
    mistakes: ['إنك تتحرك من وسطك بدل أعلى الضهر.'],
    why: 'بيعالج تقوّس أعلى الضهر.',
    anim: { keys: [{ ...SEAT, a1: 160, f1: 250, a2: 158, f2: 248 }, { ...SEAT, t: 202, h: 18, a1: 178, f1: 268, a2: 176, f2: 266, bend: -0.5 }], ...SEATED, tempo: 1300, hold: 700 },
  },

  // ——————————— بطن وضهر ———————————
  plank: {
    cat: 'core', name: 'بلانك على الكوع', en: 'Forearm Plank', kind: 'hold', focus: 'core',
    how: ['كوعك تحت كتفك.', 'جسمك خط مستقيم من الراس للكعب.', 'اعصر البطن والمؤخرة واتنفس عادي.'],
    mistakes: ['إن وسطك ينزل لتحت.', 'إنك ترفع المؤخرة لفوق.', 'إنك تكتم نفسك.'],
    why: 'تحمّل للجسم كله وحماية للضهر.',
    anim: { keys: [{ t: 103, a1: 0, f1: 90, a2: 2, f2: 92, l1: 283, s1: 283, l2: 281, s2: 281, ft1: 13, ft2: 13, h: -6 }, { t: 104, a1: 0, f1: 90, a2: 2, f2: 92, l1: 284, s1: 284, l2: 282, s2: 282, ft1: 14, ft2: 14, h: -6 }], props: ['mat'], tempo: 1800, hold: 200 },
  },
  side_plank: {
    cat: 'core', name: 'بلانك جانبي', en: 'Side Plank', kind: 'hold', perSide: true, focus: 'core',
    how: ['على جنبك وكوعك تحت كتفك.', 'ارفع وسطك لحد ما جسمك يبقى خط.', 'لو صعب، خلي ركبك على الأرض.'],
    mistakes: ['إن الوسط ينزل.', 'إن الجسم يميل لقدام.'],
    why: 'بيقوي جوانب البطن اللي بتسند العمود الفقري.',
    anim: { keys: [{ view: 'front', t: 104, a1: 0, f1: 90, a2: 175, f2: 175, l1: 284, s1: 284, l2: 286, s2: 286 }, { view: 'front', t: 99, a1: 0, f1: 90, a2: 172, f2: 172, l1: 279, s1: 279, l2: 281, s2: 281 }], props: ['mat'], tempo: 1300, hold: 800 },
  },
  dead_bug: {
    cat: 'core', name: 'الحشرة الميتة', en: 'Dead Bug', kind: 'reps', perSide: true, focus: 'core',
    how: ['على ضهرك، دراعاتك لفوق ورجليك 90 درجة.', 'نزّل إيد ورجل عكس بعض ببطء.', 'وسطك لازق في الأرض طول الوقت.'],
    mistakes: ['إن وسطك يتقوّس.', 'السرعة.'],
    why: 'بطن عميقة بتحمي الضهر.',
    anim: {
      keys: [
        { ...SUPINE, a1: 180, f1: 180, a2: 178, f2: 178, l1: 180, s1: 90, l2: 178, s2: 88 },
        { ...SUPINE, a1: 252, f1: 254, a2: 178, f2: 178, l1: 180, s1: 90, l2: 104, s2: 98 },
        { ...SUPINE, a1: 180, f1: 180, a2: 178, f2: 178, l1: 180, s1: 90, l2: 178, s2: 88 },
        { ...SUPINE, a1: 180, f1: 180, a2: 250, f2: 252, l1: 104, s1: 98, l2: 178, s2: 88 },
      ], props: ['mat'], tempo: 1100, hold: 300,
    },
  },
  bird_dog: {
    cat: 'core', name: 'الطير والكلب', en: 'Bird-Dog', kind: 'reps', perSide: true, focus: 'lowerBack',
    how: ['على إيديك وركبك.', 'افرد إيد ورجل عكس بعض لحد ما يبقوا خط واحد مع ضهرك.', 'اثبت ثانيتين من غير ما وسطك يلف.'],
    mistakes: ['إنك ترفع الرجل أعلى من ضهرك.', 'إن الوسط يلف.'],
    why: 'ثبات للعمود الفقري وتحكم.',
    anim: { keys: [{ ...QUAD }, { ...QUAD, a1: 96, f1: 96, l2: 268, s2: 268, ft2: 0 }], props: ['mat'], tempo: 1100, hold: 700 },
  },
  glute_bridge: {
    cat: 'core', name: 'الكوبري', en: 'Glute Bridge', kind: 'reps', focus: 'glutes',
    how: ['على ضهرك، رجليك مثنية.', 'اضغط على كعوبك وارفع وسطك لحد ما يبقى خط من الكتف للركبة.', 'اعصر المؤخرة فوق ثانيتين.'],
    mistakes: ['إنك تقوّس وسطك فوق.', 'إنك تزق بصوابعك بدل الكعب.'],
    why: 'المؤخرة الضعيفة بتحمّل الضهر فوق طاقته.',
    anim: { keys: [{ ...SUPINE_KNEES }, { ...SUPINE, t: 286, l1: 106, s1: 0, l2: 104, s2: -2 }], props: ['mat'], tempo: 1000, hold: 600 },
  },
  superman: {
    cat: 'core', name: 'سوبرمان', en: 'Superman Hold', kind: 'hold', focus: 'lowerBack',
    how: ['على بطنك، دراعاتك لقدام.', 'ارفع دراعاتك ورجليك مع بعض شوية من الأرض.', 'بص للأرض مش لقدام.'],
    mistakes: ['إنك ترفع راسك وتبص لقدام.', 'إنك ترفع عالي أوي.'],
    why: 'تحمّل لعضلات الضهر كلها.',
    anim: { keys: [{ ...PRONE, a1: 92, f1: 92, a2: 90, f2: 90 }, { ...PRONE, t: 97, a1: 101, f1: 101, a2: 99, f2: 99, l1: 262, s1: 262, l2: 263, s2: 263 }], props: ['mat'], tempo: 1000, hold: 900 },
  },
  leg_raise: {
    cat: 'core', name: 'رفع الرجلين', en: 'Lying Leg Raise', kind: 'reps', focus: 'core',
    how: ['على ضهرك، إيديك جنبك أو تحت وسطك.', 'ارفع رجليك مع بعض لحد 90 درجة.', 'نزّلهم ببطء من غير ما يلمسوا الأرض.'],
    mistakes: ['إن وسطك يتقوّس وإنت بتنزل.'],
    why: 'بطن سفلية.',
    anim: { keys: [{ ...SUPINE, l1: 98, s1: 98, l2: 96, s2: 96 }, { ...SUPINE, l1: 178, s1: 178, l2: 176, s2: 176 }], props: ['mat'], tempo: 1200, hold: 300 },
  },

  // ——————————— قوة من البيت ———————————
  squat: {
    cat: 'strength', name: 'سكوات', en: 'Bodyweight Squat', kind: 'reps', focus: 'legs',
    how: ['رجليك بعرض كتفك.', 'انزل كأنك هتقعد على كرسي ووزنك على كعبك.', 'صدرك مرفوع وركبتك في اتجاه صوابعك.'],
    mistakes: ['إن الكعب يترفع.', 'إن الركبة تدخل لجوه.', 'إن الضهر يتدوّر.'],
    why: 'أهم حركة للرجلين والمؤخرة.',
    anim: { keys: [{ ...STAND, a1: 80, f1: 84, a2: 78, f2: 82 }, { ...STAND, t: 148, a1: 92, f1: 92, a2: 90, f2: 90, l1: 82, s1: 336, l2: 80, s2: 334 }], tempo: 1000, hold: 300 },
  },
  wall_sit: {
    cat: 'strength', name: 'القعدة على الحيطة', en: 'Wall Sit', kind: 'hold', focus: 'legs',
    how: ['ضهرك على الحيطة.', 'انزل لحد ما ركبتك تبقى 90 درجة.', 'اثبت واتنفس.'],
    mistakes: ['إن الركبة تعدّي صوابع رجلك.'],
    why: 'تحمّل للرجلين من غير حركة.',
    anim: { keys: [{ t: 180, a1: 8, f1: 70, a2: 6, f2: 68, l1: 90, s1: 0, l2: 88, s2: -2 }, { t: 180, a1: 10, f1: 74, a2: 8, f2: 70, l1: 90, s1: 0, l2: 88, s2: -2 }], props: ['wall'], solve: { hipX: 84 }, tempo: 1600, hold: 300 },
  },
  lunge: {
    cat: 'strength', name: 'لانج لورا', en: 'Reverse Lunge', kind: 'reps', perSide: true, focus: 'legs',
    how: ['اقف مفرود.', 'ارجع خطوة لورا ونزّل ركبتك الخلفية لقرب الأرض.', 'ارجع واقف بالزق على الرجل الأمامية.'],
    mistakes: ['إن الجسم يميل لقدام.', 'إن الركبة الأمامية تدخل لجوه.'],
    why: 'قوة وتوازن لكل رجل لوحدها.',
    anim: { keys: [{ ...STAND }, { ...STAND, l1: 80, s1: 0, l2: 330, s2: 266, ft2: 356, a1: 10, a2: -10 }], tempo: 1000, hold: 300 },
  },
  pushup: {
    cat: 'strength', name: 'ضغط', en: 'Push-up', kind: 'reps', focus: 'chest',
    how: ['إيديك أعرض من كتفك شوية.', 'جسمك خط مستقيم.', 'انزل والكوع بزاوية 45 درجة مع جسمك.'],
    mistakes: ['إن وسطك ينزل.', 'إن الكوع يتفتح على الجنب.'],
    why: 'قوة الصدر والدراعات.',
    anim: { keys: [{ ...PLANK_HIGH }, { ...PLANK_HIGH, t: 100, a1: 300, f1: 49, a2: 302, f2: 51, l1: 280, s1: 280, l2: 278, s2: 278 }], props: ['mat'], tempo: 900, hold: 250 },
  },
  pushup_incline: {
    cat: 'strength', name: 'ضغط على الترابيزة', en: 'Incline Push-up', kind: 'reps', focus: 'chest',
    how: ['إيديك على ترابيزة ثابتة أو حيطة.', 'جسمك خط مستقيم.', 'انزل بصدرك والكوع بزاوية 45.'],
    mistakes: ['إن الترابيزة تتحرك.', 'إن وسطك ينزل.'],
    why: 'نسخة أسهل من الضغط. أحسن بداية.',
    anim: { keys: [{ t: 145, a1: 60, f1: 60, a2: 58, f2: 58, l1: 325, s1: 325, l2: 323, s2: 323, h: -6 }, { t: 125, a1: 120, f1: 23, a2: 118, f2: 21, l1: 318, s1: 318, l2: 316, s2: 316, h: -6 }], props: ['table'], solve: { hipX: 120 }, tempo: 950, hold: 250 },
  },
  chair_dips: {
    cat: 'strength', name: 'ديبس على الكرسي', en: 'Chair Dips', kind: 'reps', focus: 'arms',
    how: ['ضهرك للكرسي وإيديك على حافته.', 'انزل بثني الكوع لحد 90 درجة.', 'ازق لفوق من غير ما تقفل الكوع.'],
    mistakes: ['إنك تنزل أكتر من اللازم.', 'إن كتفك يطلع لودانك.'],
    why: 'التراي (خلف الدراع).',
    anim: { keys: [{ t: 180, a1: 345, f1: 345, a2: 343, f2: 343, l1: 75, s1: 10, l2: 73, s2: 8 }, { t: 180, a1: 290, f1: 28, a2: 288, f2: 26, l1: 110, s1: 355, l2: 108, s2: 353 }], props: ['chairLow'], solve: { hipX: 126 }, tempo: 950, hold: 250 },
  },
  calf_raise: {
    cat: 'strength', name: 'رفع السمانة', en: 'Calf Raise', kind: 'reps', focus: 'calves',
    how: ['اقف وامسك في حيطة للتوازن.', 'اطلع على صوابع رجلك لآخر حد.', 'انزل ببطء.'],
    mistakes: ['السرعة.'],
    why: 'السمانة والكاحل.',
    anim: { keys: [{ ...STAND, ft1: 90, ft2: 90 }, { ...STAND, ft1: 22, ft2: 22 }], tempo: 800, hold: 400 },
  },
  hip_hinge: {
    cat: 'strength', name: 'ميل الحوض (Hip Hinge)', en: 'Hip Hinge', kind: 'reps', focus: 'glutes',
    how: ['ركبتك مثنية شوية.', 'ادفع وسطك لورا وانزل بصدرك وضهرك مفرود.', 'ارجع بعصر المؤخرة.'],
    mistakes: ['إن الضهر يتدوّر.', 'إنك تثني الركبة أكتر من اللازم.'],
    why: 'يعلّمك تشيل أي حاجة من الأرض من غير ما ضهرك يتأذي.',
    anim: { keys: [{ ...STAND }, { ...STAND, t: 108, a1: 0, f1: 0, a2: 2, f2: 2, l1: 12, s1: 352, l2: 10, s2: 350 }], tempo: 1100, hold: 300 },
  },

  // ——————————— حركة وإطالة ———————————
  cat_cow: {
    cat: 'mobility', name: 'القطة والجمل', en: 'Cat-Cow', kind: 'reps', focus: 'upperBack',
    how: ['على إيديك وركبك.', 'شهيق: قوّس ضهرك لتحت وارفع راسك.', 'زفير: دوّر ضهرك لفوق ودخّل دقنك.'],
    mistakes: ['السرعة. خليها مع النفَس.'],
    why: 'حركة للعمود الفقري كله وتسخين ممتاز.',
    anim: { keys: [{ ...QUAD, bend: 1.1, h: -50 }, { ...QUAD, bend: -0.9, h: 18 }], props: ['mat'], tempo: 1500, hold: 400 },
  },
  child_pose: {
    cat: 'mobility', name: 'وضع الطفل', en: "Child's Pose", kind: 'hold', focus: 'lowerBack',
    how: ['اقعد على كعوبك.', 'انزل بصدرك لقدام ودراعاتك ممدودة.', 'اتنفس في ضهرك.'],
    mistakes: ['إنك تشد دراعاتك بقوة.'],
    why: 'راحة للضهر السفلي وتهدية قبل النوم.',
    anim: { keys: [{ t: 76, h: -8, a1: 92, f1: 92, a2: 90, f2: 90, l1: 52, s1: 270, l2: 50, s2: 270, ft1: 270, ft2: 270, bend: 0.25 }, { t: 74, h: -8, a1: 93, f1: 93, a2: 91, f2: 91, l1: 52, s1: 270, l2: 50, s2: 270, ft1: 270, ft2: 270, bend: 0.55 }], props: ['mat'], tempo: 2200, hold: 400 },
  },
  sphinx: {
    cat: 'mobility', name: 'أبو الهول (كوبرا خفيفة)', en: 'Sphinx', kind: 'hold', focus: 'lowerBack',
    how: ['على بطنك.', 'ارفع صدرك وانت ساند على كوعك.', 'كتافك بعيد عن ودانك.'],
    mistakes: ['إنك ترفع لحد ما وسطك يوجعك.'],
    why: 'بيعكس قعدة اليوم كله.',
    anim: { keys: [{ ...PRONE, t: 95, a1: 270, f1: 90, a2: 268, f2: 88 }, { ...PRONE, t: 120, a1: 0, f1: 90, a2: 358, f2: 88, h: 10, bend: -0.4 }], props: ['mat'], tempo: 1500, hold: 900 },
  },
  hip_flexor: {
    cat: 'mobility', name: 'إطالة الحوض', en: 'Kneeling Hip Flexor', kind: 'hold', perSide: true, focus: 'hips',
    how: ['ركبة على الأرض والتانية قدام بزاوية 90.', 'ادفع وسطك لقدام شوية وانت معتدل.', 'ارفع دراعاتك لفوق للزيادة.'],
    mistakes: ['إنك تقوّس وسطك بدل ما تدفع الحوض.'],
    why: 'القعدة الطويلة بتقصّر عضلات الحوض وتشد الضهر.',
    anim: { keys: [{ t: 180, a1: 6, f1: 10, a2: -4, f2: 4, l1: 90, s1: 0, l2: 342, s2: 270, ft2: 0 }, { t: 176, a1: 176, f1: 178, a2: 174, f2: 176, l1: 80, s1: 352, l2: 326, s2: 270, ft2: 0 }], props: ['mat'], tempo: 1400, hold: 1000 },
  },
  hamstring_seated: {
    cat: 'mobility', name: 'إطالة الخلفية', en: 'Seated Hamstring', kind: 'hold', focus: 'hamstrings',
    how: ['اقعد ورجليك ممدودة قدامك.', 'انزل بصدرك لقدام وضهرك مفرود.', 'وقف عند أول شد.'],
    mistakes: ['إنك تدوّر ضهرك عشان توصل لصوابعك.'],
    why: 'الخلفية المشدودة بتشد الضهر.',
    anim: { keys: [{ t: 180, a1: 40, f1: 60, a2: 38, f2: 58, l1: 90, s1: 90, l2: 90, s2: 90, ft1: 180, ft2: 180 }, { t: 128, a1: 98, f1: 98, a2: 96, f2: 96, l1: 90, s1: 90, l2: 90, s2: 90, ft1: 180, ft2: 180 }], props: ['mat'], solve: { hipX: 90 }, tempo: 1500, hold: 900 },
  },
  breathing: {
    cat: 'mobility', name: 'تنفس 4-6', en: 'Slow Breathing', kind: 'minutes', focus: 'core',
    how: ['اقعد أو نام مرتاح.', 'شهيق من مناخيرك 4 عدّات.', 'زفير بطيء 6 عدّات. كرر.'],
    mistakes: ['إنك تتنفس من صدرك بس. خلي بطنك تطلع.'],
    why: 'بيهدّي الجهاز العصبي، وأحسن حاجة قبل النوم.',
    anim: { keys: [{ ...SEAT, a1: 10, f1: 70, a2: 8, f2: 68 }, { ...SEAT, a1: 12, f1: 72, a2: 10, f2: 70, bend: -0.35, h: 6 }], ...SEATED, tempo: 3000, hold: 600 },
  },

  // ——————————— كارديو وتحمل ———————————
  brisk_walk: {
    cat: 'cardio', name: 'مشي سريع', en: 'Brisk Walk', kind: 'minutes', focus: 'legs',
    how: ['امشي بسرعة تخليك تتكلم بصعوبة بسيطة.', 'ضهرك مفرود وكتافك لورا.', 'من غير موبايل في إيدك.'],
    mistakes: ['إنك تبص في الموبايل وإنت ماشي.'],
    why: 'تحمّل للقلب والرئة وبيحسّن النوم.',
    anim: { keys: [{ t: 180, a1: 335, f1: 345, a2: 22, f2: 60, l1: 24, s1: 6, l2: 340, s2: 320 }, { t: 180, a1: 22, f1: 60, a2: 335, f2: 345, l1: 340, s1: 320, l2: 24, s2: 6 }], tempo: 520, hold: 0 },
  },
  march: {
    cat: 'cardio', name: 'رفع الركب في المكان', en: 'High Knees', kind: 'minutes', focus: 'core',
    how: ['اقف مفرود.', 'ارفع ركبتك لمستوى وسطك وبدّل.', 'حرّك دراعاتك عكس رجليك.'],
    mistakes: ['إنك تميل لورا.'],
    why: 'يرفع نبض القلب من غير ما تخرج من البيت.',
    anim: { keys: [{ t: 180, a1: 330, f1: 30, a2: 30, f2: 110, l1: 92, s1: 0, l2: 0, s2: 0 }, { t: 180, a1: 30, f1: 110, a2: 330, f2: 30, l1: 0, s1: 0, l2: 92, s2: 0 }], tempo: 420, hold: 0 },
  },
  jumping_jacks: {
    cat: 'cardio', name: 'جامبينج جاك', en: 'Jumping Jacks', kind: 'minutes', focus: 'legs',
    how: ['اقف ورجليك مع بعض.', 'انط وافتح رجليك ودراعاتك لفوق.', 'ارجع. لو عايزه من غير نط: افتح رجل رجل.'],
    mistakes: ['إنك تنزل على كعبك بقوة.'],
    why: 'كارديو سريع للجسم كله.',
    anim: { keys: [mirrorFront({ ...FRONT, a1: 8, f1: 6, l1: 4, s1: 2 }), mirrorFront({ ...FRONT, a1: 150, f1: 162, l1: 20, s1: 20 })], tempo: 420, hold: 60 },
  },
  mountain_climbers: {
    cat: 'cardio', name: 'متسلق الجبل', en: 'Mountain Climbers', kind: 'minutes', focus: 'core',
    how: ['وضع الضغط وإيديك تحت كتفك.', 'هات ركبة ناحية صدرك وبدّل بسرعة.', 'وسطك ثابت.'],
    mistakes: ['إن المؤخرة تطلع لفوق.'],
    why: 'كارديو + بطن مع بعض.',
    anim: { keys: [{ ...PLANK_HIGH, l1: 50, s1: 290, ft1: 20 }, { ...PLANK_HIGH, l2: 50, s2: 290, ft2: 20 }], props: ['mat'], tempo: 380, hold: 40 },
  },
  shadow_box: {
    cat: 'cardio', name: 'ملاكمة في الهوا', en: 'Shadow Boxing', kind: 'minutes', focus: 'arms',
    how: ['وقفة ملاكم: رجل قدام ورجل ورا.', 'اضرب لكمات مستقيمة بالتبادل.', 'رجّع إيدك لوشّك بعد كل لكمة.'],
    mistakes: ['إنك تقفل الكوع بعنف.'],
    why: 'كارديو ممتع وبيفرّغ الضغط.',
    anim: { keys: [{ t: 176, a1: 95, f1: 92, a2: 40, f2: 160, l1: 14, s1: 6, l2: 344, s2: 344 }, { t: 176, a1: 40, f1: 160, a2: 95, f2: 92, l1: 14, s1: 6, l2: 344, s2: 344 }], tempo: 300, hold: 120 },
  },
};

// ——— البرامج ———
const b = (id, sets, target, rest = 30) => ({ id, sets, target, rest });

const WARMUP = [b('cat_cow', 1, 8, 0), b('chin_tuck', 1, 10, 0), b('doorway_stretch', 2, 30, 10), b('neck_side', 1, 30, 10)];

const POSTURE_W1 = [b('wall_angels', 2, 8), b('ytw', 2, 6), b('scap_squeeze', 2, 12), b('chin_tuck_lying', 2, 6), b('glute_bridge', 2, 12), b('bird_dog', 2, 6), b('plank', 2, 20)];
const POSTURE_W2 = [b('wall_angels', 3, 10), b('ytw', 3, 8), b('reverse_angel', 2, 8), b('chin_tuck_lying', 3, 8), b('pushup_incline', 3, 8), b('glute_bridge', 3, 15), b('dead_bug', 3, 8), b('superman', 3, 15), b('plank', 3, 30)];
const POSTURE_MOB = [b('thoracic_ext', 2, 10), b('scap_squeeze', 2, 15), b('dead_bug', 2, 6), b('brisk_walk', 1, 20, 0)];

const STRENGTH_A = (w) => [b('squat', 3, 8 + w * 2, 60), b('pushup_incline', 3, 6 + w * 2, 60), b('glute_bridge', 3, 12 + w * 2, 45), b('ytw', 2, 8, 45), b('plank', 3, 20 + w * 10, 45)];
const STRENGTH_B = (w) => [b('lunge', 3, 6 + w * 2, 60), b(w >= 2 ? 'pushup' : 'pushup_incline', 3, w >= 2 ? 5 + w : 8 + w * 2, 60), b('hip_hinge', 3, 10 + w * 2, 45), b('chair_dips', 3, 6 + w * 2, 60), b('side_plank', 2, 15 + w * 5, 30), b('dead_bug', 2, 8, 30)];

export const PROGRAMS = [
  {
    id: 'posture14', name: 'تقويم القوام — 14 يوم', short: 'قوام 14',
    desc: 'للراس المتقدمة والكتف المدوّر والضهر. 25–40 دقيقة. أسبوع أساس وأسبوع تحمّل.',
    days: 14,
    session(day) {
      const week = day <= 7 ? 1 : 2;
      if (day === 7 || day === 14) return { title: 'يوم خفيف واسترجاع', blocks: [...WARMUP, b('child_pose', 1, 45, 0), b('brisk_walk', 1, week === 1 ? 25 : 35, 0)] };
      if (day % 2 === 1) return { title: week === 1 ? 'قوة — الأساس' : 'قوة — تحمّل أعلى', blocks: [...WARMUP, ...(week === 1 ? POSTURE_W1 : POSTURE_W2)] };
      return { title: 'حركة + مشي', blocks: [...WARMUP, ...POSTURE_MOB] };
    },
  },
  {
    id: 'strength4w', name: 'قوة من البيت — 4 أسابيع', short: 'قوة 4 أسابيع',
    desc: '3 أيام تمرين في الأسبوع (A/B) وبينهم مشي. بيزيد تدريجياً كل أسبوع.',
    days: 28,
    session(day) {
      const w = Math.floor((day - 1) / 7); // 0..3
      const dow = (day - 1) % 7; // 0..6
      if (dow === 0 || dow === 4) return { title: `أسبوع ${w + 1} — تمرين A`, blocks: [...WARMUP.slice(0, 2), ...STRENGTH_A(w)] };
      if (dow === 2) return { title: `أسبوع ${w + 1} — تمرين B`, blocks: [...WARMUP.slice(0, 2), ...STRENGTH_B(w)] };
      if (dow === 6) return { title: 'راحة كاملة', rest: true, blocks: [b('child_pose', 1, 60, 0), b('breathing', 1, 3, 0)] };
      return { title: 'مشي وحركة خفيفة', blocks: [b('brisk_walk', 1, 20 + w * 5, 0), b('cat_cow', 1, 8, 0), b('hip_flexor', 1, 30, 10)] };
    },
  },
  {
    id: 'morning10', name: 'حركة الصبح — 10 دقايق', short: 'صبح 10د',
    desc: 'بعد الفجر أو أول ما تصحى. بيفك الجسم ويصحّيك.', days: null,
    session() { return { title: 'حركة الصبح', blocks: [b('cat_cow', 1, 10, 0), b('chin_tuck', 1, 10, 0), b('wall_angels', 1, 10, 15), b('squat', 2, 10, 20), b('hip_flexor', 1, 30, 10), b('march', 1, 2, 0)] }; },
  },
  {
    id: 'desk3', name: 'بريك المكتب — 3 دقايق', short: 'بريك 3د',
    desc: 'كل ساعتين شغل على اللابتوب. بيعكس قعدة الشاشة.', days: null,
    session() { return { title: 'بريك المكتب', blocks: [b('chin_tuck', 1, 10, 0), b('scap_squeeze', 1, 12, 0), b('neck_side', 1, 20, 0), b('doorway_stretch', 1, 30, 0), b('calf_raise', 1, 15, 0)] }; },
  },
  {
    id: 'sleep8', name: 'تهدية قبل النوم — 8 دقايق', short: 'قبل النوم',
    desc: 'إطالة هادية وتنفس. ابدأها مع إشعار "ابدأ تهدّي".', days: null,
    session() { return { title: 'تهدية قبل النوم', blocks: [b('child_pose', 1, 60, 0), b('cat_cow', 1, 6, 0), b('hamstring_seated', 1, 45, 10), b('hip_flexor', 1, 30, 10), b('sphinx', 1, 30, 0), b('breathing', 1, 3, 0)] }; },
  },
  {
    id: 'cardio3w', name: 'تحمّل — 3 أسابيع', short: 'تحمّل',
    desc: 'مشي وكارديو خفيف بيزيد تدريجياً. للنَفَس وحرق الدهون.', days: 21,
    session(day) {
      const w = Math.floor((day - 1) / 7);
      if ((day - 1) % 7 === 6) return { title: 'راحة', rest: true, blocks: [b('breathing', 1, 3, 0)] };
      if (day % 2 === 1) return { title: `أسبوع ${w + 1} — مشي`, blocks: [b('brisk_walk', 1, 20 + w * 10, 0)] };
      return { title: `أسبوع ${w + 1} — كارديو في البيت`, blocks: [b('march', 2 + w, 1, 30), b('jumping_jacks', 2 + w, 1, 30), b('mountain_climbers', 2 + w, 1, 45), b('shadow_box', 2 + w, 1, 30)] };
    },
  },
];

export function programById(id) { return PROGRAMS.find((p) => p.id === id) || PROGRAMS[0]; }

export function targetLabel(block) {
  const ex = EXERCISES[block.id];
  const side = ex.perSide ? ' لكل جنب' : '';
  const sets = block.sets > 1 ? `${block.sets} × ` : '';
  if (ex.kind === 'hold') return `${sets}${block.target} ثانية${side}`;
  if (ex.kind === 'minutes') return `${sets}${block.target} دقيقة`;
  return `${sets}${block.target} عدّة${side}`;
}

/** مدة تقريبية للجلسة بالدقايق */
export function sessionMinutes(session) {
  let sec = 0;
  for (const bl of session.blocks) {
    const ex = EXERCISES[bl.id];
    const per = ex.kind === 'hold' ? bl.target * (ex.perSide ? 2 : 1) : ex.kind === 'minutes' ? bl.target * 60 : bl.target * 3.5 * (ex.perSide ? 2 : 1);
    sec += bl.sets * per + Math.max(0, bl.sets - 1) * (bl.rest || 0) + 15;
  }
  return Math.max(3, Math.round(sec / 60));
}

/** رقم يوم البرنامج من تاريخ البداية. البرامج اللي ليها مدة: بعد ما تخلص بتكرر آخر أسبوع. */
export function programDayFor(startISO, todayISO, program = PROGRAMS[0]) {
  const a = new Date(startISO + 'T00:00:00');
  const c = new Date(todayISO + 'T00:00:00');
  const diff = Math.round((c - a) / 86400000);
  if (!program.days) return Math.max(1, diff + 1);
  if (diff < 0) return 1;
  if (diff < program.days) return diff + 1;
  return program.days - 6 + ((diff - program.days) % 7);
}
