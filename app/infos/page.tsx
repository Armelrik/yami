import { getSettings } from "../../lib/catalog";
import { getLoyalty } from "../../lib/loyalty";
import { deliveryFee, feeRange, money, promoLabel } from "../../lib/core";
import { RETENTION_DAYS } from "../../lib/store";
import Footer from "../footer";
import Shell from "../shell";
export const dynamic = "force-dynamic";
export const metadata = { title: "Informations • Yami" };
export default async function Infos() {
  const [s, loyalty] = await Promise.all([getSettings(), getLoyalty()]);
  const [near, far] = feeRange(s);
  return (
    <>
      <Shell title="Informations">
        <div className="prose">
          <section id="commander">
            <h2>Comment ça marche</h2>
            <p>
              Choisissez vos plats dans un restaurant ouvert, indiquez votre
              nom, votre téléphone et un point de repère, puis validez la
              commande. Le restaurant peut vous appeler avant de préparer le
              repas.
            </p>
            <p>
              Livraison dès que possible, ou à l’heure choisie dans le panier
              pour la journée. Vous pouvez aussi commander avant l’ouverture du
              restaurant.
            </p>
            <p>
              Livraison :{" "}
              {near < far
                ? `de ${money(near)} à ${money(far)} selon le quartier`
                : money(near)}
              . Service : {money(s.service)}. Le total est affiché avant
              validation et se règle en espèces au livreur.
              {s.minimum > 0 &&
                ` Minimum de commande : ${money(s.minimum)} de plats.`}
            </p>
            <p>
              Quartiers livrés :{" "}
              {s.zones
                .map((z) =>
                  near < far ? `${z} (${money(deliveryFee(s, z))})` : z,
                )
                .join(", ")}
              .
            </p>
            <p>
              Suivez l’avancement dans « Mes commandes », depuis le navigateur
              utilisé pour commander. L’annulation est possible tant que le
              restaurant n’a pas accepté.
            </p>
            <p>
              Un code promo s’utilise une seule fois par numéro de téléphone et
              se saisit dans le panier. Après la livraison, vous pouvez noter le
              restaurant depuis « Mes commandes ».
            </p>
            {loyalty.every > 0 && (
              <p>
                Fidélité : {loyalty.every} commande
                {loyalty.every > 1 && "s"} livrée{loyalty.every > 1 && "s"}, et
                la suivante bénéficie de l’avantage « {promoLabel(loyalty)} ».
                Le compte suit l’appareil utilisé pour commander.
              </p>
            )}
          </section>
          <section id="mentions">
            <h2>Mentions légales</h2>
            <p>
              Éditeur : {s.editor || "Yami"}
              {s.address && ", " + s.address}.
            </p>
            {(s.phone || s.email) && (
              <p>Contact : {[s.phone, s.email].filter(Boolean).join(" · ")}.</p>
            )}
            <p>
              Hébergement : Vercel Inc. (site) et Neon (base de données, région
              de Francfort).
            </p>
          </section>
          <section id="confidentialite">
            <h2>Confidentialité</h2>
            <p>
              Ces règles valent pour le site et l’application Android Yami. Pour
              livrer une commande, Yami enregistre votre nom, votre téléphone,
              votre adresse ou position, le contenu du panier et votre précision
              éventuelle pour le restaurant. Le restaurant voit votre nom, votre
              téléphone et votre quartier. Le livreur qui prend la course voit
              aussi votre point de repère. Pendant la livraison, vous voyez son
              prénom et son numéro pour pouvoir l’appeler. L’équipe de Yami a
              accès à l’ensemble de la commande.
            </p>
            <p>
              Le nom, le téléphone, l’adresse et la précision sont destinés à
              être effacés {RETENTION_DAYS} jours après la commande. Ils ne
              servent ni à la publicité ni à la revente.
            </p>
            <p>
              Votre note et votre commentaire sont publics et affichés sans
              votre nom. Yami peut masquer un commentaire injurieux ou contenant
              des informations personnelles.
            </p>
            <p>
              Un cookie strictement nécessaire relie vos commandes à votre
              navigateur pendant 30 jours. Votre panier, vos favoris et vos
              coordonnées de livraison sont aussi conservés sur votre appareil.
            </p>
            <p>
              Si vous activez les notifications de suivi, l’adresse technique de
              votre navigateur est gardée jusqu’à leur désactivation, ou 30
              jours après votre dernière consultation de vos commandes. Les
              messages passent par le service de votre navigateur (Google,
              Apple, Mozilla ou Microsoft) sous forme chiffrée.
            </p>
            {(s.phone || s.email) && (
              <p>
                Pour consulter ou faire effacer vos données, écrivez ou appelez
                : {[s.phone, s.email].filter(Boolean).join(" · ")}.
              </p>
            )}
          </section>
        </div>
      </Shell>
      <Footer settings={s} />
    </>
  );
}
