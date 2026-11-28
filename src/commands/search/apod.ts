/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ChatInputCommandInteraction } from "discord.js";
import { Client, Command, Logger } from "@bastion/tesseract";

import { Apod, APOD_URL, parseApod } from "../../utils/apod.js";
import memcache from "../../utils/memcache.js";
import * as requests from "../../utils/requests.js";
import sanitizeMessage from "../../utils/sanitizeMessage.js";
import { withSubtext } from "../../utils/strings.js";

const APOD_CACHE_KEY = "apod";

class APODCommand extends Command {
    constructor() {
        super({
            name: "apod",
            description: "Displays the astronomy picture of the day from NASA.",
        });
    }

    public async exec(interaction: ChatInputCommandInteraction<"cached">): Promise<unknown> {
        await interaction.deferReply();

        const client = interaction.client as Client;
        const unavailable = (): Promise<unknown> => interaction.editReply(client.locales.getText(interaction.guildLocale, "searchUnavailable", { item: "Astronomy Picture of the Day" }));

        let apod = memcache.get(APOD_CACHE_KEY) as Apod;

        if (!apod) {
            const response = await requests.get(APOD_URL).catch(Logger.error);
            if (!response) return await unavailable();

            const { body, statusCode } = response;

            // undici doesn't follow redirects, so a 3xx is as unusable as an error
            if (statusCode !== 200) {
                Logger.error(`NASA APOD responded with ${ statusCode }: ${ await body.text().catch(() => "") }`);
                return await unavailable();
            }

            apod = parseApod(await body.json().catch(() => null));

            if (!apod) {
                Logger.error("NASA APOD responded without a recognisable APOD post");
                return await unavailable();
            }

            // short enough that a new day's picture shows up soon after it's published
            memcache.set(APOD_CACHE_KEY, apod, 60);
        }

        // <> keeps the article from adding its own embed below the picture's
        const footer = [ sanitizeMessage(apod.credits.join(" · "), 500), `[APOD](<${ apod.link }>)` ].filter(Boolean).join(" · ");

        // truncate only the explanation, so a long one can't cut off the credit
        const limit = 2000 - withSubtext("", footer).length;

        return await interaction.editReply(withSubtext(sanitizeMessage(`[${ apod.title }](${ apod.media }) — ${ apod.explanation }`, limit), footer));
    }
}

export { APODCommand as Command };
