/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ChatInputCommandInteraction } from "discord.js";
import { Client, Command, Logger } from "@bastion/tesseract";

import { APOD_URL, parseApod } from "../../utils/apod.js";
import * as requests from "../../utils/requests.js";
import sanitizeMessage from "../../utils/sanitizeMessage.js";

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

        const response = await requests.get(APOD_URL).catch(Logger.error);
        if (!response) return await unavailable();

        const { body, statusCode } = response;

        // undici doesn't follow redirects, so a 3xx is as unusable as an error
        if (statusCode !== 200) {
            Logger.error(`NASA APOD responded with ${ statusCode }: ${ await body.text().catch(() => "") }`);
            return await unavailable();
        }

        const apod = parseApod(await body.json().catch(() => null));

        if (!apod) {
            Logger.error("NASA APOD responded without a recognisable APOD post");
            return await unavailable();
        }

        return await interaction.editReply(sanitizeMessage(`[${ apod.title }](${ apod.media }) — ${ apod.explanation }`));
    }
}

export { APODCommand as Command };
