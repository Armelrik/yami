import type { ReactNode } from "react";
export default function Shell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <header>
        <div className="bar">
          <a className="brand" href="/">
            <img src="/yami.svg" alt="Yami, retour au site" />
          </a>
          {title}
        </div>
      </header>
      <main className="pro">{children}</main>
    </>
  );
}
