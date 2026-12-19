package com.logisproafrica.app;

import static org.junit.Assert.*;
import android.app.Instrumentation;
import android.content.Context;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ClientScannerTest {
    private String read(Context source, String name) throws Exception {
        try (InputStream input = source.getAssets().open(name)) {
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    @Test
    public void verifyPackagedFacesAndClientChecks() throws Exception {
        Instrumentation runner = InstrumentationRegistry.getInstrumentation();
        Context app = runner.getTargetContext();
        assertEquals("com.logisproafrica.app.test", app.getPackageName());
        StringBuilder js = new StringBuilder("(()=>{try{\n");
        for (String file : new String[]{"cases-core.js", "cases-people.js", "logis-crm.js"})
            js.append(read(app, "public/" + file)).append("\n");
        js.append(read(runner.getContext(), "client-check.js"));
        js.append("\n}catch(e){return String(e)}})()");
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        AtomicReference<WebView> view = new AtomicReference<>();
        runner.runOnMainSync(() -> {
            WebView web = new WebView(app);
            view.set(web);
            web.getSettings().setBlockNetworkLoads(true);
            web.getSettings().setJavaScriptEnabled(true);
            web.evaluateJavascript(js.toString(), value -> { result.set(value); done.countDown(); });
        });
        try {
            assertTrue(done.await(45, TimeUnit.SECONDS));
            assertEquals("\"OK\"", result.get());
        } finally {
            runner.runOnMainSync(() -> view.get().destroy());
        }
    }
}
