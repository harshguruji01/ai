package online.webguruji.ai;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String PREFS = "hg_persistent_auth";

    private SharedPreferences authPrefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private boolean hasSavedAuth() {
        SharedPreferences p = authPrefs();
        String at = p.getString("access_token", null);
        String rt = p.getString("refresh_token", null);
        return at != null && !at.isEmpty() && rt != null && !rt.isEmpty();
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (!"guruai".equals(data.getScheme())) return;
        String fragment = data.getEncodedFragment();
        if (fragment == null || fragment.isEmpty()) fragment = data.getEncodedQuery();
        if (fragment == null || fragment.isEmpty()) return;

        String accessToken = null;
        String refreshToken = null;
        String email = "";
        String name = "";
        String userId = "";
        String avatarUrl = "";

        for (String pair : fragment.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                String k = Uri.decode(pair.substring(0, idx));
                String v = Uri.decode(pair.substring(idx + 1));
                switch (k) {
                    case "access_token": accessToken = v; break;
                    case "refresh_token": refreshToken = v; break;
                    case "email": email = v; break;
                    case "name": name = v; break;
                    case "user_id": userId = v; break;
                    case "avatar_url": avatarUrl = v; break;
                }
            }
        }

        if (accessToken != null && !accessToken.isEmpty() && refreshToken != null && !refreshToken.isEmpty()) {
            authPrefs().edit()
                .putString("access_token", accessToken)
                .putString("refresh_token", refreshToken)
                .putString("email", email)
                .putString("name", name)
                .putString("user_id", userId)
                .putString("avatar_url", avatarUrl)
                .apply();
            injectSavedSession();
        }
    }

    private void injectSavedSession() {
        if (!hasSavedAuth() || getBridge() == null || getBridge().getWebView() == null) return;
        SharedPreferences p = authPrefs();
        String at = p.getString("access_token", "");
        String rt = p.getString("refresh_token", "");
        String email = p.getString("email", "");
        String name = p.getString("name", "");
        String userId = p.getString("user_id", "");
        String avatarUrl = p.getString("avatar_url", "");

        try {
            JSONObject summary = new JSONObject();
            summary.put("id", userId);
            summary.put("email", email);
            summary.put("name", name.isEmpty() ? email.split("@")[0] : name);
            summary.put("avatar_url", avatarUrl.isEmpty() ? JSONObject.NULL : avatarUrl);
            summary.put("golden_tick", false);
            summary.put("updated_at", System.currentTimeMillis());

            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setCookie("https://webguruji.online", "hg_user_session=" + Uri.encode(summary.toString()) + "; domain=.webguruji.online; path=/; max-age=31536000; SameSite=Lax; secure");
            cm.flush();
        } catch (Exception ignored) {}

        final String js = "(function(){try{var at=" + JSONObject.quote(at) + ",rt=" + JSONObject.quote(rt) + ";" +
            "if(window.supabaseClient&&window.supabaseClient.auth&&!window.__hgAiInjected){" +
            "window.__hgAiInjected=true;" +
            "window.supabaseClient.auth.getSession().then(function(r){" +
            "if(!r||!r.data||!r.data.session){window.supabaseClient.auth.setSession({access_token:at,refresh_token:rt});}" +
            "});}}catch(e){}})();";

        WebView wv = getBridge().getWebView();
        wv.post(() -> wv.evaluateJavascript(js, null));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        CookieManager.getInstance().setAcceptCookie(true);
        handleAuthIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        CookieManager.getInstance().flush();
        if (hasSavedAuth()) {
            injectSavedSession();
        }
    }

    @Override
    public void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }
}
