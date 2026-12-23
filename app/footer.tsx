import type { Settings } from "../lib/core";
export default function Footer({ settings }: { settings: Settings }) {
  const { phone, email, address, editor } = settings;
  return (
    <footer className="site">
      <div>
        <div>
          <img src="/yami.svg" alt="Yami" />
          <p>Vos plats préférés, livrés à Ouaga.</p>
        </div>
        <div>
          <strong>Commander</strong>
          <a href="/#plats">Voir les plats</a>
          <a href="/infos#commander">Comment ça marche</a>
        </div>
        <div>
          <strong>Informations</strong>
          <a href="/infos#mentions">Mentions légales</a>
          <a href="/infos#confidentialite">Confidentialité</a>
          <a href="/pro">Espace pro</a>
        </div>
        {(phone || email || address) && (
          <div>
            <strong>Contact</strong>
            {phone && <a href={"tel:" + phone}>{phone}</a>}
            {email && <a href={"mailto:" + email}>{email}</a>}
            {address && <p>{address}</p>}
          </div>
        )}
        <p className="end">
          © {new Date().getFullYear()} {editor || "Yami"} · Ouagadougou, Burkina
          Faso · Photos d’illustration
        </p>
      </div>
    </footer>
  );
}
