/* Sample Chrome Manifest V3 content script loaded by Selah via session.loadExtension() */
(function () {
  if (document.documentElement.dataset.selahSampleExt) return;
  document.documentElement.dataset.selahSampleExt = '1';
})();
