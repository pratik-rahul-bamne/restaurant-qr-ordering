// Maps menu items to real dish photographs in /public/dishes/.
// Uses item.image_url if set in the database; otherwise matches by dish name
// and falls back to the Veg or Non-Veg default photo.
const BY_NAME = {
  'veg steam momos': '/dishes/veg-steam-momos.jpg',
  'paneer fried momos': '/dishes/paneer-fried-momos.jpg',
  'chicken steam momos': '/dishes/chicken-steam-momos.jpg',
  'veg hakka noodles': '/dishes/veg-hakka-noodles.jpg',
  'chicken schezwan rice': '/dishes/chicken-schezwan-rice.jpg',
  'cold coffee': '/dishes/cold-coffee.jpg',
  'masala chai': '/dishes/masala-chai.jpg',
};

export function getDishImage(item) {
  if (item.image_url) return item.image_url;
  const key = (item.name || '').trim().toLowerCase();
  if (BY_NAME[key]) return BY_NAME[key];
  if (key.includes('paneer') && key.includes('momo')) return '/dishes/paneer-fried-momos.jpg';
  if (key.includes('chicken') && key.includes('momo')) return '/dishes/chicken-steam-momos.jpg';
  if (key.includes('momo')) return '/dishes/veg-steam-momos.jpg';
  if (key.includes('noodle')) return '/dishes/veg-hakka-noodles.jpg';
  if (key.includes('rice') && key.includes('chicken')) return '/dishes/chicken-schezwan-rice.jpg';
  if (key.includes('coffee')) return '/dishes/cold-coffee.jpg';
  if (key.includes('chai') || key.includes('tea')) return '/dishes/masala-chai.jpg';
  return item.veg ? '/dishes/veg-default.jpg' : '/dishes/nonveg-default.jpg';
}
