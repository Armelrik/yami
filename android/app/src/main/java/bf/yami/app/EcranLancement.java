package bf.yami.app;

import android.content.res.Resources;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.AttributeSet;
import android.util.DisplayMetrics;

import androidx.core.graphics.PathParser;

import org.xmlpull.v1.XmlPullParser;

/**
 * Écran de lancement : « yami » s'écrit lettre par lettre, puis deux roues de moto tirent le
 * sourire de gauche à droite. Sans animation, le dessin est complet : c'est cette image que le
 * navigateur reprend pendant le chargement du site.
 */
public final class EcranLancement extends Drawable {
    /** Durée de l'animation, en millisecondes. */
    static final int DUREE = 2600;

    // Tracés de public/yami.svg, dont le cadre commence en (210, 240) et mesure 1120 × 530.
    private static final String Y_SOURIRE = "M215 410C203 315 337 311 331 398Q325 500 363 497C420 497 380 382 420 352C454 323 513 339 510 401Q498 525 471 619C594 713 762 722 878 627C904 605 941 642 912 670C798 804 565 798 462 655C399 821 174 722 227 629Q262 584 313 625Q371 666 390 569C297 621 225 547 215 410";
    private static final String A = "M675 448C674 407 636 411 602 427C546 451 504 400 560 357C626 313 768 319 774 442L776 549C779 628 693 640 677 581C608 653 486 617 511 515Q536 426 675 448M672 499C653 480 597 492 604 525C614 558 672 542 672 499";
    private static final String M = "M788 559L787 397C787 338 855 315 889 368C930 315 995 332 1027 375C1082 298 1194 339 1198 437L1204 561C1205 639 1097 638 1098 563L1098 475C1098 426 1046 425 1046 475L1047 563C1047 642 947 641 947 567L946 475C946 423 893 426 893 473L894 562C894 634 788 635 788 559";

    // Gestes de l'écriture : un trait épais suit ces lignes, découpé à la forme de la lettre.
    private static final String[] GESTES = {
        "M272 350C272 520 290 570 355 545C420 520 455 460 455 340C450 560 430 750 330 725C260 705 235 680 262 625",
        "M550 400C640 330 728 350 728 450L728 600L728 480C620 440 540 500 560 560C590 620 690 600 728 520",
        "M841 620L840 400C850 340 990 330 996 430L996 620L996 430C1000 340 1140 330 1148 430L1152 625",
        "M1273 355L1273 630",
    };
    private static final int[] DEBUT = {0, 380, 700, 1100};
    private static final int[] FIN = {420, 740, 1140, 1280};
    private static final int POINT = 1260, SOURIRE = 1400, SOURIRE_FIN = 2150;
    private static final float ROUE = 46, EMPATTEMENT = 150;

    private final Paint trait = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path[] lettres = new Path[4];
    private final PathMeasure[] gestes = new PathMeasure[4];
    private final Path sourire = new Path();
    private final PathMeasure route = new PathMeasure();
    private final Path tampon = new Path();
    private final float[] position = new float[2];
    private Typeface police = Typeface.DEFAULT_BOLD;
    private String slogan = "", version = "", mention = "";
    private int fond, creme, largeur, hauteur;
    private float dp = 1;
    private int temps = DUREE;

    @Override
    public void inflate(Resources r, XmlPullParser parser, AttributeSet attrs, Resources.Theme t) {
        DisplayMetrics ecran = r.getDisplayMetrics();
        largeur = ecran.widthPixels;
        hauteur = ecran.heightPixels;
        dp = ecran.density;
        fond = r.getColor(R.color.rouge, t);
        creme = r.getColor(R.color.logo, t);
        slogan = r.getString(R.string.slogan);
        version = r.getString(R.string.version, BuildConfig.VERSION_NAME);
        mention = r.getString(R.string.mention);
        if (Build.VERSION.SDK_INT >= 26) police = r.getFont(R.font.nunito);

        Path y = PathParser.createPathFromPathData(Y_SOURIRE);
        Path bas = new Path();
        bas.addRect(464, 614, 960, 820, Path.Direction.CW);
        sourire.op(y, bas, Path.Op.INTERSECT);
        lettres[0] = new Path();
        lettres[0].op(y, bas, Path.Op.DIFFERENCE);
        lettres[1] = PathParser.createPathFromPathData(A);
        lettres[1].setFillType(Path.FillType.EVEN_ODD);
        lettres[2] = PathParser.createPathFromPathData(M);
        lettres[3] = new Path();
        lettres[3].addRoundRect(new RectF(1220, 362, 1326, 623), 53, 53, Path.Direction.CW);
        for (int i = 0; i < 4; i++) {
            gestes[i] = new PathMeasure(PathParser.createPathFromPathData(GESTES[i]), false);
        }
        route.setPath(PathParser.createPathFromPathData(
                "M400 640C520 770 760 800 880 712C950 670 1020 712 1100 712L2600 712"), false);
    }

    /** Place l'animation à cet instant ; DUREE donne le dessin complet. */
    void placer(int ms) {
        temps = ms;
        invalidateSelf();
    }

