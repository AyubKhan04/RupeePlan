// Internet Explorer can't run this site. Written in old-style JavaScript on purpose so IE can run this file.
(function () {
  var ua = window.navigator.userAgent;
  if (document.documentMode || ua.indexOf("MSIE ") > -1 || ua.indexOf("Trident/") > -1) {
    window.onload = function () {
      document.body.innerHTML =
        '<div style="font:24px/1.5 Segoe UI,Arial,sans-serif;max-width:640px;margin:80px auto;padding:24px;color:#0b1b33">' +
        "<h1>RupeeRoute</h1><p>Please open this in Chrome, Edge or Firefox.</p></div>";
    };
  }
})();
