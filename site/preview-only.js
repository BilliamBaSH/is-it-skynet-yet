// Only in the preview: both pages are in one file, so this shows one and hides the other.
function show() {
  const id = location.hash.slice(1);
  const spot = id && !id.startsWith('vs-') && document.getElementById(id);
  const math = !!spot && $('mathpage').contains(spot);
  if ($('mathpage').hidden === math) {
    $('mathpage').hidden = !math;
    $('front').hidden = math;
    dispatchEvent(new Event('resize'));
  }
  if (spot) spot.scrollIntoView();
  else if (!id) scrollTo(0, 0);
}

addEventListener('hashchange', show);
show();
