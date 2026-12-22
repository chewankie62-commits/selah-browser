'use strict';
/* Vercel serverless function: GET /api/releases
 * Static release metadata + download links (edited by the maintainer in
 * releases.json; binaries live on GitHub Releases — see PUBLISH-FREE.md).
 */
const releases = require('../releases.json');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.end(JSON.stringify(releases));
};
