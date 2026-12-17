import { ViewTransition, type ReactNode } from "react";

/**
 * Wraps a page's content so route changes fade/slide it in and out
 * (React <ViewTransition>; see the `page-enter` / `page-exit` CSS in
 * globals.css). Must sit in each page, not the layout: layouts persist across
 * navigations, so their enter/exit never fire. Browsers without the View
 * Transitions API simply switch pages instantly.
 */
export function PageMotion({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <div className={className}>{children}</div>
    </ViewTransition>
  );
}
