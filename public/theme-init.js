// Applies saved appearance before first paint to avoid a light/dark flash.
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('ps-preferences') || '{}');
    var s = (p && p.state) || {};
    var theme = s.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    if (s.motion === 'reduced') document.documentElement.dataset.motion = 'reduced';
    if (sessionStorage.getItem('ps-visited') || localStorage.getItem('ps-visited')) document.documentElement.dataset.returning = '1';
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
  }
})();
