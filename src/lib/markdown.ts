function escapeHtml(value: string) {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function renderInline(markdown: string) {
	const breakToken = "__PI_BREAK__";
	let html = markdown.replace(/<br>/g, breakToken);
	html = escapeHtml(html);
	html = html
		.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
		.replace(/\*(.+?)\*/g, "<em>$1</em>")
		.replaceAll(breakToken, "<br>")
		.replace(/\n/g, "");
	return html;
}

function renderList(block: string) {
	const items: string[] = [];
	let current = "";

	for (const line of block.split("\n")) {
		if (/^\s*-\s/.test(line)) {
			if (current) items.push(current);
			current = line.replace(/^\s*-\s/, "");
		} else if (current) {
			current += `\n${line.replace(/^\s+/, "")}`;
		}
	}

	if (current) items.push(current);

	return `<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`;
}

export async function renderMarkdownHtml(markdown: string | undefined) {
	if (!markdown) {
		return "";
	}

	const blocks = markdown
		.replace(/\r\n/g, "\n")
		.replace(/^\n+/, "")
		.split(/\n\n/);
	let html = "";

	for (const block of blocks) {
		if (block === "") {
			html += "<p></p>";
			continue;
		}

		if (block.startsWith("#### ")) {
			html += `<h4>${renderInline(block.slice(5))}</h4>`;
			continue;
		}

		if (block.startsWith("### ")) {
			html += `<h3>${renderInline(block.slice(4))}</h3>`;
			continue;
		}

		if (/^\s*-\s/m.test(block)) {
			html += renderList(block);
			continue;
		}

		html += `<p>${renderInline(block)}</p>`;
	}

	return html;
}
