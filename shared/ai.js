/* Selah AI — optional, bring-your-own-key cloud assistant.
 *
 * The offline Counsel engine is the default and needs nothing from the
 * network. If the user turns on cloud mode and stores their own provider key,
 * conversations go DIRECTLY from this device to the provider they chose —
 * there is no Selah server in between, no proxy, and no analytics. The key
 * lives in the local profile only.
 *
 * Any OpenAI-compatible chat endpoint works (OpenAI, DeepSeek, Groq, OpenRouter,
 * LM Studio, Ollama's OpenAI-compatible server, …).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SelahAI = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULTS = {
    aiEnabled: false,
    aiBaseUrl: 'https://api.openai.com/v1',
    aiApiKey: '',
    aiModel: 'gpt-4o-mini'
  };

  function sanitizeBaseUrl(raw) {
    var s = String(raw || '').trim().replace(/\/+$/, '');
    if (!s) return null;
    if (!/^https:\/\/[\w.-]+\.[a-z]{2,}(\/[\w./-]*)?$/i.test(s)) return null; /* https only, real host, path-ish */
    return s;
  }

  function isConfigured(settings) {
    var s = settings || {};
    return Boolean(s.aiEnabled && s.aiApiKey && sanitizeBaseUrl(s.aiBaseUrl) && String(s.aiModel || '').trim());
  }

  /* The exact request the main process sends — exported so tests can assert
   * what leaves the device (endpoint, headers, body) without the network. */
  function buildChatRequest(messages, settings) {
    var s = settings || {};
    var base = sanitizeBaseUrl(s.aiBaseUrl);
    if (!base) return { error: 'bad-base-url' };
    if (!s.aiApiKey || !/^[\w .-]{8,256}$/.test(String(s.aiApiKey).trim())) return { error: 'bad-key' };
    var model = String(s.aiModel || '').trim();
    if (!/^[\w .:\/-]{1,120}$/.test(model)) return { error: 'bad-model' };
    var convo = (messages || [])
      .filter(function (m) { return m && typeof m.content === 'string' && m.content.length; })
      .slice(-8)
      .map(function (m) { return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, 8000) }; });
    if (!convo.length) return { error: 'no-messages' };
    convo.unshift({
      role: 'system',
      content: 'You are the optional cloud mode of Selah Counsel, part of a small privacy-focused browser. ' +
        'Be calm, concrete, and honest about uncertainty. Keep answers short (under 180 words) unless asked for detail. ' +
        'If someone mentions suicide, self-harm, overdose, or abuse, respond with care and point to real help: ' +
        'in the US call or text 988; in Cameroon call or text 1511; in France call 3114; in the UK call Samaritans 116 123; ' +
        'elsewhere, the local emergency number. You are not a person and not a therapist; say so when it matters. ' +
        'Never claim to send or store anything: this conversation is not saved anywhere after the reply.'
    });
    return {
      url: base + '/chat/completions',
      init: {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + String(s.aiApiKey).trim(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ model: model, messages: convo, max_tokens: 700, temperature: 0.4 })
      }
    };
  }

  function extractReply(json) {
    try {
      var text = json.choices[0].message.content;
      return typeof text === 'string' && text.trim() ? text.trim() : null;
    } catch (e) { return null; }
  }

  return {
    DEFAULTS: DEFAULTS,
    sanitizeBaseUrl: sanitizeBaseUrl,
    isConfigured: isConfigured,
    buildChatRequest: buildChatRequest,
    extractReply: extractReply
  };
});
