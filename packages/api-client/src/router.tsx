import { useQueryClient } from "@tanstack/react-query";
import { useMemo, type ComponentProps } from "react";
import { Link as RouterLink, useLocation, useNavigate, useSearchParams as useRouterSearchParams } from "react-router";

type LinkTarget = string | { query: Record<string, string> };

export default function Link({ href, prefetch, scroll, ...props }: Omit<ComponentProps<typeof RouterLink>, "to" | "prefetch"> & { href: LinkTarget; prefetch?: boolean; scroll?: boolean }) {
  const to = typeof href === "string" ? href : `?${new URLSearchParams(href.query)}`;
  if (/^https?:\/\//i.test(to) || /^\/api\//.test(to)) return <a href={to} {...props} />;
  return <RouterLink to={to} prefetch={prefetch === false ? "none" : "intent"} preventScrollReset={scroll === false} {...props} />;
}

export const usePathname = () => useLocation().pathname;
export const useSearchParams = () => useRouterSearchParams()[0];

export function useRouter() {
  const navigate = useNavigate();
  const client = useQueryClient();
  return useMemo(() => ({
    push: (to: string) => navigate(to),
    replace: (to: string, options?: { scroll?: boolean }) => navigate(to, { replace: true, preventScrollReset: options?.scroll === false }),
    back: () => navigate(-1),
    refresh: () => { void client.invalidateQueries(); },
  }), [navigate, client]);
}
