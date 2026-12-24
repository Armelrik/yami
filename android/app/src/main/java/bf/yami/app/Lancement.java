package bf.yami.app;

import android.animation.ValueAnimator;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.animation.LinearInterpolator;
import android.widget.ImageView;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Joue l'écran de lancement, puis ouvre le site. */
public final class Lancement extends LauncherActivity {
    private static final long RELAIS = 3000;
    private final Handler attente = new Handler(Looper.getMainLooper());
    private ValueAnimator animation;
    private boolean lance;

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        if (isFinishing()) return;
        ImageView vue = new ImageView(this);
        vue.setScaleType(getSplashImageScaleType());
        EcranLancement ecran = (EcranLancement) getDrawable(R.drawable.splash);
        vue.setImageDrawable(ecran);
        vue.setContentDescription(getString(R.string.app_name));
        setContentView(vue);
        // Animations coupées dans les réglages du téléphone : on montre le dessin complet.
        if (Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled()) {
            attente.postDelayed(this::launchTwa, 900);
            return;
        }
        ecran.placer(0);
        animation = ValueAnimator.ofInt(0, EcranLancement.DUREE);
        animation.setDuration(EcranLancement.DUREE);
        animation.setInterpolator(new LinearInterpolator());
        animation.addUpdateListener(a -> ecran.placer((int) a.getAnimatedValue()));
        animation.start();
        attente.postDelayed(this::launchTwa, EcranLancement.DUREE + 100);
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        return false;
    }

    @Override
    protected ImageView.ScaleType getSplashImageScaleType() {
        return ImageView.ScaleType.CENTER;
    }

    @Override
    protected void launchTwa() {
        lance = true;
        super.launchTwa();
    }

    /**
     * La bibliothèque ferme cet écran avant que le navigateur soit dessiné, ce qui laisse voir
     * l'accueil du téléphone. Il reste donc dessous, le temps d'être recouvert.
     */
    @Override
    public void finish() {
        if (!lance) {
            super.finish();
            return;
        }
        lance = false;
        attente.postDelayed(this::finish, RELAIS);
    }

    @Override
    protected void onRestart() {
        lance = false;
        super.onRestart();
    }

    @Override
    protected void onDestroy() {
        if (animation != null) animation.cancel();
        attente.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
