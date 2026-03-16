import { defineCollection, z } from "astro:content";

const languages = z.enum(["lt", "en"]);
const imageMetadata = z.object({
	width: z.number(),
	height: z.number(),
	aspectRatio: z.number().optional(),
});

const config = defineCollection({
	type: "content",
	schema: z.object({
		title: z.string(),
		description: z.string(),
	}),
});

const home = defineCollection({
	type: "content",
	schema: z.object({
		lang: languages,
		heroTitle: z.string(),
		heroDescription: z.string(),
		sectionTitle: z.string().optional(),
		sectionSubtitle: z.string().optional(),
		heroImageAlt: z.string(),
	}),
});

const model = defineCollection({
	type: "content",
	schema: z.object({
		lang: languages,
		title: z.string(),
		description: z.string(),
	}),
});

const book = defineCollection({
	type: "content",
	schema: z.object({
		lang: z.literal("lt"),
		title: z.string(),
		imageUrl: z.string(),
		imageAltText: z.string(),
		imageMetadata: imageMetadata,
		ctaText: z.string(),
		ctaUrl: z.string().url(),
	}),
});

const accordionSections = z.object({
	title: z.string(),
	items: z.array(
		z.object({
			title: z.string(),
			body: z.string(),
		}),
	),
});

const services = defineCollection({
	type: "content",
	schema: z.object({
		lang: languages,
		order: z.number(),
		title: z.string(),
		path: z.string(),
		truncatedBlurb: z.string(),
		priceBlurb: z.string().optional().default(""),
		price: z
			.object({
				price_1: z.number().nullable().optional(),
				price_2: z.number().nullable().optional(),
			})
			.nullable()
			.optional(),
		accordionSections: z.array(accordionSections).optional().default([]),
	}),
});

const consultants = defineCollection({
	type: "content",
	schema: z.object({
		lang: languages,
		order: z.number(),
		name: z.string(),
		path: z.string(),
		imageUrl: z.string(),
		imageAltText: z.string(),
		imageMetadata: imageMetadata,
		headline: z.string(),
		shortBio: z.string(),
		sections: z
			.array(
				z.object({
					title: z.string(),
					body: z.string(),
				}),
			)
			.optional()
			.default([]),
	}),
});

export const collections = {
	config,
	home,
	model,
	book,
	services,
	consultants,
};
