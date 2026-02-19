#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const CONTENT_ROOT = path.join(WEB_ROOT, "src", "content");
const GENERATED_ASSET_ROOT = path.join(WEB_ROOT, "public", "content-images");

const projectId = process.env.PUBLIC_SANITY_PROJECT_ID || "8n32b6sa";
const dataset = process.env.PUBLIC_SANITY_DATASET || "prod";
const apiVersion = process.env.PUBLIC_SANITY_API_VERSION || "2021-03-25";
const token =
	process.env.SANITY_AUTH_TOKEN ||
	process.env.SANITY_READ_TOKEN ||
	process.env.SANITY_API_TOKEN ||
	"";

const exportTypes = [
	"config",
	"landingPage",
	"model",
	"book",
	"consultant",
	"paslaugos",
	"sanity.imageAsset",
];

async function fetchNdjson(types) {
	const url = new URL(
		`https://${projectId}.api.sanity.io/v${apiVersion}/data/export/${dataset}`,
	);
	url.searchParams.set("types", types.join(","));

	const headers = token ? { Authorization: `Bearer ${token}` } : {};
	const response = await fetch(url, { headers });

	if (!response.ok) {
		throw new Error(
			`Failed to export content: ${response.status} ${response.statusText}`,
		);
	}

	const text = await response.text();
	return text
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => JSON.parse(line));
}

