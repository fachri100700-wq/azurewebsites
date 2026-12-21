(function () {
  var text = document.getElementById('reportDate');
  var picker = document.getElementById('nativePicker');
  var btn = document.getElementById('openPicker');
  if (!text) return;

  // Auto-format jadi dd/mm/yyyy saat mengetik
  text.addEventListener('input', function (e) {
    if (e.inputType && e.inputType.indexOf('delete') === 0) return;
    var d = text.value.replace(/\D/g, '').slice(0, 8);
    var out = d.slice(0, 2);
    if (d.length > 2) out += '/' + d.slice(2, 4);
    if (d.length > 4) out += '/' + d.slice(4);
    text.value = out;
  });

  // Ikon kalender membuka date picker bawaan browser
  btn.addEventListener('click', function () {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.value);
    if (m) picker.value = m[3] + '-' + m[2] + '-' + m[1];
    if (typeof picker.showPicker === 'function') {
      try { picker.showPicker(); return; } catch (err) {}
    }
    picker.focus();
    picker.click();
  });

  picker.addEventListener('change', function () {
    if (!picker.value) return;
    var p = picker.value.split('-');
    text.value = p[2] + '/' + p[1] + '/' + p[0];
    text.focus();
  });
})();
