(function () {
  var saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('fig-appearance') || '{}') || {};
  } catch (error) {
    saved = {};
  }
  var oneOf = function (allowed, value) {
    return allowed.indexOf(value) < 0 ? allowed[0] : value;
  };
  var theme = typeof saved.theme === 'string' && /^[a-z]+$/.test(saved.theme) ? saved.theme : 'coral';
  var style = oneOf(['glass', 'soft', 'plain'], saved.style);
  var mode = oneOf(['light', 'dark', 'system'], saved.mode);
  if (mode === 'system') mode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-style', style);
  root.setAttribute('data-mode', mode);
  var vars = theme === 'custom' && saved.vars ? saved.vars[mode] : null;
  for (var name in vars) {
    if (name.indexOf('--') === 0 && typeof vars[name] === 'string') root.style.setProperty(name, vars[name]);
  }
})();
