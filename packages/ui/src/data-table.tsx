import { cn } from "@ui/utils";

/** Thin styled table wrappers shared by the dashboard and the billing app; horizontal scroll on phones. */
/**
 * On phones and tablets, cells keep their text on one line: the table grows as
 * wide as it needs and scrolls sideways instead of wrapping words. Full-width
 * rows (colSpan: settings, edit forms, empty states) still wrap. Use on any <table>.
 */
export const tableNoWrap = "max-lg:[&_td:not([colspan])]:whitespace-nowrap max-lg:[&_th]:whitespace-nowrap";

export function DataTable({ children, className, tableClassName }: { children: React.ReactNode; className?: string; tableClassName?: string }) {
  return (
    <div className={cn("-mx-5 overflow-x-auto", className)}>
      <table className={cn(
        "w-full min-w-160 text-left text-sm",
        "[&>:is(thead,tbody,tfoot)>tr>:first-child]:pl-5 [&>:is(thead,tbody,tfoot)>tr>:last-child]:pr-5",
        tableNoWrap,
        tableClassName,
      )}>
        {children}
      </table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn("whitespace-nowrap border-b pb-2.5 pr-3 text-xs font-medium uppercase tracking-wide text-muted-foreground", className)}>{children}</th>;
}
export function Td({ children, className, colSpan }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={cn("border-b py-3 pr-3 align-middle group-last:border-0", className)}>{children}</td>;
}
