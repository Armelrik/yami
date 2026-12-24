package bf.yami.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.content.ComponentName;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Build;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.shadows.ShadowPackageManager;

import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.TimeUnit;

/** L'application doit s'ouvrir et lancer le site, quelle que soit la version d'Android. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {24, 28, 30, 31, 34, 35})
public class LancementTest {
    private static final String CHROME = "com.android.chrome";

    @Before
    public void preparer() throws Exception {
        var n = LauncherActivity.class.getDeclaredField("sLauncherActivitiesAlive");
        n.setAccessible(true);
        n.setInt(null, 0);

        ShadowPackageManager pm = shadowOf(RuntimeEnvironment.getApplication().getPackageManager());
        PackageInfo p = new PackageInfo();
        p.packageName = CHROME;
        p.versionCode = 700000000;
        p.applicationInfo = new ApplicationInfo();
        p.applicationInfo.packageName = CHROME;
        p.signatures = new Signature[] {new Signature("00")};
        if (Build.VERSION.SDK_INT >= 28) {
            p.signingInfo = Shadow.newInstanceOf(SigningInfo.class);
            shadowOf(p.signingInfo).setSignatures(p.signatures);
        }
        pm.installPackage(p);
        ComponentName page = new ComponentName(CHROME, "Page");
        pm.addActivityIfNotPresent(page);
        IntentFilter web = new IntentFilter(Intent.ACTION_VIEW);
        web.addCategory(Intent.CATEGORY_BROWSABLE);
        web.addCategory(Intent.CATEGORY_DEFAULT);
        web.addDataScheme("https");
        web.addDataScheme("http");
        pm.addIntentFilterForActivity(page, web);
    }

    private Intent ouvrir(Intent i) {
        var a = Robolectric.buildActivity(Lancement.class, i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        shadowOf(a.get()).setIsTaskRoot(true);
        a.setup();
        assertFalse("fermée dès l'ouverture", a.get().isFinishing());
        ShadowLooper.idleMainLooper(5, TimeUnit.SECONDS);
        Intent suite = shadowOf(a.get()).getNextStartedActivity();
        assertNotNull("le site n'est pas lancé", suite);
        assertTrue("l'écran de lancement reste ouvert", a.get().isFinishing());
        return suite;
    }

    @Test
    public void ouvreLeSite() {
        Intent i = ouvrir(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER));
        assertEquals("https://yami-silk-alpha.vercel.app/", i.getDataString());
    }

    @Test
    public void ouvreUnRaccourci() {
        String url = "https://yami-silk-alpha.vercel.app/pro";
        assertEquals(url, ouvrir(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))).getDataString());
    }

    /** La bibliothèque l'active à l'ouverture et échoue si elle manque. */
    @Test
    public void declareLaGestionDesDonnees() throws Exception {
        var app = RuntimeEnvironment.getApplication();
        assertNotNull(app.getPackageManager()
                .getActivityInfo(new ComponentName(app, ManageDataLauncherActivity.class), 0));
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    @Config(sdk = {34}, qualifiers = "w360dp-h780dp-xhdpi")
    public void dessineLEcran() throws Exception {
        EcranLancement d = (EcranLancement) RuntimeEnvironment.getApplication().getDrawable(R.drawable.splash);
        int l = d.getIntrinsicWidth(), h = d.getIntrinsicHeight();
        Bitmap b = Bitmap.createBitmap(l, h, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, l, h);
        for (int ms = 0; ms <= EcranLancement.DUREE; ms += 100) {
            d.placer(ms);
            d.draw(new Canvas(b));
            assertEquals(0xFFE4000D, b.getPixel(2, 2));
            File f = new File(String.format("build/lancement-%04d.png", ms));
            try (FileOutputStream o = new FileOutputStream(f)) {
                b.compress(Bitmap.CompressFormat.PNG, 100, o);
            }
        }
    }
}
