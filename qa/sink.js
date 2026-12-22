/* Local capture sink: logs every request, serves synthetic RSS. Test-only. */
const http = require('http');
const fs = require('fs');
const LOG = '/home/user/workspace/qa/sink-requests.log';
try { fs.unlinkSync(LOG); } catch (e) {}
const RSS = '<?xml version="1.0"?><rss version="2.0"><channel><title>Sink</title>' +
  '<item><title>Synthetic story one</title><link>http://sink.test/a</link><description>Alpha description for the capture run.</description><pubDate>' + new Date().toUTCString() + '</pubDate></item>' +
  '<item><title>Synthetic story two</title><link>http://sink.test/b</link><description>Beta description for the capture run.</description><pubDate>' + new Date().toUTCString() + '</pubDate></item>' +
  '</channel></rss>';
http.createServer((req, res) => {
  fs.appendFileSync(LOG, new Date().toISOString() + ' ' + req.method + ' ' + req.url + ' UA=' + (req.headers['user-agent'] || '-') + '\n');
  res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
  res.end(RSS);
}).listen(8091, '127.0.0.1', () => console.log('capture sink listening on http://127.0.0.1:8091'));
