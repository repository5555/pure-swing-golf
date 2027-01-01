// The bag: tap the club behind the ball (or its name under the pad) and there they all are, in one short list with nothing to scroll.
// Tap one and it's in his hands and the list's gone. At the foot of it, how the face is laid and how the feet are set: drag either.
const $ = (id) => document.getElementById(id);
let api = null;
let shut = 0;

/** o: { clubs, now(): which one's in hand, pick(i), yards(club), ready() } */
export function makeBag(o) {
  api = o;
  $('bag').append($('setup'));
  const list = $('bagList');
  list.innerHTML = o.clubs.map((c, i) => `<button data-i="${i}" role="option"><b>${c.name}</b><span></span></button>`).join('');
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    navigator.vibrate?.(4);
    if (+b.dataset.i !== o.now()) o.pick(+b.dataset.i);
    openBag(false);
  });
  // (touch anything else and it's put away)
  document.addEventListener('pointerdown', (e) => {
    if (!bagOpen() || e.target.closest('#bag, #pfClub')) return;
    shut = performance.now();
    openBag(false);
  }, true);
}
export const bagOpen = () => document.body.classList.contains('bag-open');
export function openBag(on) {
  if (on && (!api.ready() || performance.now() - shut < 300)) return;
  document.body.classList.toggle('bag-open', on);
  if (on) syncBag();
}
/** Which one's lit, and how far each goes from here. */
export function syncBag() {
  if (!api || !bagOpen()) return;
  for (const b of $('bagList').children) {
    const i = +b.dataset.i;
    b.classList.toggle('on', i === api.now());
    b.setAttribute('aria-selected', String(i === api.now()));
    b.lastElementChild.textContent = api.yards(api.clubs[i]);
  }
}
