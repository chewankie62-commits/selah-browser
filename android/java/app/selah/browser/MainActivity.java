package app.selah.browser;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

/**
 * Selah for Android — a Chromium WebView browser.
 *
 * The Pure Web Guard checks every request against a local domain list and a
 * local search-query vocabulary before it leaves the device; strict SafeSearch
 * is enforced for the engines that support it and YouTube runs in Restricted
 * Mode. The Guard is a local fence, not a guarantee; nothing is uploaded
 * anywhere by this app itself.
 */
public class MainActivity extends Activity {

  private static final int COLOR_PAPER = Color.parseColor("#f4f3ed");
  private static final int COLOR_SURFACE = Color.parseColor("#fcfbf8");
  private static final int COLOR_INK = Color.parseColor("#202720");
  private static final int COLOR_MUTED = Color.parseColor("#8a948b");
  private static final int COLOR_GREEN = Color.parseColor("#355c49");
  private static final int COLOR_DANGER = Color.parseColor("#b93f34");
  private static final String HOME_URL = "file:///android_asset/home.html";

  private WebView web;
  private EditText urlBox;
  private TextView guardBadge;

  private final Set<String> blockedDomains = new HashSet<String>();
  private final List<String[]> querySignals = new ArrayList<String[]>(); /* {category, keyword} */

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    loadBlockList();
    loadQuerySignals();
    buildUi();
    enforceYouTubeRestricted();

