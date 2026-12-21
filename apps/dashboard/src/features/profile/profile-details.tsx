import { Td } from "@/shared/ui/page-parts";

export function ProfileDetails({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <table aria-label="Account details" className="w-full table-fixed text-left text-sm">
      <tbody>
        {rows.map(({ label, value }) => (
          <tr key={label} className="group">
            <th scope="row" className="w-29 border-b py-3 pr-3 pl-5 font-normal text-muted-foreground group-last:border-0 sm:w-45">{label}</th>
            <Td className="break-words pr-5 font-medium">{value}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
