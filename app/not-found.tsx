import Shell from "./shell";
export default function NotFound() {
  return (
    <Shell title="Page introuvable">
      <h2>Page introuvable</h2>
      <p>Cette adresse ne correspond à aucune page.</p>
      <a href="/">Retour aux plats</a>
    </Shell>
  );
}