    String start = HOME_URL;
    Intent inbound = getIntent();
    if (inbound != null && inbound.getData() != null) {
      String scheme = inbound.getData().getScheme();
      if ("http".equals(scheme) || "https".equals(scheme)) start = inbound.getData().toString();
    }
    web.loadUrl(start);
  }

  private void loadBlockList() {
    try {
      InputStream in = getAssets().open("guard-blocklist.json");
      StringBuilder sb = new StringBuilder();
      byte[] buf = new byte[8192];
      int n;
      while ((n = in.read(buf)) > 0) {
        sb.append(new String(buf, 0, n, "UTF-8"));
      }
      in.close();

      JSONObject obj = new JSONObject(sb.toString());
      Iterator<String> keys = obj.keys();
      while (keys.hasNext()) {
        JSONArray list = obj.getJSONArray(keys.next());
        for (int i = 0; i < list.length(); i++) {
          blockedDomains.add(list.getString(i).toLowerCase());
        }
      }
    } catch (Exception e) {
      android.util.Log.w("Selah", "Could not load Guard list: " + e.getMessage());
    }
  }

  private void loadQuerySignals() {
    try {
      InputStream in = getAssets().open("guard-query-signals.json");
      StringBuilder sb = new StringBuilder();
      byte[] buf = new byte[8192];
      int n;
      while ((n = in.read(buf)) > 0) {
        sb.append(new String(buf, 0, n, "UTF-8"));
      }
      in.close();

      JSONObject obj = new JSONObject(sb.toString());
      Iterator<String> keys = obj.keys();
      while (keys.hasNext()) {
        String category = keys.next();
        JSONArray list = obj.getJSONArray(category);
        for (int i = 0; i < list.length(); i++) {
          querySignals.add(new String[] { category, list.getString(i).toLowerCase() });
        }
      }
    } catch (Exception e) {
      android.util.Log.w("Selah", "Could not load query signals: " + e.getMessage());
    }
  }

  /* Search queries headed to a search engine with blocked vocabulary are
   * stopped before they leave the device, mirroring the desktop Guard. */
  private String blockedQueryCategory(String url) {
    try {
      Uri u = Uri.parse(url);
      String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
      if (host.startsWith("www.")) host = host.substring(4);
      boolean isSearchEngine = host.endsWith("duckduckgo.com") || host.endsWith("bing.com")
          || host.endsWith("google.com") || host.endsWith("search.brave.com")
          || host.endsWith("search.yahoo.com") || host.endsWith("yandex.com")
          || host.endsWith("startpage.com");
      if (!isSearchEngine) return null;
      String q = (u.getQueryParameter("q") != null ? u.getQueryParameter("q") : "")
          + " " + (u.getQueryParameter("text") != null ? u.getQueryParameter("text") : "")
          + " " + (u.getQueryParameter("p") != null ? u.getQueryParameter("p") : "")
          + " " + (u.getQueryParameter("query") != null ? u.getQueryParameter("query") : "");
      q = q.toLowerCase();
      if (q.trim().isEmpty()) return null;
      for (String[] signal : querySignals) {
        if (q.contains(signal[1])) return signal[0];
      }
    } catch (Exception e) { /* fall through */ }
    return null;
  }

  private boolean isBlockedHost(String host) {
    if (host == null) return false;
    String h = host.toLowerCase();
    if (h.startsWith("www.")) h = h.substring(4);
    for (String rule : blockedDomains) {
      if (h.equals(rule) || h.endsWith("." + rule)) return true;
    }
    return false;
  }

  /* YouTube Restricted Mode is cookie-based — set the documented PREF flag
   * once at startup (merging over any existing flags is unnecessary on a
   * fresh app session; YouTube merges server-side when signed out). */
  private void enforceYouTubeRestricted() {
    try {
      CookieManager.getInstance().setCookie(".youtube.com", "PREF=f2=8000000; Path=/; Secure");
      CookieManager.getInstance().setCookie(".youtube-nocookie.com", "PREF=f2=8000000; Path=/; Secure");
      CookieManager.getInstance().flush();
    } catch (Exception e) { /* cookie store unavailable — skip */ }
  }

  /* Strict SafeSearch for every engine the desktop enforces. */
  private String enforceSafeSearch(String url) {
    try {
      Uri u = Uri.parse(url);
      String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
      if (host.startsWith("www.")) host = host.substring(4);
      String path = u.getPath() == null ? "" : u.getPath();

      Uri.Builder b = u.buildUpon();
      if (host.endsWith("duckduckgo.com")) {
        b.appendQueryParameter("kp", "1");
      } else if (host.equals("bing.com") && path.startsWith("/search")) {
        b.appendQueryParameter("adlt", "strict");
      } else if (host.endsWith("google.com")) {
        String tbm = u.getQueryParameter("tbm");
        String udm = u.getQueryParameter("udm");
        boolean images = "isch".equals(tbm) || "2".equals(udm) || path.startsWith("/imgres");
        if (path.startsWith("/search") || path.startsWith("/imgres")) {
          b.appendQueryParameter("safe", "active");
        } else if (images) {
          b.appendQueryParameter("safe", "active");
        } else {
          return url;
        }
      } else if (host.equals("search.brave.com") && path.startsWith("/search")) {
        b.appendQueryParameter("safesearch", "strict");
      } else if (host.endsWith("search.yahoo.com")
          && (u.getQueryParameter("p") != null || u.getQueryParameter("q") != null)) {
        b.appendQueryParameter("vm", "r");
      } else if ((host.endsWith("yandex.com") || host.equals("ya.ru")) && path.startsWith("/search")) {
        b.appendQueryParameter("family", "yes");
      } else if (host.equals("startpage.com") && path.startsWith("/sp/search")) {
        b.appendQueryParameter("cat", "web");
        b.appendQueryParameter("plop", "1");
      } else {
        return url;
      }
      return b.build().toString();
    } catch (Exception e) {
      return url;
    }
  }

  private void buildUi() {
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(COLOR_PAPER);

    /* ── Toolbar ─────────────────────────────────────────────── */
    LinearLayout bar = new LinearLayout(this);
    bar.setOrientation(LinearLayout.HORIZONTAL);
    bar.setBackgroundColor(COLOR_SURFACE);
    bar.setPadding(dp(8), dp(6), dp(8), dp(6));
    bar.setGravity(Gravity.CENTER_VERTICAL);

    Button back = navButton("‹");
    Button fwd = navButton("›");
    Button reload = navButton("⟳");
    Button home = navButton("⌂");

    urlBox = new EditText(this);
    urlBox.setSingleLine(true);
    urlBox.setTextSize(13);
    urlBox.setHint("Search the web safely");
    urlBox.setTextColor(COLOR_INK);
    urlBox.setHintTextColor(COLOR_MUTED);
    urlBox.setBackgroundResource(android.R.drawable.edit_text);
    LinearLayout.LayoutParams urlLp =
        new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
    urlLp.setMargins(dp(6), 0, dp(6), 0);
    urlBox.setLayoutParams(urlLp);
    urlBox.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
    urlBox.setInputType(android.text.InputType.TYPE_CLASS_TEXT
        | android.text.InputType.TYPE_TEXT_VARIATION_URI);
    urlBox.setOnEditorActionListener(new android.widget.TextView.OnEditorActionListener() {
      @Override
      public boolean onEditorAction(android.widget.TextView v, int actionId, android.view.KeyEvent event) {
        /* Accept any IME action and the plain Enter key; some keyboards send
         * actionId 0. A null actionId with a key event is the hardware path. */
        if (event == null || event.getAction() == android.view.KeyEvent.ACTION_DOWN
            || actionId == EditorInfo.IME_ACTION_SEARCH
            || actionId == EditorInfo.IME_ACTION_GO
            || actionId == EditorInfo.IME_NULL) {
          String q = urlBox.getText().toString().trim();
          if (!q.isEmpty()) {
            go(q);
            return true;
          }
        }
        return false;
      }
    });

    guardBadge = new TextView(this);
    guardBadge.setText("Guard");
    guardBadge.setTextColor(Color.WHITE);
    guardBadge.setTextSize(11);
    guardBadge.setPadding(dp(8), dp(3), dp(8), dp(3));
    guardBadge.setBackgroundColor(COLOR_GREEN);

    back.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { if (web.canGoBack()) web.goBack(); }
    });
    fwd.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { if (web.canGoForward()) web.goForward(); }
    });
    reload.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { web.reload(); }
    });
    home.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { web.loadUrl(HOME_URL); }
    });

    bar.addView(back);
    bar.addView(fwd);
    bar.addView(reload);
    bar.addView(home);
    bar.addView(urlBox);
    bar.addView(guardBadge);
    root.addView(bar,
        new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    /* ── Progress bar ────────────────────────────────────────── */
    ProgressBar progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    progress.setProgressTintList(android.content.res.ColorStateList.valueOf(COLOR_GREEN));
    progress.setMax(100);
    root.addView(progress,
        new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

    /* ── Web view ────────────────────────────────────────────── */
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setLoadWithOverviewMode(true);
    s.setUseWideViewPort(true);
    s.setBuiltInZoomControls(true);
    s.setDisplayZoomControls(false);
    s.setSupportZoom(true);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setGeolocationEnabled(false);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);

    web.setWebChromeClient(new android.webkit.WebChromeClient() {
      @Override
      public void onProgressChanged(WebView view, int newProgress) {
        progress.setProgress(newProgress);
        progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
      }
    });

    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri u = request.getUrl();
        String scheme = u.getScheme() == null ? "" : u.getScheme();
        if (!scheme.equals("http") && !scheme.equals("https")) return true;
        String target = enforceSafeSearch(u.toString());
        if (!target.equals(u.toString())) {
          view.loadUrl(target);
          return true;
        }
        return false;
      }

      @Override
      public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri u = request.getUrl();
        String host = u.getHost();
        if (isBlockedHost(host)) {
          try {
            return new WebResourceResponse("text/html", "utf-8", 403, "Blocked", null,
                getAssets().open("blocked.html"));
          } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null,
                new ByteArrayInputStream("Blocked".getBytes()));
          }
        }
        if ("http".equals(u.getScheme()) || "https".equals(u.getScheme())) {
          String queryCategory = blockedQueryCategory(u.toString());
          if (queryCategory != null) {
            try {
              return new WebResourceResponse("text/html", "utf-8", 403, "Blocked", null,
                  getAssets().open("blocked.html"));
            } catch (Exception e) {
              return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null,
                  new ByteArrayInputStream("Blocked".getBytes()));
            }
          }
        }
        return null;
      }

      @Override
      public void onPageFinished(WebView view, String url) {
        boolean isHome = url.startsWith("file:///android_asset/");
        urlBox.setText(isHome ? "" : url);
        boolean blocked = isBlockedHost(url);
        guardBadge.setText(blocked ? "!" : "Guard");
        guardBadge.setBackgroundColor(blocked ? COLOR_DANGER : COLOR_GREEN);
      }
    });

    web.setDownloadListener(new android.webkit.DownloadListener() {
      @Override
      public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                  String mimeType, long contentLength) {
        try {
          DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
          req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
          DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
          if (dm != null) dm.enqueue(req);
        } catch (Exception e) {
          android.util.Log.w("Selah", "download failed: " + e.getMessage());
        }
      }
    });

    root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
    setContentView(root);
  }

  /* Address-bar entry: full URLs go straight there; domain-like inputs get an
   * https prefix; anything else becomes a strict-safe DuckDuckGo search. */
  private void go(String input) {
    String q = input.trim();
    String target;
    if (q.startsWith("http://") || q.startsWith("https://")) {
      target = q;
    } else if (q.matches("^\\S+\\.[a-zA-Z]{2,}(/.*)?$")) {
      target = "https://" + q;
    } else {
      target = "https://duckduckgo.com/?q=" + Uri.encode(q) + "&kp=1";
    }
    target = enforceSafeSearch(target);
    web.loadUrl(target);
  }

  private Button navButton(String glyph) {
    Button b = new Button(this);
    b.setText(glyph);
    b.setTextSize(16);
    b.setPadding(dp(10), 0, dp(10), 0);
    b.setTextColor(COLOR_GREEN);
    b.setBackgroundColor(Color.TRANSPARENT);
    b.setBackground(null);
    b.setMinWidth(0);
    b.setMinimumWidth(0);
    b.setMinimumHeight(0);
    return b;
  }

  private int dp(int v) {
    return Math.round(v * getResources().getDisplayMetrics().density);
  }

  @Override
  public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack();
    else super.onBackPressed();
  }

  @Override
  protected void onDestroy() {
    if (web != null) {
      web.destroy();
      web = null;
    }
    super.onDestroy();
  }
}
