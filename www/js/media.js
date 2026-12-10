// عرض التمرين: صورة حقيقية متحركة (إطارين بيتبدّلوا) لو موجودة، وإلا الرسم المتحرك.
import { playExercise, thumbSvg } from './rig.js';
import { hasPhoto, photoSrc } from './data/photos.js';

/**
 * بيعرض التمرين جوه el ويرجع دالة إيقاف.
 * mode: 'photo' (الافتراضي لو فيه صورة) أو 'draw'.
 */
export function showExercise(el, id, ex, { paused = false, mode } = {}) {
  const usePhoto = hasPhoto(id) && mode !== 'draw';
  if (!usePhoto) return playExercise(el, { ...ex.anim, focus: ex.focus }, { paused });
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const still = paused || reduce;
  // الثبات: يبدّل مرة واحدة ويقف على الوضع النهائي. العدّات والدقايق: ذهاب وعودة على إيقاع التمرين.
  const once = ex.kind === 'hold';
  const cyc = Math.max(1400, ((ex.anim?.tempo || 1000) + (ex.anim?.hold ?? 350)) * 2);
  const cls = still ? 'still' : once ? 'once' : 'loop';
  el.innerHTML = `<div class="exphoto ${cls}" style="--cyc:${cyc}ms" role="img" aria-label="${ex.name.replace(/"/g, '')}: صورة توضيحية">
    <img src="${photoSrc(id, 0)}" alt="" decoding="async" draggable="false">
    <img class="b" src="${photoSrc(id, 1)}" alt="" decoding="async" draggable="false">
  </div>`;
  return () => {};
}

/** صورة صغيرة للقوايم */
export function exerciseThumb(id, ex) {
  if (hasPhoto(id)) return `<img class="thumb-photo" src="${photoSrc(id, 1)}" alt="" loading="lazy" decoding="async" draggable="false">`;
  return thumbSvg({ ...ex.anim, focus: ex.focus });
}
