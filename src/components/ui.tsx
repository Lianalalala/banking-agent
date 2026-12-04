"use client";

import { useEffect, useId, useRef } from "react";
import { LoaderCircle, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

export function Reveal({ children, className = "", delay = 0 }: {
  children: React.ReactNode; className?: string; delay?: number;
}) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : delay }}>{children}</motion.div>;
}

export function LoadingPanel() {
  return <div className="loading-panel" role="status"><LoaderCircle className="spin" size={25} />
    <span>正在準備你的東京旅程…</span></div>;
}

export function PageHeading({ eyebrow, title, description, children, level = 1 }: {
  eyebrow: string; title: string; description: string; children?: React.ReactNode; level?: 1 | 2;
}) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p>
    {level === 1 ? <h1>{title}</h1> : <h2 className="journey-section-title">{title}</h2>}<p className="page-description">{description}</p></div>{children}</div>;
}

export function Modal({ title, children, onClose, busy = false }: {
  title: string; children: React.ReactNode; onClose: () => void; busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="modal" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="modal-heading"><h2 id={titleId}>{title}</h2>
      <button className="icon-button" aria-label="關閉對話框" onClick={onClose} disabled={busy}><X size={20} /></button>
    </div>{children}</dialog>;
}
