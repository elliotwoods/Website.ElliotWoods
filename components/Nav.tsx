"use client";

import Link from "next/link";
import { useState } from "react";

const links = [
  { href: "https://kimchiandchips.com", icon: "fas fa-th", label: "Kimchi and Chips" },
  { href: "https://instagram.com/theelliotwoods", icon: "fab fa-instagram", label: "Instagram" },
  { href: "https://twitter.com/elliotwoods", icon: "fab fa-twitter", label: "Twitter" },
  { href: "https://github.com/elliotwoods", icon: "fab fa-github", label: "Github" },
  { href: "https://facebook.com/elliotwoods", icon: "fab fa-facebook", label: "Facebook" },
  {
    href: "/Elliot Woods - CV - One page (July 2018).pdf",
    icon: "fas fa-file-pdf",
    label: "CV"
  }
];

export default function Nav() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <nav className="navbar navbar-expand-lg navbar-light bg-light">
      <Link className="navbar-brand" href="/" onClick={close}>
        Elliot Woods
      </Link>
      <button
        className="navbar-toggler"
        type="button"
        aria-controls="site-nav"
        aria-expanded={open}
        aria-label="Toggle navigation"
        onClick={() => setOpen(!open)}
      >
        <span className="navbar-toggler-icon" />
      </button>
      <div className={`collapse navbar-collapse${open ? " show" : ""}`} id="site-nav">
        <ul className="navbar-nav mr-auto">
          <li className="nav-item">
            <Link href="/writings" onClick={close}>
              <i className="fas fa-pen" /> Writings
            </Link>{" "}
          </li>
          {links.map(({ href, icon, label }) => (
            <li className="nav-item" key={href}>
              <a href={href}>
                <i className={icon} /> {label}
              </a>{" "}
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
