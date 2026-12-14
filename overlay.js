import { Flight } from './js/flight.js';
const bridge = window.jetOverlay;
const layer = document.querySelector('#fly');
const flight = new Flight(
  layer,
  (action, msg) => bridge.answer(action, msg.key),
  () => bridge.hidden(),
);
bridge.display((msg) => flight.show(msg));
function updateBounds() {
  const card = layer.querySelector('.alertCard.landed');
  if (card) {
    const { x, y, width, height } = card.getBoundingClientRect();
    bridge.hitBounds({ x, y, width, height });
  }
}
new MutationObserver(updateBounds).observe(layer, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['class'],
});
layer.addEventListener('transitionend', updateBounds);
window.addEventListener('resize', updateBounds);
