/** Saves a table as a CSV file, which any spreadsheet program can open. */
export function downloadCsv(filename: string, rows: string[][]) {
	const text = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
	// Excel only reads accented letters correctly if the file starts with this
	// invisible character (a "byte order mark").
	const file = new Blob(["\uFEFF", text], { type: "text/csv" });

	// Browsers have no function for saving a file, so click a link to it.
	const link = document.createElement("a");
	link.href = URL.createObjectURL(file);
	link.download = filename;
	link.click();
	URL.revokeObjectURL(link.href);
}

function csvCell(value: string): string {
	// Spreadsheets run a cell that starts with one of these as a formula. A name
	// typed in by someone else must never do that, so make it plain text.
	const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
	return `"${text.replaceAll('"', '""')}"`;
}
