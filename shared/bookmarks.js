/* Netscape bookmark HTML import/export used by Chrome, Edge, Firefox and
 * many other browsers. Imported links are restricted to http(s) URLs.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SelahBookmarks = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function decode(value) {
    return String(value || '')
      .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
  }

  function escapeHtml(value) {
    return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function parseNetscape(html) {
    const input = String(html || '');
    const tokens = input.match(/<h3\b[^>]*>[\s\S]*?<\/h3>|<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];
    const entries = [];
    const folders = [];
    for (const token of tokens) {
      if (/^<h3\b/i.test(token)) {
        const name = decode(token.replace(/<[^>]+>/g, '')).trim();
        if (name) folders.push(name.slice(0, 48));
        continue;
      }
      const hrefMatch = token.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!hrefMatch) continue;
      const url = decode(hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '').trim();
      let parsed;
      try { parsed = new URL(url); } catch (e) { continue; }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const title = decode(token.replace(/<[^>]+>/g, '')).trim().slice(0, 180) || parsed.hostname;
      entries.push({ title, url: parsed.href, folder: folders[folders.length - 1] || 'Imported' });
    }
    return entries;
  }

  function exportNetscape(bookmarks, title) {
    const groups = new Map();
    for (const b of bookmarks || []) {
      let url;
      try { url = new URL(b.url); } catch (e) { continue; }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      const folder = String(b.folder || 'Bookmarks').slice(0, 48);
      if (!groups.has(folder)) groups.set(folder, []);
      groups.get(folder).push({ title: b.title || url.hostname, url: url.href });
    }
    const rows = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      '<TITLE>' + escapeHtml(title || 'Selah Bookmarks') + '</TITLE>', '<H1>' + escapeHtml(title || 'Selah Bookmarks') + '</H1>', '<DL><p>'];
    for (const [folder, links] of groups) {
      rows.push('<DT><H3>' + escapeHtml(folder) + '</H3>', '<DL><p>');
      for (const link of links) rows.push('<DT><A HREF="' + escapeHtml(link.url) + '">' + escapeHtml(link.title) + '</A>');
      rows.push('</DL><p>');
    }
    rows.push('</DL><p>');
    return rows.join('\n') + '\n';
  }

  return { parseNetscape, exportNetscape };
});
