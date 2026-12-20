import type { TableData } from "@/lib/blocks/table";

// La tabla de un bloque, solo lectura (jugadores y vista previa). Se dibuja en el servidor.
export function TableView({ table }: { table: TableData }) {
  const head = table.header ? table.rows[0] : undefined;
  const rows = table.header ? table.rows.slice(1) : table.rows;
  return (
    <div className="overflow-x-auto">
      <table className="wiki-surface border-wiki-border w-full border-collapse overflow-hidden border text-sm">
        {head && (
          <thead>
            <tr>
              {head.map((cell, col) => (
                <th
                  key={col}
                  scope="col"
                  className="border-wiki-border bg-wiki-header text-wiki-header-fg border px-2 py-1.5 text-left font-bold"
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, col) => (
                <td key={col} className="border-wiki-border border px-2 py-1.5 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