function escapeInline(text) {
	return text
		.replace(/\\/g, "\\\\")
		.replace(/([*_`])/g, "\\$1")
		.replace(/\n/g, "<br>\n");
}

function renderChildren(children = []) {
	return children
		.map((child) => {
			if (child._type !== "span") {
				return "";
			}

			let text = escapeInline(child.text || "");
			for (const mark of child.marks || []) {
				if (mark === "strong") {
					text = `**${text}**`;
				} else if (mark === "em") {
					text = `*${text}*`;
				}
			}
			return text;
		})
		.join("");
}

function lastSpanText(blocks = []) {
	for (let i = blocks.length - 1; i >= 0; i -= 1) {
		const children = blocks[i]?.children || [];
		for (let j = children.length - 1; j >= 0; j -= 1) {
			const child = children[j];
			if (child?._type === "span") {
				return child.text || "";
			}
		}
	}
	return "";
}

function portableTextToMarkdown(blocks = []) {
	const output = [];
	let listBuffer = [];

	const flushList = () => {
		if (!listBuffer.length) return;
		output.push(listBuffer.join("\n"));
		listBuffer = [];
	};

	for (const block of blocks) {
		if (block._type !== "block") {
			continue;
		}

		const text = renderChildren(block.children || []);

		if (block.listItem === "bullet") {
			const level = Math.max(1, block.level || 1);
			const indent = "  ".repeat(level - 1);
			const lines = text.split("\n");
			const [firstLine = "", ...rest] = lines;
			const bullet = [`${indent}- ${firstLine}`]
				.concat(rest.map((line) => `${indent}  ${line}`))
				.join("\n");
			listBuffer.push(bullet);
			continue;
		}

		flushList();

		if (block.style === "h3" || block.style === "h4") {
			const depth = Number(block.style.slice(1));
			output.push(`${"#".repeat(depth)} ${text}`.trim());
			continue;
		}

		if (!text) {
			output.push("");
			continue;
		}

		output.push(text);
	}

	flushList();

	let markdown = output.join("\n\n");
	if (lastSpanText(blocks).endsWith(" ") && !markdown.endsWith(" ")) {
		markdown += " ";
	}
	return markdown;
}

function q(value) {
	return JSON.stringify(value ?? "");
}

function blockScalar(key, value, indent = "") {
	const normalized = (value || "").replace(/\r\n/g, "\n");
	if (!normalized) {
		return `${indent}${key}: ""`;
	}
	if (!normalized.trim()) {
		return `${indent}${key}: ${q(normalized)}`;
	}
	const body = normalized
		.split("\n")
		.map((line) => `${indent}  ${line}`)
		.join("\n");
	return `${indent}${key}: |-\n${body}`;
}

function frontmatter(lines) {
	return `---\n${lines.filter(Boolean).join("\n")}\n---\n`;
}

async function ensureDir(dir) {
	await fs.mkdir(dir, { recursive: true });
}

async function writeFile(filePath, content) {
	await ensureDir(path.dirname(filePath));
	await fs.writeFile(filePath, content);
}

async function writeBinaryFile(filePath, content) {
	await ensureDir(path.dirname(filePath));
	await fs.writeFile(filePath, content);
}

function findImageRef(value) {
	if (!value) return null;
	if (Array.isArray(value)) {
		for (const item of value) {
			const ref = findImageRef(item);
			if (ref) return ref;
		}
		return null;
	}
	if (typeof value === "object") {
		if (value._type === "reference" && typeof value._ref === "string") {
			return value._ref;
		}
		for (const item of Object.values(value)) {
			const ref = findImageRef(item);
			if (ref) return ref;
		}
	}
	return null;
}

function slugify(value) {
	return (
		(value || "")
			.normalize("NFD")
			.replace(/\p{Diacritic}/gu, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "file"
	);
}

function assetExtension(asset) {
	if (asset?.extension) return asset.extension;
	if (asset?.originalFilename) {
		const fromFilename = path.extname(asset.originalFilename).slice(1);
		if (fromFilename) return fromFilename;
	}
	if (asset?.url) {
		const fromUrl = path.extname(new URL(asset.url).pathname).slice(1);
		if (fromUrl) return fromUrl;
	}
	return "bin";
}

function publicAssetPath(...segments) {
	return `/${path.posix.join("content-images", ...segments)}`;
}

async function downloadAsset(asset, ...segments) {
	if (!asset?.url) {
		throw new Error(`Missing asset URL for ${JSON.stringify(asset)}`);
	}

	const response = await fetch(asset.url);
	if (!response.ok) {
		throw new Error(
			`Failed to download asset ${asset.url}: ${response.status} ${response.statusText}`,
		);
	}

	const buffer = Buffer.from(await response.arrayBuffer());
	await writeBinaryFile(path.join(GENERATED_ASSET_ROOT, ...segments), buffer);
	return publicAssetPath(...segments);
}

async function resetGeneratedDirectories() {
	await ensureDir(CONTENT_ROOT);
	for (const dir of [
		"book",
		"config",
		"consultants",
		"home",
		"model",
		"services",
	]) {
		await fs.rm(path.join(CONTENT_ROOT, dir), { recursive: true, force: true });
	}
	await fs.rm(GENERATED_ASSET_ROOT, { recursive: true, force: true });
}

async function main() {
	const docs = await fetchNdjson(exportTypes);
	const byType = docs.reduce((acc, doc) => {
		acc[doc._type] ||= [];
		acc[doc._type].push(doc);
		return acc;
	}, {});

	const imageAssets = Object.fromEntries(
		(byType["sanity.imageAsset"] || []).map((asset) => [asset._id, asset]),
	);

	await resetGeneratedDirectories();

	const [config] = byType.config || [];
	const [landingPage] = byType.landingPage || [];
	const [model] = byType.model || [];
	const [book] = byType.book || [];
	const consultants = [...(byType.consultant || [])].sort(
		(a, b) => (a.order || 0) - (b.order || 0),
	);
	const services = [...(byType.paslaugos || [])].sort(
		(a, b) => (a.order || 0) - (b.order || 0),
	);

	if (!config || !landingPage || !model || !book) {
		throw new Error("Missing one or more required documents in the export.");
	}

	await writeFile(
		path.join(CONTENT_ROOT, "config", "site.md"),
		`${frontmatter([
			`title: ${q(config.seo?.title || "")}`,
			`description: ${q(config.seo?.description || "")}`,
		])}\n`,
	);

	for (const lang of ["lt", "en"]) {
		await writeFile(
			path.join(CONTENT_ROOT, "home", `${lang}.md`),
			`${frontmatter([
				`lang: ${lang}`,
				`heroTitle: ${q(landingPage.content?.hero?.title?.[lang] || "")}`,
				`heroDescription: ${q(landingPage.content?.hero?.description?.[lang] || "")}`,
				`sectionTitle: ${q(landingPage.content?.jauLaikas?.title?.[lang] || "")}`,
				`sectionSubtitle: ${q(landingPage.content?.jauLaikas?.subtitle?.[lang] || "")}`,
				`heroImageAlt: ${q(landingPage.content?.jauLaikas?.visual?.altText || "")}`,
			])}\n`,
		);
	}

	for (const lang of ["lt", "en"]) {
		await writeFile(
			path.join(CONTENT_ROOT, "model", `${lang}.md`),
			`${frontmatter([
				`lang: ${lang}`,
				`title: ${q(model.title?.[lang] || "")}`,
				`description: ${q(model.description?.[lang] || "")}`,
			])}\n${portableTextToMarkdown(model.model?.[lang]?.content || [])}\n`,
		);
	}

	{
		const imageRef = findImageRef(book.cover);
		const asset = imageAssets[imageRef];
		if (!asset) {
			throw new Error(`Missing book image asset for ref: ${imageRef}`);
		}
		const localImageUrl = await downloadAsset(
			asset,
			"book",
			`${slugify(book.title?.lt || "book")}.${assetExtension(asset)}`,
		);
		await writeFile(
			path.join(CONTENT_ROOT, "book", "lt.md"),
			`${frontmatter([
				`lang: lt`,
				`title: ${q(book.title?.lt || "")}`,
				`imageUrl: ${q(localImageUrl)}`,
				`imageAltText: ${q(book.cover?.altText || "")}`,
				"imageMetadata:",
				`  width: ${asset.metadata?.dimensions?.width ?? 0}`,
				`  height: ${asset.metadata?.dimensions?.height ?? 0}`,
				`  aspectRatio: ${asset.metadata?.dimensions?.aspectRatio ?? 0}`,
				`ctaText: ${q(book.cta?.lt || "")}`,
				`ctaUrl: ${q(book.cta?.url || "")}`,
			])}\n${portableTextToMarkdown(book.description?.lt?.content || [])}\n`,
		);
	}

	for (const consultant of consultants) {
		const slug = consultant.slug?.current;
		const imageRef = findImageRef(consultant.profile);
		const asset = imageAssets[imageRef];
		if (!slug || !asset) {
			throw new Error(`Missing consultant data for ${consultant._id}`);
		}
		const localImageUrl = await downloadAsset(
			asset,
			"consultants",
			`${slug}.${assetExtension(asset)}`,
		);

		for (const lang of ["lt", "en"]) {
			const sections = consultant.bio_new?.[lang] || [];
			const sectionLines = sections.flatMap((section, index) => {
				const prefix = index === 0 ? "sections:" : "";
				return [
					prefix,
					`  - title: ${q(section.title || "")}`,
					blockScalar(
						"body",
						portableTextToMarkdown(section.body || []),
						"    ",
					),
				];
			});

			await writeFile(
				path.join(CONTENT_ROOT, "consultants", lang, `${slug}.md`),
				`${frontmatter([
					`lang: ${lang}`,
					`order: ${consultant.order ?? 0}`,
					`name: ${q(consultant.name?.[lang] || consultant.name || "")}`,
					`path: ${q(slug)}`,
					`imageUrl: ${q(localImageUrl)}`,
					`imageAltText: ${q(consultant.profile?.altText || "")}`,
					"imageMetadata:",
					`  width: ${asset.metadata?.dimensions?.width ?? 0}`,
					`  height: ${asset.metadata?.dimensions?.height ?? 0}`,
					`  aspectRatio: ${asset.metadata?.dimensions?.aspectRatio ?? 0}`,
					`headline: ${q(consultant.headline?.[lang] || "")}`,
					`shortBio: ${q(consultant.shortBio?.[lang] || "")}`,
					...sectionLines,
				])}\n`,
			);
		}
	}

	for (const service of services) {
		for (const lang of ["lt", "en"]) {
			const slug = service.slug?.[lang]?.current;
			if (!slug) {
				throw new Error(`Missing service slug for ${service._id} (${lang})`);
			}
			const priceBlurbBlocks = service.priceBlurb?.[lang]?.content || [];
			const priceBlurbMarkdown = portableTextToMarkdown(priceBlurbBlocks);
			await writeFile(
				path.join(CONTENT_ROOT, "services", lang, `${slug}.md`),
				`${frontmatter([
					`lang: ${lang}`,
					`order: ${service.order ?? 0}`,
					`title: ${q(service.title?.[lang] || "")}`,
					`path: ${q(slug)}`,
					`truncatedBlurb: ${q(service.truncatedBlurb?.[lang] || "")}`,
					blockScalar(
						"priceBlurb",
						priceBlurbMarkdown || (priceBlurbBlocks.length ? " " : ""),
					),
					service.price ? "price:" : "price: null",
					service.price ? `  price_1: ${service.price.price_1 ?? "null"}` : "",
					service.price ? `  price_2: ${service.price.price_2 ?? "null"}` : "",
				])}\n${portableTextToMarkdown(service.blurb?.[lang]?.content || [])}\n`,
			);
		}
	}

	console.log(`Exported content to ${CONTENT_ROOT}`);
	console.log(`Downloaded images to ${GENERATED_ASSET_ROOT}`);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