    @Override
    public void draw(Canvas c) {
        Rect b = getBounds();
        c.drawColor(fond);
        float x = b.exactCenterX();
        float l = Math.min(b.width() * 0.56f, 260 * dp), k = l / 1120, h = 530 * k;
        float haut = b.top + b.height() * 0.44f - h / 2;

        trait.setAlpha(255);
        trait.setColor(creme);
        c.save();
        c.translate(x - l / 2, haut);
        c.scale(k, k);
        c.translate(-210, -240);
        for (int i = 0; i < 4; i++) ecrire(c, i);
        c.drawCircle(1266, 298, 54 * rebond(part(POINT, POINT + 180)), trait);
        tirer(c, (b.right - (x - l / 2)) / k + 210);
        c.restore();

        trait.setTypeface(police);
        trait.setTextAlign(Paint.Align.CENTER);
        texte(c, slogan, x, haut + h + 44 * dp, 17, b.width(), part(2000, 2300));
        texte(c, mention, x, b.bottom - 84 * dp, 16, b.width(), part(2150, 2450));
        texte(c, version, x, b.bottom - 60 * dp, 13, b.width(), part(2250, 2550));
    }

    private void ecrire(Canvas c, int i) {
        float p = part(DEBUT[i], FIN[i]);
        if (p <= 0) return;
        if (p >= 1) {
            c.drawPath(lettres[i], trait);
            return;
        }
        tampon.rewind();
        gestes[i].getSegment(0, gestes[i].getLength() * p, tampon, true);
        c.save();
        c.clipPath(lettres[i]);
        trait.setStyle(Paint.Style.STROKE);
        trait.setStrokeCap(Paint.Cap.ROUND);
        trait.setStrokeJoin(Paint.Join.ROUND);
        trait.setStrokeWidth(130);
        c.drawPath(tampon, trait);
        trait.setStyle(Paint.Style.FILL);
        c.restore();
    }

    /** Les roues suivent la courbe du sourire, le déroulent, puis filent hors de l'écran. */
    private void tirer(Canvas c, float bord) {
        if (temps < SOURIRE) return;
        float avance = (temps - SOURIRE) / (float) (SOURIRE_FIN - SOURIRE);
        // Départ souple, puis accélération après le sourire.
        float d = 560 * avance + 620 * Math.max(0, avance - 0.75f) * Math.max(0, avance - 0.75f) * 8;
        route.getPosTan(Math.min(d, route.getLength()), position, null);
        float ax = position[0], ay = position[1];
        c.save();
        c.clipRect(0, 0, temps >= DUREE ? 5000 : ax, 2000);
        c.drawPath(sourire, trait);
        c.restore();
        if (temps >= DUREE || ax - ROUE > bord) return;

        route.getPosTan(Math.min(d + EMPATTEMENT, route.getLength()), position, null);
        trait.setStyle(Paint.Style.STROKE);
        trait.setStrokeCap(Paint.Cap.ROUND);
        // Traits de vitesse derrière la moto.
        trait.setStrokeWidth(9);
        if (ax > 930) {
            c.drawLine(ax - 200, ay - 22, ax - 75, ay - 22, trait);
            c.drawLine(ax - 150, ay + 22, ax - 70, ay + 22, trait);
        }
        roue(c, ax, ay, d);
        roue(c, position[0], position[1], d);
        trait.setStrokeWidth(14);
        c.drawLine(ax, ay, position[0], position[1], trait);
        trait.setStyle(Paint.Style.FILL);
    }

    private void roue(Canvas c, float x, float y, float d) {
        trait.setStyle(Paint.Style.FILL);
        trait.setColor(fond);
        c.drawCircle(x, y, ROUE + 10, trait);
        trait.setColor(creme);
        trait.setStyle(Paint.Style.STROKE);
        trait.setStrokeWidth(16);
        c.drawCircle(x, y, ROUE - 8, trait);
        trait.setStrokeWidth(6);
        for (int i = 0; i < 5; i++) {
            double a = d / ROUE + i * 2 * Math.PI / 5;
            c.drawLine(x, y, x + (float) Math.cos(a) * (ROUE - 12), y + (float) Math.sin(a) * (ROUE - 12), trait);
        }
    }

    /** Avancement entre deux instants, de 0 à 1, adouci aux extrémités. */
    private float part(int debut, int fin) {
        float p = Math.max(0, Math.min(1, (temps - debut) / (float) (fin - debut)));
        return p * p * (3 - 2 * p);
    }

    private static float rebond(float p) {
        return p <= 0 || p >= 1 ? p : p + 0.35f * (float) Math.sin(Math.PI * p);
    }

    /** Écrit une ligne centrée, réduite si l'écran est trop étroit. */
    private void texte(Canvas c, String s, float x, float y, float taille, int max, float opacite) {
        if (opacite <= 0) return;
        trait.setAlpha(Math.round(255 * opacite));
        trait.setTextSize(taille * dp);
        float place = max - 32 * dp, w = trait.measureText(s);
        if (w > place) trait.setTextSize(taille * dp * place / w);
        c.drawText(s, x, y + (1 - opacite) * 10 * dp, trait);
    }

    @Override public int getIntrinsicWidth() { return largeur; }
    @Override public int getIntrinsicHeight() { return hauteur; }
    @Override public void setAlpha(int alpha) { }
    @Override public void setColorFilter(ColorFilter f) { }
    @Override public int getOpacity() { return PixelFormat.OPAQUE; }
}
