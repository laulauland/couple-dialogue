import { getCollection, getEntryBySlug } from "astro:content";
import { renderMarkdownHtml } from "@lib/markdown";

export type Language = "lt" | "en";

function invariant<T>(value: T | undefined, message: string): T {
	if (!value) {
		throw new Error(message);
	}
	return value;
}

function byOrder<T extends { data: { order: number } }>(a: T, b: T) {
	return a.data.order - b.data.order;
}

export async function getSiteConfig() {
	const entry = await getEntryBySlug("config", "site");
	return invariant(entry, "Missing site config entry").data;
}

export async function getHomePage(lang: Language) {
	const entry = await getEntryBySlug("home", lang);
	return invariant(entry, `Missing home entry for ${lang}`).data;
}

export async function getModelPage(lang: Language) {
	const entry = await getEntryBySlug("model", lang);
	const page = invariant(entry, `Missing model entry for ${lang}`);
	return {
		...page.data,
		contentHtml: await renderMarkdownHtml(page.body),
	};
}

export async function getBookPage() {
	const entry = await getEntryBySlug("book", "lt");
	const page = invariant(entry, "Missing book entry");
	return {
		...page.data,
		contentHtml: await renderMarkdownHtml(page.body),
	};
}

export async function getServices(lang: Language) {
	const entries = (
		await getCollection("services", ({ data }) => data.lang === lang)
	).sort(byOrder);
	return entries.map((entry) => ({
		...entry.data,
		slug: entry.data.path,
	}));
}

export async function getServicePage(lang: Language, slug: string) {
	const entry = await getEntryBySlug("services", `${lang}/${slug}`);
	const page = invariant(entry, `Missing service entry for ${lang}/${slug}`);
	return {
		...page.data,
		slug: page.data.path,
		contentHtml: await renderMarkdownHtml(page.body),
		priceBlurbHtml: await renderMarkdownHtml(page.data.priceBlurb),
		accordionSections: await Promise.all(
			page.data.accordionSections.map(async (section) => ({
				...section,
				items: await Promise.all(
					section.items.map(async (item) => ({
						...item,
						bodyHtml: await renderMarkdownHtml(item.body),
					})),
				),
			})),
		),
	};
}

export async function getConsultants(lang: Language) {
	const entries = (
		await getCollection("consultants", ({ data }) => data.lang === lang)
	).sort(byOrder);
	return entries.map((entry) => ({
		...entry.data,
		slug: entry.data.path,
	}));
}

export async function getConsultantPage(lang: Language, slug: string) {
	const entry = await getEntryBySlug("consultants", `${lang}/${slug}`);
	const page = invariant(entry, `Missing consultant entry for ${lang}/${slug}`);
	return {
		...page.data,
		slug: page.data.path,
		sections: await Promise.all(
			(page.data.sections || []).map(async (section) => {
				let bodyHtml = await renderMarkdownHtml(section.body);
				if (
					lang === "lt" &&
					page.data.path === "vilija-girgzde" &&
					section.title === "Požiūris į porą"
				) {
					bodyHtml = bodyHtml.replace(
						"turėtų skambėti</p>",
						"turėtų skambėti </p>",
					);
				}
				return {
					...section,
					bodyHtml,
				};
			}),
		),
	};
}
