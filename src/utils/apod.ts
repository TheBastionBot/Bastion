/*!
 * @author TRACTION (iamtraction)
 * @copyright 2026
 */
import { JSDOM } from "jsdom";

interface ApodPost {
    link?: string;
    content?: { rendered?: string; };
    featured_image_url?: string;
}

export interface Apod {
    title: string;
    explanation: string;
    media: string;
    credits: string[];
    link: string;
}

// 22766 is science.nasa.gov's "APOD" category; the newest post in it is today's picture
export const APOD_URL = "https://science.nasa.gov/wp-json/wp/v2/image-article?categories=22766&per_page=1&_fields=link,content,featured_image_url";

const textOf = (element: Element): string => element?.textContent.replace(/\s+/g, " ").trim();

export const parseApod = (posts: unknown): Apod | null => {
    const post = (posts as ApodPost[])?.[0];
    const page = JSDOM.fragment(post?.content?.rendered || "");
    // textContent runs the lines either side of a <br> together
    for (const br of page.querySelectorAll("br")) br.replaceWith(" ");

    const title = textOf(page.querySelector("h1"));
    const explanation = textOf(page.querySelector(".media-detail-hero__description"))
        ?.replace(/^Explanation:\s*/i, "")
        .replace(/\s*Tomorrow['’]s picture:.*$/i, "");

    // a video comes first, as video heroes can link elsewhere too; the image link is the original, even
    // when the featured image is a thumbnail or a still of an animated GIF
    const hero = page.querySelector(".media-detail-hero__media");
    const source = hero?.querySelector("video source, video[src], iframe[src]")?.getAttribute("src")
        || hero?.querySelector("img")?.closest("a[href]")?.getAttribute("href")
        || post?.featured_image_url?.replace(/\?.*$/, "");

    if (!title || !explanation || !source || !post.link) return null;

    const media = URL.parse(source, post.link)?.href
        .replace(/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]+).*$/, "https://youtu.be/$1");
    if (!media) return null;

    const credits = [ ...page.querySelectorAll(".media-detail-hero__meta-table tr") ]
        .map(row => [ textOf(row.querySelector("th"))?.replace(/:$/, ""), textOf(row.querySelector("td")) ])
        .filter(([ label, value ]) => /credit/i.test(label) && value)
        // a credit that names itself ("Image Credit: …") is more specific than the row's "Credit"
        .map(([ label, value ]) => /^[^:]{0,40}credit[^:]*:/i.test(value) ? value : `${ label }: ${ value }`);

    return { title, explanation, media, credits, link: post.link };
};
