// Aucun fournisseur SMS n'est branché : ajouter ici son appel quand il sera choisi.
// Le code n'est affiché à l'écran qu'en local. Jamais sur Vercel : quiconque
// connaît un numéro pourrait alors ouvrir le compte correspondant.
export const screenCodes = () =>
  !process.env.VERCEL &&
  (process.env.NODE_ENV === "development" || process.env.YAMI_OTP_DEMO === "1");
export const canSend = () => screenCodes();
