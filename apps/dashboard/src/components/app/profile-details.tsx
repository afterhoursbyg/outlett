import { Td } from "@/components/shared/page-parts";

export function ProfileDetails({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <table aria-label="Account details" className="w-full table-fixed text-left text-sm">
      <tbody>
        {rows.map(({ label, value }) => (
          <tr key={label} className="group">
            <th scope="row" className="w-24 border-b py-3 pr-3 font-normal text-muted-foreground group-last:border-0 sm:w-40">{label}</th>
            <Td className="break-words font-medium">{value}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
